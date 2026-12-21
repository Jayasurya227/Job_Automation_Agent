"""
Module: relevance.py
Purpose: 100% Dynamic Profile-Driven Job Card Relevance Filter (Zero Hardcoded Roles or Blocklists).
         Evaluates discovered search cards dynamically against each candidate's own
         target_roles, resume technical skills, and optional Claude batch reasoning:
           Stage 1 (Free): Direct target role or dynamic AI synonym match in job title.
           Stage 2 (Free): User resume/profile skills rescue against card skills + snippet.
           Stage 3 (1 Batch AI Call): Ambiguous cards evaluated dynamically against user profile.
Standards: Rule 1 (Zero Hardcoding / Multi-Tenant), Rule 2 (Type Safety), Rule 5 (Fail-Safe Fallback).
"""

import json
import logging
import re
from typing import Any, Dict, Iterable, List, Optional, Set, Tuple

from app.agent.llm import parse_json_object, response_text
from app.config import DEFAULT_MODEL, claude_client
from app.utils.rate_limiter import execute_with_rate_limit

logger = logging.getLogger("agent.relevance")

# Pure grammatical/seniority glue words (never domain-specific job roles)
_GENERIC_TITLE_WORDS: Set[str] = {
    "engineer", "developer", "fresher", "intern", "internship", "junior", "jr",
    "senior", "sr", "lead", "principal", "associate", "specialist", "executive",
    "manager", "director", "architect", "trainee", "staff", "consultant",
    "coordinator", "officer", "head", "assistant", "analyst", "job", "jobs",
    "and", "or", "the", "for", "with", "in", "of", "to", "at", "on", "i", "ii", "iii",
}


def _compile_term_pattern(term: str) -> re.Pattern:
    """Compiles a boundary-aware regex so short tokens (ai, c, java, r) never partial-match."""
    escaped = re.escape(term.strip().lower())
    return re.compile(rf"(?<![a-z0-9+#.]){escaped}(?![a-z0-9+#.])", re.IGNORECASE)


def _contains_term(text: str, term: str) -> bool:
    clean = (term or "").strip()
    if not clean or not text:
        return False
    return bool(_compile_term_pattern(clean).search(text))


def extract_profile_skill_set(user_id: Optional[int] = None) -> Tuple[List[str], List[str]]:
    """
    Loads the candidate's target_roles and deduplicated technical skills directly
    from their isolated profile vault (zero soft-skill noise, zero hardcoding).
    """
    try:
        from app.agent.scraper import load_candidate_preferences
        from app.agent.scorer import load_profile

        prof = load_profile(user_id=user_id) if user_id is not None else None
        if prof is None:
            prefs = load_candidate_preferences(user_id=None)
            return list(prefs.get("target_roles") or []), []

        roles = [str(r).strip() for r in (getattr(prof.preferences, "target_roles", None) or []) if str(r).strip()]
        ts = getattr(prof, "technical_skills", None)
        raw_skills: List[str] = []
        if ts is not None:
            for field in (
                "programming_languages",
                "frameworks_and_libraries",
                "ai_and_ml",
                "databases",
                "tools_and_platforms",
            ):
                raw_skills.extend(getattr(ts, field, None) or [])

        seen = set()
        clean_skills: List[str] = []
        for s in raw_skills:
            val = str(s or "").strip()
            if val and val.lower() not in seen:
                seen.add(val.lower())
                clean_skills.append(val)

        return roles, clean_skills
    except Exception as err:
        logger.debug(f"Profile skill extraction notice for user {user_id}: {err}")
        return [], []


def _meaningful_role_tokens(roles: Iterable[str]) -> List[str]:
    """Extracts domain tokens from user-provided role strings without hardcoding any domain."""
    tokens: List[str] = []
    seen = set()
    for role in roles or []:
        for tok in re.findall(r"[a-zA-Z0-9+#.]+", str(role or "").lower()):
            clean = tok.strip(".,;:!?")
            if len(clean) >= 2 and clean not in _GENERIC_TITLE_WORDS and clean not in seen:
                seen.add(clean)
                tokens.append(clean)
    return tokens


def _skill_variants(skill: str) -> List[str]:
    """Generates clean surface variants for a skill token (e.g., 'React.js' -> ['React.js', 'React'])."""
    clean = (skill or "").strip()
    if not clean:
        return []
    variants = [clean]
    low = clean.lower()
    if low.endswith(".js") and len(clean) > 3:
        variants.append(clean[:-3].strip())
    elif low.endswith("js") and len(clean) > 4 and low not in ("nodejs",):
        variants.append(clean[:-2].strip())
    if low == "nodejs":
        variants.append("node.js")
    elif low == "node.js":
        variants.append("nodejs")
    return variants


def _count_matching_skills(card_text: str, user_skills: Iterable[str]) -> List[str]:
    """Returns distinct user technical skills present in the card's title/skills/snippet."""
    matched: List[str] = []
    seen = set()
    for skill in user_skills or []:
        clean = str(skill or "").strip()
        if not clean or len(clean) < 2:
            continue
        low = clean.lower()
        if low in seen:
            continue
        if any(_contains_term(card_text, variant) for variant in _skill_variants(clean)):
            seen.add(low)
            matched.append(clean)
    return matched


def _evaluate_cards_batch_with_ai(
    ambiguous_items: List[Dict[str, Any]],
    target_roles: List[str],
    user_skills: List[str],
    model_name: str = DEFAULT_MODEL,
) -> Optional[Dict[int, bool]]:
    """
    Runs a single fast Claude batch check on ambiguous cards whose title was unfamiliar
    and had <2 clear skill matches on the card summary. Returns {idx: bool} or None if unavailable.
    """
    if not ambiguous_items:
        return {}

    roles_str = ", ".join(target_roles) if target_roles else "Not specified"
    skills_str = ", ".join(user_skills[:35]) if user_skills else "Not specified"

    compact_cards = [
        {
            "idx": item["idx"],
            "title": str(item.get("title") or "")[:120],
            "card_skills": list(item.get("card_skills") or [])[:12],
            "snippet": str(item.get("description") or "")[:180],
        }
        for item in ambiguous_items
    ]

    system_prompt = (
        "You are an objective job relevance filter. Decide whether each discovered job card "
        "belongs to the candidate's target career direction and skillset.\n"
        "Rules:\n"
        "1. Rely on actual job function and skills, NOT exact job title wording. "
        "Accept skill-equivalent or adjacent roles (e.g., Forward Deployed Engineer for AI/LLM skills, "
        "Frontend/Backend roles for Full Stack skills, or domain-equivalent roles in any IT or non-IT field).\n"
        "2. Reject unrelated tracks (e.g., BPO/voice support/cold-calling/unrelated field roles) "
        "UNLESS the candidate's own target roles or skills explicitly belong to that track.\n"
        "3. Return ONLY valid JSON: {\"decisions\": [{\"idx\": <int>, \"relevant\": <true|false>}]}"
    )

    user_prompt = (
        f"Candidate Target Roles: {roles_str}\n"
        f"Candidate Core Skills: {skills_str}\n\n"
        f"Job Cards:\n{json.dumps(compact_cards, ensure_ascii=False)}"
    )

    try:
        response = execute_with_rate_limit(
            claude_client.messages.create,
            model=model_name,
            max_tokens=2500,
            system=system_prompt,
            messages=[{"role": "user", "content": user_prompt}],
        )
        parsed = parse_json_object(response_text(response))
        decisions = parsed.get("decisions") if isinstance(parsed, dict) else None
        if not isinstance(decisions, list):
            return None
        out: Dict[int, bool] = {}
        for row in decisions:
            if isinstance(row, dict) and "idx" in row and "relevant" in row:
                try:
                    out[int(row["idx"])] = bool(row["relevant"])
                except (TypeError, ValueError):
                    continue
        return out
    except Exception as err:
        logger.warning(f"Batch AI card relevance check unavailable ({err}); using local skill/token fallback.")
        return None


def filter_relevant_cards_dynamic(
    cards: List[Dict[str, Any]],
    target_roles: List[str],
    expanded_roles: Optional[List[str]] = None,
    user_skills: Optional[List[str]] = None,
    user_id: Optional[int] = None,
    use_ai_batch: bool = True,
) -> List[Dict[str, Any]]:
    """
    100% Dynamic Profile-Driven Relevance Filter (Zero Hardcoded Job Titles or Blocklists).

    Each item in `cards` is a dict containing at least `title`, and optionally `card_skills` and `description`.
    Returns the subset of cards relevant to the user's profile/skills.
    """
    if not cards:
        return []

    eff_roles = [str(r).strip() for r in (target_roles or []) if str(r).strip()]
    eff_skills = [str(s).strip() for s in (user_skills or []) if str(s).strip()]

    if user_id is not None and (not eff_roles or not eff_skills):
        loaded_roles, loaded_skills = extract_profile_skill_set(user_id=user_id)
        if not eff_roles:
            eff_roles = loaded_roles
        if not eff_skills:
            eff_skills = loaded_skills

    # If user has neither roles nor parsed skills configured yet, fail-open safely
    if not eff_roles and not eff_skills:
        return list(cards)

    all_role_phrases: List[str] = []
    seen_phrases = set()
    for phrase in list(eff_roles) + list(expanded_roles or []):
        p_clean = str(phrase or "").strip()
        if p_clean and p_clean.lower() not in seen_phrases:
            seen_phrases.add(p_clean.lower())
            all_role_phrases.append(p_clean)

    role_domain_tokens = _meaningful_role_tokens(all_role_phrases)

    passed_indices: Set[int] = set()
    ambiguous: List[Dict[str, Any]] = []

    for idx, card in enumerate(cards):
        title = str(card.get("title") or "").strip()
        if not title:
            continue

        card_skills = [str(s).strip() for s in (card.get("card_skills") or []) if str(s).strip()]
        snippet = str(card.get("description") or "").strip()
        combined_card_text = " ".join([title, " ".join(card_skills), snippet]).strip()

        # Stage 1: Direct role or dynamic AI-expanded synonym match in title
        if any(_contains_term(title, phrase) for phrase in all_role_phrases):
            passed_indices.add(idx)
            continue

        # Stage 2: User skills & role-token rescue directly from card skills + snippet
        matched_skills = _count_matching_skills(combined_card_text, eff_skills)
        title_has_role_token = any(_contains_term(title, tok) for tok in role_domain_tokens)

        if len(matched_skills) >= 2 or (title_has_role_token and len(matched_skills) >= 1):
            logger.info(
                f"✅ Dynamic Skills Rescue PASSED '{title}' "
                f"(matched_skills={matched_skills[:4]}, role_token={title_has_role_token})"
            )
            passed_indices.add(idx)
            continue

        ambiguous.append({
            "idx": idx,
            "title": title,
            "card_skills": card_skills,
            "description": snippet,
            "title_has_role_token": title_has_role_token,
            "matched_skills": matched_skills,
        })

    # Stage 3: Single fast batch AI check for remaining ambiguous cards
    if ambiguous:
        ai_decisions = (
            _evaluate_cards_batch_with_ai(ambiguous, eff_roles, eff_skills)
            if use_ai_batch
            else None
        )
        for item in ambiguous:
            idx = item["idx"]
            if ai_decisions is not None and idx in ai_decisions:
                if ai_decisions[idx]:
                    logger.info(f"✅ AI Batch Relevance PASSED '{item['title']}'")
                    passed_indices.add(idx)
                else:
                    logger.info(f"🚫 AI Batch Relevance DROPPED '{item['title']}'")
            else:
                # Safe offline fallback if AI unavailable: require domain role token OR skill match
                if item["title_has_role_token"] or len(item["matched_skills"]) >= 1:
                    passed_indices.add(idx)
                else:
                    logger.info(f"🚫 Offline Dynamic Filter DROPPED '{item['title']}'")

    return [card for idx, card in enumerate(cards) if idx in passed_indices]
