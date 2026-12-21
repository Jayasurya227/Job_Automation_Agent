"""
Autonomous Multi-Portal Job Scraper & Discovery Engine.
Integrates JobSpy high-speed aggregation with Playwright stealth browser extraction.
Supports Naukri and Indeed.
Includes smart deduplication against SQLite jobs.db and anti-bot pacing.
Part of Phase 3: Browser Automation & Job Discovery.
"""

import re
import sys
import time
import json
import shutil
import random
import logging
import asyncio
import tempfile
import threading
import urllib.parse
from pathlib import Path
from typing import List, Optional, Dict, Any, Tuple
from pydantic import BaseModel, Field

# Ensure Windows ProactorEventLoop is used so Playwright child processes don't raise NotImplementedError
if sys.platform == "win32":
    try:
        asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())
    except Exception:
        pass

from app.agent.browser import browser_manager
from app.agent.query_expander import expand_multiple_roles
from app.db.session import SessionLocal
from app.db.crud import job_exists
from app.utils.event_bus import emit_event

def emit_scraper_progress(payload: dict, target_uid: Optional[int] = None):
    """Emits scraper progress events to global and user-scoped channels."""
    emit_event("discovery", "discovery_progress", payload)
    if target_uid is not None:
        emit_event(f"discovery:{target_uid}", "discovery_progress", payload)
        emit_event(f"autopilot:{target_uid}", "discovery_progress", payload)

logger = logging.getLogger("agent.scraper")

PROFILE_PATH = Path(__file__).resolve().parent.parent.parent / "profile.json"


class DiscoveredJob(BaseModel):
    """Normalized data model for a job discovered across any portal."""
    title: str = Field(..., description="Job title")
    company: str = Field(..., description="Company or hiring organization")
    location: str = Field(default="", description="Location or remote indicator")
    portal: str = Field(..., description="Portal name: naukri, indeed, etc.")
    job_url: str = Field(..., description="Direct URL to the job listing")
    description: str = Field(default="", description="Full or excerpt job description")
    salary: str = Field(default="", description="Advertised salary or compensation info")
    date_posted: str = Field(default="", description="Date posted or age of listing")
    apply_type: str = Field(default="1-Click", description="Application type: '1-Click' or 'External'")
    external_url: Optional[str] = Field(default=None, description="Direct employer ATS link if external")
    card_skills: List[str] = Field(default_factory=list, description="Skill tags extracted directly from search card")


def load_candidate_preferences(user_id: Optional[int] = None) -> Dict[str, Any]:
    """Loads target job titles and locations from profile.json scoped to user_id."""
    if user_id is not None:
        try:
            from app.core.user_storage import load_user_profile
            prof = load_user_profile(user_id)
            return prof.preferences.model_dump()
        except Exception as e:
            logger.warning(f"Could not load preferences for user {user_id}: {e}")

    if not PROFILE_PATH.exists():
        return {
            "target_roles": ["Python Developer", "Junior AI Engineer"],
            "preferred_locations": ["India", "Remote"],
        }
    try:
        with open(PROFILE_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
            return data.get("preferences", {})
    except Exception as e:
        logger.warning(f"Could not load preferences from profile.json: {e}")
        return {
            "target_roles": ["Python Developer", "Junior AI Engineer"],
            "preferred_locations": ["India", "Remote"],
        }


def is_title_relevant(
    job_title: str,
    target_roles: List[str],
    card_skills: Optional[List[str]] = None,
    description: str = "",
    user_skills: Optional[List[str]] = None,
    user_id: Optional[int] = None,
) -> bool:
    """
    100% Dynamic Profile-Driven Card Relevance Gate (Zero Hardcoded Roles or Blocklists).
    Delegates to app.agent.relevance.filter_relevant_cards_dynamic.
    """
    if not job_title or not job_title.strip():
        return False

    from app.agent.relevance import filter_relevant_cards_dynamic

    kept = filter_relevant_cards_dynamic(
        [{"title": job_title, "card_skills": card_skills or [], "description": description or ""}],
        target_roles=target_roles or [],
        user_skills=user_skills,
        user_id=user_id,
        use_ai_batch=False,
    )
    return len(kept) > 0


_ENTRY_LEVEL_SENIOR_TITLE_RE = re.compile(
    r"\b(?:senior|sr\.?|lead|principal|architect|manager|director|head\s+of|staff)\b"
    r"|\b(?:[5-9]|1\d)\+\s*years?\b",
    re.IGNORECASE,
)


def is_senior_title_for_entry_level(title: str, experience_level: Optional[str]) -> bool:
    """
    Returns True if a job title indicates a senior/leadership role when the candidate
    explicitly targets entry-level experience ('0-1' or '0').
    """
    if experience_level not in ["0-1", "0"]:
        return False
    return bool(_ENTRY_LEVEL_SENIOR_TITLE_RE.search(title or ""))


def _run_jobspy_sync(
    search_term: str,
    location: str,
    portals: List[str],
    results_wanted: int,
    country: str,
    hours_old: int = 72,
    experience_level: Optional[str] = None,
    target_roles: Optional[List[str]] = None,
    combined_query: Optional[str] = None,
    user_id: Optional[int] = None,
) -> List[DiscoveredJob]:
    """
    Synchronous wrapper to execute JobSpy scrape_jobs safely inside a worker thread.
    Enhanced for Indeed & multi-portal discovery with Indian geo-routing and entry-level guards.
    """
    try:
        from jobspy import scrape_jobs
    except ImportError:
        logger.error("JobSpy is not installed. Install with 'pip install python-jobspy'")
        return []

    # Map portal names to JobSpy supported site names
    valid_sites = []
    site_mapping = {
        "indeed": "indeed",
    }

    for p in portals:
        p_norm = p.lower().strip()
        if p_norm in site_mapping:
            valid_sites.append(site_mapping[p_norm])

    if not valid_sites:
        valid_sites = ["indeed"]

    # Intelligent Indian geo-routing and location normalization for Indeed
    loc_clean = location.strip()
    loc_lower = loc_clean.lower()
    if loc_lower in ["hybrid", "remote", "any", "all", "", "india"]:
        effective_location = "India"
        country_indeed = "India"
    else:
        effective_location = loc_clean
        indian_cities = [
            "hyderabad", "bengaluru", "bangalore", "pune", "mumbai",
            "delhi", "noida", "gurgaon", "gurugram", "chennai",
            "kolkata", "ahmedabad"
        ]
        is_india = any(c in loc_lower for c in indian_cities) or country.lower() == "india"
        country_indeed = "India" if is_india else "USA"

    # Robust batch size: Request at least 15 jobs so Indeed returns a full page rather than sponsored crumbs
    target_results = max(15, min(results_wanted, 25))

    # Option B: Use combined query with OR for broad semantic coverage on Indeed
    effective_query = combined_query.replace(", ", " OR ") if combined_query else search_term

    try:
        from app.config import get_proxy_url
        proxy_url = get_proxy_url(user_id=user_id)
        jobspy_kwargs: Dict[str, Any] = {
            "site_name": valid_sites,
            "search_term": effective_query,
            "location": effective_location,
            "results_wanted": target_results,
            "hours_old": hours_old,
            "country_indeed": country_indeed,
        }
        if proxy_url:
            jobspy_kwargs["proxies"] = [proxy_url]
            logger.info("JobSpy routing Indeed traffic via configured residential proxy.")

        logger.info(f"Running JobSpy for '{effective_query}' in '{effective_location}' across {valid_sites} (target: {target_results}, country: {country_indeed}, exp: {experience_level})...")
        df = scrape_jobs(**jobspy_kwargs)

        if df is None or df.empty:
            logger.info("JobSpy returned 0 results.")
            return []

        discovered = []
        for _, row in df.iterrows():
            title = str(row.get("title", "") or "").strip()
            company = str(row.get("company", "") or "").strip()
            job_url = str(row.get("job_url", "") or "").strip()
            desc = str(row.get("description", "") or "").strip()
            loc = str(row.get("location", "") or "").strip()
            raw_site = str(row.get("site", "") or "Indeed").strip()
            # Normalize portal branding display
            site = "Indeed" if raw_site.lower() == "indeed" else raw_site.title()

            # Upfront Expiry Filter: Drop expired / closed listings immediately
            desc_lower = (desc or "").lower()
            is_job_expired = bool(
                row.get("is_closed") is True or
                "this job has expired" in desc_lower or
                "job is no longer available" in desc_lower or
                "this job is no longer accepting applications" in desc_lower or
                "position has been filled" in desc_lower or
                "this vacancy has expired" in desc_lower or
                "job has been closed by employer" in desc_lower or
                "this job posting has expired" in desc_lower
            )
            if is_job_expired:
                logger.info(f"🚫 EXPIRED JOB FILTERED on {site}: '{title}' at '{company}' is expired/closed. Dropping upfront!")
                continue

            # Entry-level / fresher guard for 0-1 years target
            if is_senior_title_for_entry_level(title, experience_level):
                logger.debug(f"Skipping senior {site} listing: '{title}' at '{company}'")
                continue

            # Dynamic Profile-Driven Relevance Filter
            effective_roles = target_roles or [search_term]
            if not is_title_relevant(title, effective_roles, description=desc, user_id=user_id):
                continue

            # Format compensation if available
            min_amt = row.get("min_amount")
            max_amt = row.get("max_amount")
            interval = row.get("interval")
            currency = row.get("currency", "")
            salary_str = ""
            if min_amt and str(min_amt) != "nan":
                salary_str = f"{currency} {min_amt}"
                if max_amt and str(max_amt) != "nan":
                    salary_str += f" - {max_amt}"
                if interval and str(interval) != "nan":
                    salary_str += f" /{interval}"

            date_posted = str(row.get("date_posted", "") or "")

            # Detect Apply Type: If JobSpy provides an external direct recruiter/ATS URL, it is an External company portal
            job_url_direct = str(row.get("job_url_direct", "") or "").strip()
            is_external = bool(
                job_url_direct and 
                job_url_direct.lower() not in ["none", "nan", ""] and 
                "indeed.com" not in job_url_direct.lower()
            )
            apply_type = "External" if is_external else "1-Click"
            target_job_url = job_url_direct if (is_external and job_url_direct.startswith("http")) else job_url

            if title and company and job_url:
                discovered.append(
                    DiscoveredJob(
                        title=title,
                        company=company,
                        location=loc or location,
                        portal=site,
                        job_url=target_job_url or job_url,
                        description=desc,
                        salary=salary_str,
                        date_posted=date_posted,
                        apply_type=apply_type,
                        external_url=job_url_direct if is_external else None,
                    )
                )

        logger.info(f"JobSpy successfully extracted {len(discovered)} qualified fresh listings.")
        return discovered

    except Exception as e:
        logger.error(f"JobSpy scraping error: {e}", exc_info=True)
        return []


def _fetch_naukri_full_description_sync(page, job_url: str, fallback_desc: str = "") -> Tuple[str, str, bool, bool]:
    """
    Synchronously and stealthily navigates to a Naukri job URL to extract:
    1. The complete, official job description
    2. Upfront Apply Type ('1-Click' vs 'External')
    3. Whether candidate has already applied to this posting
    4. Whether job has expired / closed
    Uses multi-selector fallbacks and a 20s timeout to prevent stalls on slow proxies.
    """
    if not job_url or not job_url.startswith("http"):
        return fallback_desc, "1-Click", False, False

    try:
        page.goto(job_url, wait_until="domcontentloaded", timeout=20000)
        time.sleep(random.uniform(0.8, 1.4))

        body_text = page.inner_text("body") or ""
        body_lower = body_text.lower()

        # 0. Upfront Expiry Detection: Instantly drop expired Naukri listings
        is_expired = bool(
            page.query_selector(
                ".expired-job, .job-expired, .expired-banner, [class*='expired'], "
                "div:has-text('This job has expired'), span:has-text('This job has expired'), "
                "div:has-text('Job has expired'), span:has-text('Job has expired'), "
                "div:has-text('This job is no longer active')"
            ) or
            "this job has expired" in body_lower or
            "this job is no longer active" in body_lower or
            "job has expired" in body_lower or
            "this vacancy has expired" in body_lower or
            "this vacancy has been filled" in body_lower or
            "you can find similar jobs below" in body_lower or
            "the job you are looking for is no longer available" in body_lower or
            "we are no longer accepting responses" in body_lower
        )
        if is_expired:
            logger.info(f"🚫 EXPIRED JOB on Naukri: {job_url}. Marking as expired.")
            return "", "1-Click", False, True

        # 1. Detect if candidate already applied on Naukri
        is_already_applied = False
        if page.query_selector(".already-applied, span:has-text('Applied'):visible, div.applied-text"):
            is_already_applied = True
        elif "\nApplied\n" in body_text or "\nAlready applied\n" in body_text:
            is_already_applied = True

        # 2. Detect Apply Type: External Company Portal vs 1-Click
        ext_btn = page.query_selector(
            "button:has-text('Apply on company site'), "
            "a:has-text('Apply on company site'), "
            ".company-site-button, "
            "[class*='apply-type-external'], "
            "a:has-text('Apply on employer website')"
        )
        has_ext_btn = bool(ext_btn and ext_btn.is_visible())

        apply_btn = page.query_selector(
            "button#apply-button, "
            "button:has-text('Apply'):visible, "
            "button:has-text('Apply on Naukri'):visible"
        )
        has_apply_btn = bool(apply_btn and apply_btn.is_visible())

        # Supreme Authority: If native 1-Click Apply button is visible and no external button, it is 100% 1-Click
        if has_apply_btn and not has_ext_btn:
            is_external = False
        elif has_ext_btn or ("naukri.com" not in page.url.lower()):
            is_external = True
        else:
            is_external = False

        apply_type = "External" if is_external else "1-Click"

        jd_selectors = [
            ".styles_JDJD__xx",
            "[class*='styles_JDJD']",
            ".dang-inner-html",
            "section.job-desc-wrapper",
            ".job-desc-wrapper",
            "[class*='job-desc']",
            "article",
            "main",
        ]

        full_text = ""
        for sel in jd_selectors:
            elem = page.query_selector(sel)
            if elem:
                txt = elem.inner_text().strip()
                if len(txt) > len(full_text):
                    full_text = txt
                if len(full_text) > 250:
                    break

        if full_text and len(full_text) > len(fallback_desc):
            cleaned = re.sub(r'\n\s*\n', '\n\n', full_text).strip()
            return cleaned, apply_type, is_already_applied, False

        return fallback_desc, apply_type, is_already_applied, False
    except Exception as e:
        logger.debug(f"Full JD sync fetch notice on {job_url}: {e}")
        return fallback_desc, "1-Click", False, False


def build_naukri_search_url(
    search_term: str,
    location: str = "Hyderabad",
    page_number: int = 1,
    combined_query: Optional[str] = None,
    freshness_days: Optional[int] = None,
    experience_level: Optional[str] = None,
) -> str:
    """
    Constructs a robust, canonical multi-page search URL for Naukri.com.
    Handles:
    - Clean slugs for keyword and location.
    - Page 1 vs Page N slug extensions (e.g. `/{slug}` vs `/{slug}-{page_number}`).
    - Dynamic query parameters: jobAge freshness, experience filters, pageNo.
    - 0% Hardcoding; adapts dynamically to any role, location, or page.
    """
    clean_keyword = re.sub(r"-+", "-", re.sub(r"[^a-zA-Z0-9\s]", "", search_term).strip().replace(" ", "-").lower()).strip("-")
    clean_loc = re.sub(r"-+", "-", re.sub(r"[^a-zA-Z0-9\s]", "", location).strip().replace(" ", "-").lower()).strip("-")

    if clean_loc in ["remote", "hybrid", "india", ""]:
        base_slug = f"{clean_keyword}-jobs"
    else:
        base_slug = f"{clean_keyword}-jobs-in-{clean_loc}"

    if page_number > 1:
        base_url = f"https://www.naukri.com/{base_slug}-{page_number}"
    else:
        base_url = f"https://www.naukri.com/{base_slug}"

    # Omit `k=` here: Naukri redirects multi-keyword `?k=...` URLs into a bare SEO slug
    # and strips `jobAge` + `experience` query filters during the redirect.
    params = []

    # Respect user freshness settings (0 = Any Time, >0 = specific days via Naukri's `jobAge`)
    if freshness_days is not None and int(freshness_days) > 0:
        params.append(f"jobAge={int(freshness_days)}")

    if experience_level == "0-1":
        params.extend(["experience=0", "experience=1"])
    elif experience_level == "1-2":
        params.extend(["experience=1", "experience=2"])
    elif experience_level == "2-4":
        params.extend(["experience=2", "experience=3", "experience=4"])
    elif experience_level == "0":
        params.append("experience=0")

    if page_number > 1:
        params.append(f"pageNo={page_number}")

    query_str = f"?{'&'.join(params)}" if params else ""
    return f"{base_url}{query_str}"


def is_date_within_freshness(date_text: str, freshness_days: Optional[int]) -> bool:
    """
    Returns True if a job card's posted-age label falls within `freshness_days`.
    Acts as a strict Python-side guard alongside Naukri's `jobAge` URL parameter.
    """
    if freshness_days is None or int(freshness_days) <= 0:
        return True

    limit_days = int(freshness_days)
    txt = (date_text or "").strip().lower()
    if not txt:
        return True

    sub_day_markers = ("just now", "few hours", "today", "hour ago", "hours ago", "hr ago", "hrs ago", "min ago", "mins ago", "minute", "past 24 hours")
    if any(marker in txt for marker in sub_day_markers):
        return True

    day_match = re.search(r"\b(\d+)\s*(\+)?\s*days?\s*ago\b", txt)
    if day_match:
        days = int(day_match.group(1))
        has_plus = bool(day_match.group(2))
        return False if (has_plus and days >= limit_days) else days <= limit_days

    week_match = re.search(r"\b(\d+)\s*(\+)?\s*weeks?\s*ago\b", txt)
    if week_match:
        weeks = int(week_match.group(1))
        days = weeks * 7
        has_plus = bool(week_match.group(2))
        return False if (has_plus and days >= limit_days) else days <= limit_days
    if "week ago" in txt:
        return 7 <= limit_days

    month_match = re.search(r"\b(\d+)\s*(\+)?\s*months?\s*ago\b", txt)
    if month_match or "month ago" in txt or "year ago" in txt or "years ago" in txt:
        if month_match:
            days = int(month_match.group(1)) * 30
            return False if (month_match.group(2) and days >= limit_days) else days <= limit_days
        return False

    return True


def check_naukri_end_of_pages(page, raw_cards_count: int) -> Tuple[bool, str]:
    """
    Detects whether the current Naukri page is the terminal (end) page.
    Returns (is_end, reason).
    Checks:
    1. 0 raw cards found on the page.
    2. 'No jobs found' / empty state banners or zero match text.
    3. Pagination container indicates current page is the last page.
    """
    if raw_cards_count == 0:
        return True, "Zero job cards detected on page."

    try:
        # Check for empty search results or '0 jobs' banners
        empty_selectors = [
            ".no-result",
            ".zero-results",
            ".no-tuple",
            ".empty-state",
            "div:has-text('No jobs found')",
            "div:has-text('0 jobs found')",
            "span:has-text('0 jobs found')",
            "div:has-text('We couldn\'t find any matches')",
            "div:has-text('No results found')",
        ]
        for sel in empty_selectors:
            el = page.query_selector(sel)
            if el and el.is_visible():
                return True, f"Empty state indicator matched: {sel}"

        # Check total jobs count from header e.g. "1 - 20 of 35 Jobs"
        count_elem = page.query_selector(".count-string, .styles_count-string__fhmba, .search-result-header")
        if count_elem:
            count_text = count_elem.inner_text().strip()
            # Parse 'X - Y of Z' pattern
            match = re.search(r"\b(\d+)\s*-\s*(\d+)\s+of\s+(\d+)\b", count_text, re.IGNORECASE)
            if match:
                end_idx = int(match.group(2))
                total_cnt = int(match.group(3))
                if end_idx >= total_cnt:
                    return True, f"Reached end of results ({end_idx}/{total_cnt} jobs displayed)."

        # Check pagination Next button disabled
        next_btn = page.query_selector("a.next, .pagination-next, a[class*='page-nav']:has-text('Next')")
        if next_btn:
            classes = next_btn.get_attribute("class") or ""
            if "disabled" in classes or next_btn.get_attribute("disabled") is not None:
                return True, "Pagination Next button is disabled."
    except Exception:
        pass

    return False, "More pages potentially available."


def _extract_naukri_card_details(card: Any, fallback_location: str = "") -> Dict[str, Any]:
    """Extracts title, URL, company, location, snippet, skill tags, salary, date, and experience from a Naukri card."""
    title_elem = card.query_selector("a.title") or card.query_selector(".title")
    title = title_elem.inner_text().strip() if title_elem else ""
    job_url = title_elem.get_attribute("href") if title_elem else ""
    if job_url and not job_url.startswith("http"):
        job_url = "https://www.naukri.com" + job_url

    comp_elem = card.query_selector("a.comp-name") or card.query_selector(".subTitle") or card.query_selector("[class*='comp-name']")
    company = comp_elem.inner_text().strip() if comp_elem else ""

    loc_elem = card.query_selector(".loc-wrap") or card.query_selector(".location") or card.query_selector("[class*='loc-wrap']")
    loc = loc_elem.inner_text().strip() if loc_elem else fallback_location

    desc_elem = card.query_selector(".job-desc") or card.query_selector(".job-description") or card.query_selector("[class*='job-desc']")
    desc = desc_elem.inner_text().strip() if desc_elem else ""

    sal_elem = card.query_selector(".sal-wrap") or card.query_selector(".salary") or card.query_selector("[class*='sal-wrap']")
    salary_str = sal_elem.inner_text().strip() if sal_elem else ""

    date_elem = (
        card.query_selector(".job-post-day") or
        card.query_selector("span.date") or
        card.query_selector(".type") or
        card.query_selector(".tuple-sub-title")
    )
    date_posted = date_elem.inner_text().strip() if date_elem else "Past 24 Hours"

    exp_elem = (
        card.query_selector(".exp-wrap") or
        card.query_selector("span.expwdth") or
        card.query_selector(".experience")
    )
    card_exp = exp_elem.inner_text().strip() if exp_elem else ""

    # Extract skill chips/tags displayed directly on Naukri search cards
    card_skills: List[str] = []
    seen_skills = set()
    skill_selectors = [
        "ul.tags-gt li",
        ".tags-gt li",
        ".tags-gt span",
        "li.tag-li",
        "[class*='tags-gt'] li",
    ]
    for s_sel in skill_selectors:
        try:
            tag_elems = card.query_selector_all(s_sel) or []
        except Exception:
            tag_elems = []
        for el in tag_elems:
            try:
                raw_tag = (el.inner_text() or "").strip()
            except Exception:
                continue
            if not raw_tag or len(raw_tag) > 50:
                continue
            if raw_tag in {"•", "·", "|", "..."} or re.match(r"^\+\d+", raw_tag):
                continue
            norm_tag = raw_tag.lower()
            if norm_tag not in seen_skills:
                seen_skills.add(norm_tag)
                card_skills.append(raw_tag)
        if card_skills:
            break

    return {
        "title": title,
        "job_url": job_url,
        "company": company,
        "location": loc,
        "description": desc,
        "salary": salary_str,
        "date_posted": date_posted,
        "card_exp": card_exp,
        "card_skills": card_skills,
    }


def _build_scraper_proxy_attempts(user_id: Optional[int]) -> List[Tuple[Optional[Dict[str, str]], bool]]:
    """
    Builds ordered (proxy_cfg, is_cookie_free) pairs for Naukri discovery:
      1..4: South Main Cities with user's persistent session directory
      Last: All-India rotating (__cr.in) using a clean cookie-free temp dir (never exposes user cookies)
    """
    from app.config import get_playwright_proxy_fallback_configs

    south_cfgs = get_playwright_proxy_fallback_configs(user_id=user_id, allow_all_india=False)
    hybrid_cfgs = get_playwright_proxy_fallback_configs(user_id=user_id, allow_all_india=True)
    if not hybrid_cfgs:
        return [(None, False)]

    south_keys = {(c.get("server"), c.get("username"), c.get("password")) for c in south_cfgs}
    attempts: List[Tuple[Optional[Dict[str, str]], bool]] = [(c, False) for c in south_cfgs[:4]]
    for c in hybrid_cfgs:
        key = (c.get("server"), c.get("username"), c.get("password"))
        if key not in south_keys:
            attempts.append((c, True))
    return attempts


def _launch_sync_scraper_context(
    p: Any,
    user_data_dir: Path,
    proxy_cfg: Optional[Dict[str, str]],
    base_launch_kwargs: Dict[str, Any],
    user_fp: Dict[str, Any],
) -> Any:
    """Launches a persistent or temp Chromium context with stealth args and optional proxy."""
    from app.agent.stealth import build_stealth_js

    kw_base = dict(base_launch_kwargs)
    kw_base["user_data_dir"] = str(user_data_dir)
    if proxy_cfg:
        kw_base["proxy"] = proxy_cfg
    else:
        kw_base.pop("proxy", None)

    context = None
    for ch in ["chrome", "msedge", None]:
        try:
            kw = dict(kw_base)
            if ch:
                kw["channel"] = ch
            context = p.chromium.launch_persistent_context(**kw)
            break
        except Exception as e:
            logger.debug(f"Could not launch channel={ch}: {e}")
    if context is None:
        context = p.chromium.launch_persistent_context(**kw_base)
    context.add_init_script(build_stealth_js(user_fp))
    return context


def _scrape_naukri_sync(
    search_term: str,
    location: str = "India",
    results_wanted: int = 10,
    freshness_days: int = 1,
    experience_level: Optional[str] = None,
    target_roles: Optional[List[str]] = None,
    combined_query: Optional[str] = None,
    max_pages: int = 5,
    user_id: Optional[int] = None,
    deduplicate: bool = True,
) -> List[DiscoveredJob]:
    """
    Production-Standard Synchronous Stealth Scraper for Naukri.com scoped to user_id.
    Runs inside a dedicated worker thread (asyncio.to_thread) to completely bypass
    Windows event loop conflicts (NotImplementedError in Uvicorn).
    Uses installed Google Chrome (channel='chrome') + user session cookies + stealth flags
    to safely bypass Akamai bot protection and reliably extract fresh job listings.
    """
    from playwright.sync_api import sync_playwright
    from app.agent.browser import DEFAULT_SESSION_DIR, sanitize_session_preferences, DEFAULT_USER_AGENT
    from app.agent.stealth import (
        get_stealth_chromium_args,
        build_stealth_js,
        check_bot_challenge,
        get_user_viewport,
        get_user_fingerprint,
    )

    # Determine effective experience filter from profile if not provided
    if experience_level is None:
        prefs = load_candidate_preferences(user_id=user_id)
        experience_level = prefs.get("experience_level", "0-1")

    # Build initial Page 1 URL using dedicated multi-page generator
    url = build_naukri_search_url(
        search_term=search_term,
        location=location,
        page_number=1,
        combined_query=combined_query,
        freshness_days=freshness_days,
        experience_level=experience_level,
    )

    if user_id is not None:
        from app.core.user_storage import get_user_browser_session_dir
        session_dir = get_user_browser_session_dir(user_id)
    else:
        session_dir = Path(DEFAULT_SESSION_DIR)
    session_dir.mkdir(parents=True, exist_ok=True)
    sanitize_session_preferences(session_dir)

    target_uid = user_id if user_id is not None else 1
    user_vp = get_user_viewport(target_uid)
    user_fp = get_user_fingerprint(target_uid)

    launch_args = list(get_stealth_chromium_args())
    launch_args.extend([
        "--window-position=-2400,-2400",
        f"--window-size={user_vp['width']},{user_vp['height']}",
        "--no-first-run",
        "--no-default-browser-check",
        # Disable images natively in Blink so proxy bandwidth stays low without
        # Playwright context.route("**/*", ...) stalling Naukri's Akamai/SPA load.
        "--blink-settings=imagesEnabled=false",
    ])

    launch_kwargs: Dict[str, Any] = {
        "user_data_dir": str(session_dir),
        "headless": True,
        "args": launch_args,
        "user_agent": user_fp["user_agent"],
        "viewport": user_vp,
        "locale": "en-US",
        "timezone_id": "Asia/Kolkata",
        "ignore_https_errors": True,
    }

    from app.config import is_proxy_tunnel_error, mark_sticky_proxy_failed

    attempts = _build_scraper_proxy_attempts(target_uid)
    logger.info(f"Launching Naukri sync worker thread (channel='chrome', freshness={freshness_days}d, exp={experience_level}): {url}")
    raw_jobs: List[DiscoveredJob] = []

    from app.core.user_storage import get_user_browser_lock
    user_lock = get_user_browser_lock(target_uid)
    user_lock.acquire()

    p = None
    context = None
    temp_pub_dirs: List[Path] = []
    try:
        p = sync_playwright().start()
        card_selectors = [
            ".srp-jobtuple-wrapper",
            "article.jobTuple",
            ".cust-job-tuple",
            "[class*='srp-jobtuple']",
        ]

        seen_job_urls = set()
        effective_roles = target_roles or [search_term]
        from app.agent.relevance import extract_profile_skill_set, filter_relevant_cards_dynamic
        prof_roles, user_skills = extract_profile_skill_set(user_id=target_uid)
        if not target_roles and prof_roles:
            effective_roles = prof_roles
        page = None
        total_attempts = len(attempts)

        for attempt_idx, (proxy_cfg, is_cookie_free) in enumerate(attempts):
            active_data_dir = session_dir
            if is_cookie_free:
                active_data_dir = Path(tempfile.mkdtemp(prefix="naukri_pub_"))
                temp_pub_dirs.append(active_data_dir)
                logger.info(
                    f"Scraper fallback attempt {attempt_idx + 1}/{total_attempts}: using All-India rotating proxy "
                    "with cookie-free clean public browser session."
                )
            elif proxy_cfg:
                logger.info(
                    f"Scraper routing traffic via proxy (attempt {attempt_idx + 1}/{total_attempts}): {proxy_cfg.get('server')}"
                )

            context = _launch_sync_scraper_context(p, active_data_dir, proxy_cfg, launch_kwargs, user_fp)
            page = context.pages[0] if context.pages else context.new_page()

            raw_jobs = []
            seen_job_urls = set()
            should_retry_proxy = False

            # Multi-Page Traversal Loop (Pages 1 to max_pages) with Live Real-time SSE Progress
            for page_no in range(1, max_pages + 1):
                page_url = build_naukri_search_url(
                    search_term=search_term,
                    location=location,
                    page_number=page_no,
                    combined_query=combined_query,
                    freshness_days=freshness_days,
                    experience_level=experience_level,
                )

                logger.info(f"Navigating to Naukri Page {page_no}/{max_pages}: {page_url}")
                emit_scraper_progress({
                    "stage": "page_scanning",
                    "page": page_no,
                    "total_pages": max_pages,
                    "message": f"🔍 Scanning Page {page_no}/{max_pages} on Naukri for '{search_term}'..."
                }, target_uid=target_uid)

                try:
                    page.goto(page_url, wait_until="domcontentloaded", timeout=30000)
                except Exception as goto_err:
                    logger.warning(f"Could not reach Naukri page {page_no}: {goto_err}")
                    if (
                        page_no == 1
                        and (is_proxy_tunnel_error(goto_err) or "timeout" in str(goto_err).lower())
                        and attempt_idx < total_attempts - 1
                    ):
                        if attempt_idx == 0 and proxy_cfg:
                            mark_sticky_proxy_failed(target_uid)
                        should_retry_proxy = True
                    break

                # Wait explicitly for Naukri React hydration (cards or empty banner) before scrolling
                hydration_selector = ", ".join(card_selectors + [".no-result", ".zero-results", ".no-tuple", ".empty-state"])
                try:
                    page.wait_for_selector(hydration_selector, timeout=7000)
                except Exception:
                    pass

                # Human-like pause and lazy-load scroll
                time.sleep(random.uniform(1.0, 1.8))
                for _ in range(2):
                    page.mouse.wheel(0, 650)
                    time.sleep(random.uniform(0.5, 0.9))

                # Check bot challenge on page 1 -> rotate proxy before giving up
                challenge = check_bot_challenge(page)
                if challenge:
                    logger.warning(f"Naukri bot challenge detected on search listing page {page_no}: {challenge}")
                    if page_no == 1 and attempt_idx < total_attempts - 1:
                        if attempt_idx == 0 and proxy_cfg:
                            mark_sticky_proxy_failed(target_uid)
                        should_retry_proxy = True
                        break

                card_selector = None
                for sel in card_selectors:
                    elements = page.query_selector_all(sel)
                    if elements and len(elements) > 0:
                        card_selector = sel
                        break

                if not card_selector:
                    logger.info(f"No Naukri card selector matched on page {page_no}. Reached terminal page or empty layout.")
                    break

                cards = page.query_selector_all(card_selector)
                logger.info(f"Page {page_no}/{max_pages}: Found {len(cards)} raw cards on Naukri.")

                # Check terminal end of pages boundary
                is_end, end_reason = check_naukri_end_of_pages(page, len(cards))

                page_cards_added = 0
                candidate_cards = []
                for card in cards:
                    try:
                        card_info = _extract_naukri_card_details(card, fallback_location=location)
                        title = card_info["title"]
                        job_url = card_info["job_url"]

                        if not title or not job_url or job_url in seen_job_urls:
                            continue

                        date_posted = card_info["date_posted"]
                        if not is_date_within_freshness(date_posted, freshness_days):
                            logger.debug(f"Skipping stale Naukri card '{title}' posted '{date_posted}' (limit={freshness_days}d)")
                            continue

                        card_exp = card_info["card_exp"]
                        if is_senior_title_for_entry_level(title, experience_level):
                            logger.debug(f"Skipping senior Naukri title '{title}' for entry-level target ({experience_level})")
                            continue

                        if experience_level in ["0-1", "0"] and card_exp:
                            senior_match = re.search(r"\b([3-9]|\d{2})\s*-\s*\d+\s*(?:Yrs|Years?)", card_exp, re.IGNORECASE)
                            if senior_match:
                                logger.debug(f"Skipping senior job card '{title}' requiring '{card_exp}'")
                                continue

                        candidate_cards.append(card_info)
                    except Exception as card_err:
                        logger.debug(f"Error parsing single Naukri card: {card_err}")
                        continue

                relevant_cards = filter_relevant_cards_dynamic(
                    candidate_cards,
                    target_roles=effective_roles,
                    expanded_roles=effective_roles,
                    user_skills=user_skills,
                    user_id=target_uid,
                    use_ai_batch=True,
                )
                for card_info in relevant_cards:
                    job_url = card_info["job_url"]
                    if job_url in seen_job_urls:
                        continue
                    seen_job_urls.add(job_url)
                    raw_jobs.append(
                        DiscoveredJob(
                            title=card_info["title"],
                            company=card_info["company"],
                            location=card_info["location"],
                            portal="naukri",
                            job_url=job_url,
                            description=card_info["description"],
                            salary=card_info["salary"],
                            date_posted=card_info["date_posted"],
                            card_skills=card_info["card_skills"],
                        )
                    )
                    page_cards_added += 1

                # Emit live SSE progress event after completing current page
                emit_scraper_progress({
                    "stage": "page_scanned",
                    "page": page_no,
                    "total_pages": max_pages,
                    "page_jobs_added": page_cards_added,
                    "total_collected": len(raw_jobs),
                    "message": f"🔍 Page {page_no}/{max_pages} scanned... ({len(raw_jobs)} relevant jobs found across pages)"
                }, target_uid=target_uid)

                if is_end:
                    logger.info(f"Stopping pagination at page {page_no}: {end_reason}")
                    break

                # Natural human-like pause between page transitions (2.0s - 3.2s)
                if page_no < max_pages:
                    time.sleep(random.uniform(2.0, 3.2))

            if should_retry_proxy:
                try:
                    context.close()
                except Exception:
                    pass
                context = None
                continue
            break

        # Step 1: Filter out duplicates against SQLite so we only deep-fetch brand new jobs
        if deduplicate:
            db = SessionLocal()
            fresh_jobs = []
            try:
                for j in raw_jobs:
                    if not job_exists(db, job_url=j.job_url, title=j.title, company=j.company, user_id=target_uid):
                        fresh_jobs.append(j)
                    else:
                        logger.debug(f"Skipping known job: {j.title} at {j.company}")
            finally:
                db.close()

            jobs_to_process = fresh_jobs[:results_wanted]
            if not jobs_to_process:
                logger.info("All collected Naukri listings already exist in DB. Skipping redundant deep JD extraction.")
                return []
        else:
            jobs_to_process = raw_jobs[:results_wanted]

        # Step 2: Deep Extraction - Visit each fresh job page to pull 100% full official description
        logger.info(f"Initiating deep full-page JD extraction for {len(jobs_to_process)} fresh jobs...")
        valid_active_jobs = []
        for idx, job in enumerate(jobs_to_process):
            try:
                emit_scraper_progress({
                    "stage": "deep_fetch",
                    "title": job.title,
                    "company": job.company,
                    "current": idx + 1,
                    "total": len(jobs_to_process),
                    "message": f"Extracting 100% full job description for '{job.title}' at {job.company} ({idx+1}/{len(jobs_to_process)})..."
                }, target_uid=target_uid)
                full_jd, apply_type, is_already_applied, is_expired = _fetch_naukri_full_description_sync(page, job.job_url, fallback_desc=job.description)

                if is_expired:
                    logger.info(f"🚫 EXPIRED JOB FILTERED: '{job.title}' at '{job.company}' is expired on Naukri. Skipping immediately!")
                    emit_scraper_progress({
                        "stage": "expired_skip",
                        "title": job.title,
                        "company": job.company,
                        "portal": "naukri",
                        "message": f"🚫 Skipped expired job: '{job.title}' at {job.company}"
                    }, target_uid=target_uid)
                    continue

                if full_jd and len(full_jd) > len(job.description):
                    job.description = full_jd
                if is_already_applied:
                    job.apply_type = "Applied"
                else:
                    job.apply_type = apply_type

                valid_active_jobs.append(job)

                if idx < len(jobs_to_process) - 1:
                    time.sleep(random.uniform(1.0, 1.8))
            except Exception as jd_err:
                logger.warning(f"Error fetching full JD for '{job.title}': {jd_err}")
                continue

        logger.info(f"Naukri sync worker successfully extracted {len(valid_active_jobs)} active full-detail jobs.")
        return valid_active_jobs

    except Exception as e:
        logger.warning(f"Naukri sync scraper encountered exception: {e}")
        return []
    finally:
        if context:
            try:
                context.close()
            except Exception:
                pass
        if p:
            try:
                p.stop()
            except Exception:
                pass
        sanitize_session_preferences(session_dir)
        for pub_dir in temp_pub_dirs:
            shutil.rmtree(pub_dir, ignore_errors=True)
        try:
            user_lock.release()
        except Exception:
            pass


async def scrape_naukri_playwright(
    search_term: str,
    location: str = "India",
    results_wanted: int = 10,
    freshness_days: int = 1,
    experience_level: Optional[str] = None,
    target_roles: Optional[List[str]] = None,
    combined_query: Optional[str] = None,
    max_pages: int = 5,
    user_id: Optional[int] = None,
    deduplicate: bool = True,
) -> List[DiscoveredJob]:
    """
    Async interface for the Naukri stealth scraper scoped to user_id.
    Delegates execution to _scrape_naukri_sync in a dedicated worker thread
    to guarantee 100% Windows event-loop isolation and zero NotImplementedError crashes.
    """
    return await asyncio.to_thread(
        _scrape_naukri_sync,
        search_term=search_term,
        location=location,
        results_wanted=results_wanted,
        freshness_days=freshness_days,
        experience_level=experience_level,
        target_roles=target_roles,
        combined_query=combined_query,
        max_pages=max_pages,
        user_id=user_id,
        deduplicate=deduplicate,
    )


_user_rotation_lock = threading.Lock()
_user_rotation_steps: Dict[int, int] = {}


def build_interleaved_search_pairs(roles: List[str], locations: List[str]) -> List[Tuple[str, str]]:
    """
    Builds a balanced, deduplicated list of all (role, location) pairs for any
    number of roles (N >= 1) and locations (M >= 1).
    Uses staggered diagonal shifts so consecutive pairs vary both role and city
    whenever possible without omitting any combination.
    """
    clean_roles: List[str] = []
    seen_roles = set()
    for r in roles or []:
        r_clean = (r or "").strip()
        if r_clean and r_clean.lower() not in seen_roles:
            seen_roles.add(r_clean.lower())
            clean_roles.append(r_clean)

    clean_locs: List[str] = []
    seen_locs = set()
    for loc in locations or []:
        l_clean = (loc or "").strip()
        if l_clean and l_clean.lower() not in seen_locs:
            seen_locs.add(l_clean.lower())
            clean_locs.append(l_clean)

    if not clean_roles or not clean_locs:
        return []

    n_roles = len(clean_roles)
    n_locs = len(clean_locs)
    pairs: List[Tuple[str, str]] = []
    for shift in range(n_locs):
        for role_idx in range(n_roles):
            loc_idx = (role_idx + shift) % n_locs
            pairs.append((clean_roles[role_idx], clean_locs[loc_idx]))
    return pairs


def filter_search_locations(locations: List[str]) -> List[str]:
    """
    Normalizes locations, prioritizing metropolitan hubs over work-mode labels
    unless only work-mode labels (e.g. Remote) were provided.
    """
    cleaned = [loc.strip() for loc in (locations or []) if loc and loc.strip()]
    real_cities = [l for l in cleaned if l.lower() not in ["hybrid", "remote", "onsite", "any"]]
    return real_cities if real_cities else cleaned


def _consume_rotation_step(rotation_step: Optional[int], user_id: Optional[int]) -> int:
    """Returns deterministic step if supplied, else advances the per-user rotation counter once."""
    if rotation_step is not None:
        return max(0, int(rotation_step))
    uid = int(user_id) if user_id is not None else 0
    with _user_rotation_lock:
        step_idx = _user_rotation_steps.get(uid, 0)
        _user_rotation_steps[uid] = step_idx + 1
    return step_idx


def select_dynamic_url_keyword(
    primary_role: str,
    synonyms: Optional[List[str]] = None,
    epoch: int = 0,
) -> str:
    """
    Dynamically selects the search keyword for Naukri URL building across rotation epochs.
    Epoch 0 always uses the user's primary role; subsequent epochs rotate cleanly across
    AI-expanded equivalent titles without duplicating entries or hardcoding any role.
    """
    candidates: List[str] = []
    seen = set()
    for term in [primary_role, *(synonyms or [])]:
        clean = (term or "").strip()
        if clean and clean.lower() not in seen:
            seen.add(clean.lower())
            candidates.append(clean)
    if not candidates:
        return primary_role
    return candidates[max(0, int(epoch)) % len(candidates)]


def select_rotating_search_pairs(
    roles: List[str],
    locations: List[str],
    max_pairs: int = 2,
    rotation_step: Optional[int] = None,
    user_id: Optional[int] = None,
) -> List[Tuple[str, str]]:
    """
    Dynamically selects up to `max_pairs` (role, location) pairs while rotating
    fairly across every combination selected by the user across runs/slots.
    - When total combinations <= max_pairs (e.g. 1x1, 1x2, 2x1), returns all unique pairs.
    - When `rotation_step` is passed (e.g. Auto-Pilot slot_id - 1), selection is deterministic.
    - Otherwise advances a per-user round-robin step for sequential manual runs.
    """
    all_pairs = build_interleaved_search_pairs(roles, locations)
    total = len(all_pairs)
    if total == 0:
        return []

    step_idx = _consume_rotation_step(rotation_step, user_id)
    batch_size = min(max(1, max_pairs), total)
    if total <= batch_size:
        return all_pairs

    start_idx = (step_idx * batch_size) % total
    return [all_pairs[(start_idx + offset) % total] for offset in range(batch_size)]


async def discover_jobs(
    search_term: Optional[str] = None,
    search_terms: Optional[List[str]] = None,
    location: Optional[str] = None,
    locations: Optional[List[str]] = None,
    portals: Optional[List[str]] = None,
    results_per_portal: int = 10,
    freshness_days: int = 1,
    experience_level: Optional[str] = None,
    deduplicate: bool = True,
    user_id: Optional[int] = None,
    rotation_step: Optional[int] = None,
    max_pairs_per_run: int = 2,
) -> List[DiscoveredJob]:
    """
    High-level orchestrator for job discovery across multiple portals scoped to user_id.
    Supports dynamic multi-role and multi-location scanning based on user's saved preferences.
    Combines JobSpy (Indeed) and Playwright (Naukri).
    Deduplicates against SQLite jobs.db so previously seen jobs are filtered out.
    """
    prefs = load_candidate_preferences(user_id=user_id)
    saved_roles = prefs.get("target_roles", [])
    preferred_locs = prefs.get("preferred_locations", ["Hyderabad", "Bengaluru"])
    saved_freshness = prefs.get("freshness_days", 1)
    saved_exp = prefs.get("experience_level", "0-1")
    effective_exp = experience_level if experience_level is not None else saved_exp

    # 1. Determine roles to search dynamically based on saved preferences (no arbitrary truncation)
    if search_terms and len(search_terms) > 0:
        roles_to_search = [r.strip() for r in search_terms if r and r.strip()]
    elif search_term and search_term.strip():
        if "," in search_term:
            roles_to_search = [r.strip() for r in search_term.split(",") if r and r.strip()]
        else:
            roles_to_search = [search_term.strip()]
    elif saved_roles:
        roles_to_search = [r.strip() for r in saved_roles if r and r.strip()]
    else:
        roles_to_search = ["Junior AI Engineer"]

    # 2. Determine locations to search dynamically based on saved preferences
    if locations and len(locations) > 0:
        locs_to_search = [l.strip() for l in locations if l and l.strip()]
    elif location and location.strip():
        if "," in location:
            locs_to_search = [l.strip() for l in location.split(",") if l and l.strip()]
        else:
            locs_to_search = [location.strip()]
    elif preferred_locs:
        locs_to_search = [l.strip() for l in preferred_locs if l and l.strip()]
    else:
        locs_to_search = ["Hyderabad"]

    # Prioritize real metropolitan hubs over work-mode labels unless only work modes were selected
    locs_to_search = filter_search_locations(locs_to_search) or ["Hyderabad"]

    portal_list = portals or ["naukri"]
    effective_freshness = freshness_days if freshness_days is not None else saved_freshness

    # Rotate dynamically across ALL user-selected (Role, Location) pairs while keeping
    # per-run execution bounded to `max_pairs_per_run` (default 2) for Akamai safety.
    effective_step = _consume_rotation_step(rotation_step, user_id)
    total_pairs = len(build_interleaved_search_pairs(roles_to_search, locs_to_search))
    search_pairs = select_rotating_search_pairs(
        roles=roles_to_search,
        locations=locs_to_search,
        max_pairs=max_pairs_per_run,
        rotation_step=effective_step,
        user_id=user_id,
    )
    url_epoch = (effective_step * len(search_pairs)) // max(1, total_pairs) if search_pairs else effective_step

    # Expand only the roles active in this run's rotated slice to avoid wasted LLM calls
    active_roles_for_run: List[str] = []
    seen_active = set()
    for role_name, _ in search_pairs:
        if role_name.lower() not in seen_active:
            seen_active.add(role_name.lower())
            active_roles_for_run.append(role_name)

    clusters = expand_multiple_roles(active_roles_for_run or roles_to_search)
    all_expanded_targets = []
    cluster_by_role = {}
    for c in clusters:
        all_expanded_targets.append(c.primary_role)
        all_expanded_targets.extend(c.search_synonyms)
        cluster_by_role[c.primary_role.lower()] = c

    seen_expanded = set()
    deduped_targets = []
    for t in all_expanded_targets:
        if t.lower() not in seen_expanded:
            seen_expanded.add(t.lower())
            deduped_targets.append(t)

    # Guarantee healthy volume per query (15-20 jobs) rather than dividing down to crumbs
    per_query_results = max(15, results_per_portal)

    all_jobs: List[DiscoveredJob] = []

    for pair_idx, (current_role, current_loc) in enumerate(search_pairs):
        if pair_idx > 0:
            # Human-like sequential pacing delay between different domain queries (Option A)
            await asyncio.sleep(random.uniform(2.5, 4.0))

        current_cluster = cluster_by_role.get(current_role.lower())
        combined_q = current_cluster.combined_query if current_cluster else current_role
        naukri_query_term = select_dynamic_url_keyword(
            primary_role=current_role,
            synonyms=(current_cluster.search_synonyms if current_cluster else []),
            epoch=url_epoch,
        )

        logger.info(
            f"Scanning portals in parallel for [{pair_idx+1}/{len(search_pairs)}]: "
            f"'{current_role}' (Naukri URL Query: '{naukri_query_term}' [epoch={url_epoch}], Expanded: '{combined_q}') in '{current_loc}'..."
        )

        # Concurrent parallel crawl tasks for current search pair
        crawl_tasks = []
        task_names = []

        # 1. JobSpy Aggregation (Indeed)
        jobspy_portals = [p for p in portal_list if p.lower() in ["indeed"]]
        if jobspy_portals:
            if effective_freshness is not None and int(effective_freshness) == 0:
                hours_old = None  # All time / No 24-hour limit
            elif effective_freshness and int(effective_freshness) > 0:
                hours_old = int(effective_freshness) * 24
            else:
                hours_old = 24  # Default to 24h only if freshness omitted
            indian_cities = [
                "hyderabad", "bengaluru", "bangalore", "pune", "mumbai",
                "delhi", "noida", "gurgaon", "gurugram", "chennai",
                "kolkata", "ahmedabad", "remote", "india"
            ]
            is_india_loc = any(c in current_loc.lower() for c in indian_cities)
            country_target = "India" if is_india_loc else "USA"

            crawl_tasks.append(asyncio.to_thread(
                _run_jobspy_sync,
                search_term=current_role,
                location=current_loc,
                portals=jobspy_portals,
                results_wanted=per_query_results,
                country=country_target,
                hours_old=hours_old,
                experience_level=effective_exp,
                target_roles=deduped_targets,
                combined_query=combined_q,
                user_id=user_id,
            ))
            task_names.append("Indeed/JobSpy")

        # 2. Playwright Scraping for Naukri if requested
        if "naukri" in [p.lower() for p in portal_list]:
            crawl_tasks.append(scrape_naukri_playwright(
                search_term=naukri_query_term,
                location=current_loc,
                results_wanted=per_query_results,
                freshness_days=effective_freshness,
                experience_level=effective_exp,
                target_roles=deduped_targets,
                combined_query=combined_q,
                max_pages=5,
                user_id=user_id,
                deduplicate=deduplicate,
            ))
            task_names.append("Naukri")

        # Execute parallel crawls simultaneously
        if crawl_tasks:
            results = await asyncio.gather(*crawl_tasks, return_exceptions=True)
            for name, res in zip(task_names, results):
                if isinstance(res, Exception):
                    logger.warning(f"Error crawling {name}: {res}")
                elif isinstance(res, list):
                    all_jobs.extend(res)

    # Cards are already dynamically filtered inside each portal worker using card_skills + description + AI batch

    # 3. Deduplication against SQLite Database
    if not deduplicate:
        return all_jobs

    unique_jobs: List[DiscoveredJob] = []
    seen_in_batch = set()

    db = SessionLocal()
    try:
        for job in all_jobs:
            batch_key = (job.title.lower().strip(), job.company.lower().strip())
            if batch_key in seen_in_batch:
                continue

            # Check if this job exists in SQLite database scoped to user_id
            exists_in_db = job_exists(db, job_url=job.job_url, title=job.title, company=job.company, user_id=user_id)
            if exists_in_db:
                logger.debug(f"Skipping duplicate job: {job.title} at {job.company}")
                continue

            seen_in_batch.add(batch_key)
            unique_jobs.append(job)

        logger.info(f"Deduplication complete: {len(unique_jobs)} fresh unique jobs found out of {len(all_jobs)} raw results.")
        return unique_jobs

    finally:
        db.close()
