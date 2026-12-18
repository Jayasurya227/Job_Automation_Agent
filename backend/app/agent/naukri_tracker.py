"""
Module: naukri_tracker.py
Purpose: Enterprise-Grade Autonomous Naukri Status & Recruiter Actions Tracker.
Architecture Standards:
  1. Multi-Tenant Vault Isolation: Scoped strictly per user_id to data/users/{uid}/browser_session/.
  2. Resilient Parsing: Multi-strategy DOM extraction with regex fallbacks for history page & notifications.
  3. Dynamic Unread Lifecycle: Flags is_read=False on new events, provides atomic mark-as-read.
  4. Idempotent Deduplication: Unique MD5 dedupe_key prevents duplicate entries on repeated scrapes.
  5. Safe Per-User Locking: asyncio.Lock per user_id prevents concurrent Chromium session collisions.
"""

import re
import sys
import os
import json
import asyncio
import hashlib
import logging
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Dict, Any, List, Optional, Tuple
from collections import defaultdict

from sqlalchemy.orm import Session
from sqlalchemy import func, desc

from app.db.session import SessionLocal
from app.db.models import User, Job, Application, NaukriNotification, utc_now
from app.core.user_storage import get_user_browser_session_dir, get_user_browser_lock, async_user_browser_lock
from app.agent.browser import BrowserSessionManager
from app.utils.event_bus import emit_event

logger = logging.getLogger("agent.naukri_tracker")

# Unified per-user browser mutex lock using process-wide app.core.user_storage
def get_user_sync_lock(user_id: int, timeout: float = 60.0):
    """Returns the process-wide per-user async browser session lock context."""
    return async_user_browser_lock(user_id, timeout=timeout)


def normalize_string(val: str) -> str:
    """Normalizes company names or job titles for fuzzy SQL matching."""
    if not val:
        return ""
    cleaned = re.sub(r"[^\w\s]", " ", val.lower())
    for noise in ["pvt", "ltd", "limited", "inc", "corp", "corporation", "technologies", "technology", "solutions"]:
        cleaned = re.sub(rf"\b{noise}\b", "", cleaned)
    return " ".join(cleaned.split())


def classify_notification_type(text: str) -> str:
    """
    Classifies Naukri text into one of 5 enterprise categories:
      - SHORTLISTED
      - NOT_SHORTLISTED
      - RESUME_VIEWED
      - JOB_INVITE
      - RECRUITER_EMAILED
    """
    lower = text.lower()
    if "not shortlisted" in lower or "not-shortlisted" in lower:
        return "NOT_SHORTLISTED"
    if "shortlisted" in lower or "short-listed" in lower:
        return "SHORTLISTED"
    if "email" in lower or "contacted" in lower:
        return "RECRUITER_EMAILED"
    if "invited" in lower or "invite" in lower or "nvite" in lower or "good fit" in lower:
        return "JOB_INVITE"
    if "viewed" in lower or "view" in lower:
        return "RESUME_VIEWED"
    return "RESUME_VIEWED"


class NaukriStatusTracker:
    """Enterprise multi-tenant status & notification parser for Naukri.com."""

    def __init__(self, user_id: int, headless: bool = True):
        self.user_id = user_id
        self.headless = headless
        self.session_dir = get_user_browser_session_dir(user_id)

    def is_session_connected(self) -> bool:
        """Verifies whether the user has an initialized and verified Naukri browser session."""
        if not self.session_dir.exists():
            return False
        # 1. Authoritative check: session_verified.json must exist (removed on disconnect)
        marker_file = self.session_dir / "session_verified.json"
        if not marker_file.exists():
            return False
        default_dir = self.session_dir / "Default"
        if not default_dir.exists():
            return False
        # 2. Verify cookies or network state exists
        network_dir = default_dir / "Network"
        cookie_file = default_dir / "Cookies"
        network_cookie = network_dir / "Cookies"
        return cookie_file.exists() or network_cookie.exists() or (default_dir / "Preferences").exists()

    async def parse_history_page(self, page) -> Tuple[Dict[str, int], List[Dict[str, Any]]]:
        """
        Extracts summary metrics and application cards from /myapply/historypage.
        Returns: (metrics_dict, list_of_raw_job_records)
        """
        metrics = {
            "total_applies": 0,
            "application_updates": 0,
            "recruiter_actions": 0,
            "applies_on_naukri": 0,
            "applies_on_external": 0,
        }
        records: List[Dict[str, Any]] = []

        try:
            # 1. Wait briefly for React text & extract Header Summary Statistics from visible body text
            # (Raw page.content() puts HTML tags between "96" and "Total applies", breaking \d+\s*Total)
            page_text = await page.inner_text("body")

            # Regex for total applies
            m_total = re.search(r"(\d+)\s*(?:Total\s*applies|total\s*applies)", page_text, re.IGNORECASE)
            if m_total:
                metrics["total_applies"] = int(m_total.group(1))

            # Regex for application updates
            m_updates = re.search(r"(\d+)\s*(?:Application\s*updates|application\s*updates)", page_text, re.IGNORECASE)
            if m_updates:
                metrics["application_updates"] = int(m_updates.group(1))

            # Regex for Recruiter Actions tab
            m_actions = re.search(r"Recruiter\s*Actions\s*\((\d+)\)", page_text, re.IGNORECASE)
            if m_actions:
                metrics["recruiter_actions"] = int(m_actions.group(1))

            # Regex for Applies on Naukri
            m_naukri = re.search(r"Applies\s*on\s*Naukri\s*\((\d+)\)", page_text, re.IGNORECASE)
            if m_naukri:
                metrics["applies_on_naukri"] = int(m_naukri.group(1))

            # Regex for Applies on External Site
            m_external = re.search(r"Applies\s*on\s*External\s*Site\s*\((\d+)\)", page_text, re.IGNORECASE)
            if m_external:
                metrics["applies_on_external"] = int(m_external.group(1))

            # 2. Extract Application History Cards
            # Cards in Naukri historypage have class patterns like .apply-history-card, .history-card, or tuple/card
            cards = await page.query_selector_all("div[class*='history-card'], div[class*='apply-card'], div[class*='tuple'], div[class*='jobTuple']")
            if not cards:
                # Fallback: look for generic card containers containing company/role text
                cards = await page.query_selector_all("div[class*='card'], article")

            for card in cards:
                card_text = (await card.inner_text()).strip()
                if not card_text or len(card_text) < 15:
                    continue

                # Determine if this container represents a job tuple
                # Typical card has: Job Title, Company, Status (e.g. "Resume viewed 4 days ago")
                lines = [l.strip() for l in card_text.split("\n") if l.strip()]
                if len(lines) < 2:
                    continue

                # Try to extract title & company
                title = lines[0]
                company = lines[1] if len(lines) > 1 else "Unknown"

                # If company line has ratings, strip it: e.g. "Creative Hands HR 4.3 341 Reviews"
                company = re.sub(r"\d+(\.\d+)?\s*(★|⭐|\bReviews\b|\bStar\b).*$", "", company).strip()

                # Extract status milestone & activity time
                status_text = ""
                activity_time = ""
                notif_type = "RESUME_VIEWED"

                for line in lines:
                    line_lower = line.lower()
                    time_pattern = r"(\d+\s*(?:days?|d|hours?|h|weeks?|w|months?|m|mins?|minutes?)\s*ago|\d+\s+[A-Za-z]{3}\s*'?\d{2}|\btoday\b|\byesterday\b|\bjust now\b)"
                    if "resume viewed" in line_lower:
                        status_text = line
                        notif_type = "RESUME_VIEWED"
                        m_time = re.search(time_pattern, line, re.IGNORECASE)
                        if m_time:
                            activity_time = m_time.group(1)
                        break
                    elif "not shortlisted" in line_lower:
                        status_text = "Not Shortlisted"
                        notif_type = "NOT_SHORTLISTED"
                        m_time = re.search(time_pattern, line, re.IGNORECASE)
                        if m_time:
                            activity_time = m_time.group(1)
                        break
                    elif "shortlisted" in line_lower:
                        status_text = "Shortlisted"
                        notif_type = "SHORTLISTED"
                        m_time = re.search(time_pattern, line, re.IGNORECASE)
                        if m_time:
                            activity_time = m_time.group(1)
                        break
                    elif "application viewed" in line_lower:
                        status_text = "Application Viewed"
                        notif_type = "RESUME_VIEWED"
                        m_time = re.search(time_pattern, line, re.IGNORECASE)
                        if m_time:
                            activity_time = m_time.group(1)
                        break

                if status_text:
                    card_url = ""
                    try:
                        card_link = await card.query_selector("a[href]")
                        if card_link:
                            raw_href = await card_link.get_attribute("href")
                            if raw_href:
                                if raw_href.startswith("/"):
                                    card_url = f"https://www.naukri.com{raw_href}"
                                elif raw_href.startswith("http"):
                                    card_url = raw_href
                    except Exception:
                        pass

                    records.append({
                        "job_title": title,
                        "company_name": company,
                        "status_text": status_text,
                        "notification_type": notif_type,
                        "activity_time": activity_time or "recently",
                        "message_text": f"Naukri Portal Status: {status_text} for {title} at {company}",
                        "external_url": card_url,
                        "source": "historypage"
                    })

        except Exception as e:
            logger.warning(f"Error parsing Naukri history page for user {self.user_id}: {e}")

        return metrics, records

    async def parse_notifications_feed(self, page) -> List[Dict[str, Any]]:
        """
        Extracts recruiter job invites, email alerts, and view events from Naukri notifications.
        (Images 1, 2, 3)
        """
        feed_records: List[Dict[str, Any]] = []
        try:
            # 1. Click Naukri's live global notification bell button (.nI-gNb-ncr__icon-wrapper / .nI-gNb-notif-center)
            bell_selectors = [
                "button.nI-gNb-ncr__icon-wrapper",
                "div.nI-gNb-notif-center",
                "span.ni-gnb-icn-bell",
                "a[href*='notification']",
                "span[class*='bell']",
            ]
            for b_sel in bell_selectors:
                bell_elem = await page.query_selector(b_sel)
                if bell_elem and await bell_elem.is_visible():
                    try:
                        await bell_elem.click(timeout=5000)
                        await asyncio.sleep(2.5)
                        break
                    except Exception:
                        pass

            # 2. Scan Naukri live notification drawer items (.nI-gNb-ncr__menu-item*) and legacy fallbacks
            items = await page.query_selector_all(
                "div.nI-gNb-ncr__menu-item, li.nI-gNb-ncr__menu-item, "
                "a:has(.nI-gNb-ncr__menu-item-content), div:has(> .nI-gNb-ncr__menu-item-content), "
                "div[class*='Notification'], div[class*='notification-item'], div[class*='notifTuple']"
            )
            if not items:
                items = await page.query_selector_all("div[class*='nI-gNb-ncr__menu-item-content'], div[class*='list'] > div, div[class*='item']")

            for item in items:
                text = (await item.inner_text()).strip()
                if not text:
                    continue

                lower_text = text.lower()
                # Check for target recruiter/application triggers
                if not any(k in lower_text for k in ["resume", "shortlisted", "invited", "nvite", "emailed", "viewed", "application", "recruiter", "message"]):
                    continue

                lines = [l.strip() for l in text.split("\n") if l.strip()]
                message_text = lines[0] if lines else text
                notif_type = classify_notification_type(text)

                # Extract time: e.g. "4h ago", "1d ago", "today", "just now"
                m_time = re.search(r"(\d+\s*(?:d|w|m|h|mins?|days?|weeks?|hours?|minutes?)\s*ago|\btoday\b|\byesterday\b|\bjust now\b)", text, re.IGNORECASE)
                activity_time = m_time.group(1) if m_time else "recently"

                # Extract company or role if present
                company = "Naukri Recruiter"
                title = "Job Opportunity"
                # If Job NVite: e.g. "Recruiter considers you a good fit for Python Developer role 3.0 - 6.0 L... Job NVite | Software Product Client"
                m_role = re.search(r"for\s+([^,]+?)\s+role", text, re.IGNORECASE)
                if m_role:
                    title = m_role.group(1).strip()

                m_client = re.search(r"Job\s*NVite\s*\|\s*([^|\n]+)", text, re.IGNORECASE)
                if m_client:
                    company = m_client.group(1).strip()
                elif len(lines) > 1 and not re.search(r"ago$|History$", lines[1]):
                    company = lines[1]

                item_url = ""
                try:
                    item_link = await item.query_selector("a[href]")
                    if item_link:
                        raw_href = await item_link.get_attribute("href")
                        if raw_href:
                            if raw_href.startswith("/"):
                                item_url = f"https://www.naukri.com{raw_href}"
                            elif raw_href.startswith("http"):
                                item_url = raw_href
                except Exception:
                    pass

                feed_records.append({
                    "job_title": title,
                    "company_name": company,
                    "status_text": notif_type.replace("_", " ").title(),
                    "notification_type": notif_type,
                    "activity_time": activity_time,
                    "message_text": message_text,
                    "external_url": item_url,
                    "source": "notifications_feed"
                })

        except Exception as e:
            logger.warning(f"Error parsing notifications feed for user {self.user_id}: {e}")

        return feed_records

    async def sync(self, db: Session) -> Dict[str, Any]:
        """
        Executes end-to-end status sync for this user:
          1. Acquires isolated per-user execution lock.
          2. Validates session connection.
          3. Launches Playwright with user's session vault.
          4. Scrapes /myapply/historypage and notifications feed.
          5. Idempotently upserts into naukri_notifications and updates applications table.
        """
        if not self.is_session_connected():
            return {
                "status": "not_connected",
                "message": "Naukri account is not connected. Please connect via Mobile OTP in Settings.",
                "total_applies": 0,
                "application_updates": 0,
                "recruiter_actions": 0,
                "new_notifications": 0,
            }

        async with async_user_browser_lock(self.user_id):
            from app.config import (
                get_playwright_proxy_fallback_configs,
                is_proxy_tunnel_error,
                mark_sticky_proxy_failed,
            )

            browser_mgr = BrowserSessionManager(
                session_dir=self.session_dir,
                headless=self.headless,
                user_id=self.user_id,
            )
            new_notifications_count = 0
            updated_apps_count = 0
            candidates = get_playwright_proxy_fallback_configs(user_id=self.user_id, allow_all_india=False)
            proxy_attempts: List[Optional[Dict[str, str]]] = list(candidates)[:4] if candidates else [None]
            total_attempts = len(proxy_attempts)

            try:
                metrics: Dict[str, int] = {}
                history_records: List[Dict[str, Any]] = []
                feed_records: List[Dict[str, Any]] = []
                last_nav_err: Optional[Exception] = None

                for attempt_idx, proxy_cfg in enumerate(proxy_attempts):
                    retry_needed = False
                    async with browser_mgr.get_context(headless=self.headless, proxy_cfg=proxy_cfg) as context:
                        page = await context.new_page()

                        # 1. Navigate to Naukri Application History page and wait for React data hydration
                        target_url = "https://www.naukri.com/myapply/historypage?src=gnbOpportunities"
                        print(f"[NAUKRI_TRACKER] User {self.user_id}: Navigating to {target_url}", flush=True)
                        logger.info(f"User {self.user_id}: Navigating to {target_url}")

                        try:
                            await page.goto(target_url, wait_until="domcontentloaded", timeout=35000)
                            for _ in range(24):
                                body_preview = await page.evaluate("() => (document.body && document.body.innerText ? document.body.innerText : '')")
                                if "total" in body_preview.lower() and "applies" in body_preview.lower():
                                    break
                                if "nlogin" in page.url.lower():
                                    break
                                await asyncio.sleep(0.5)
                            await asyncio.sleep(1.0)
                        except Exception as e:
                            last_nav_err = e
                            if (is_proxy_tunnel_error(e) or "timeout" in str(e).lower()) and attempt_idx < total_attempts - 1:
                                if attempt_idx == 0 and proxy_cfg:
                                    mark_sticky_proxy_failed(self.user_id)
                                logger.warning(
                                    f"User {self.user_id}: Naukri tracker proxy attempt {attempt_idx + 1}/{total_attempts} failed ({e}); retrying via backup South IP..."
                                )
                                retry_needed = True
                            else:
                                logger.warning(f"Initial page navigation timed out, continuing: {e}")

                        if retry_needed:
                            continue

                        # 2. Check if redirected to login (session expired)
                        current_url = page.url.lower()
                        if "nlogin" in current_url or "login" in current_url:
                            return {
                                "status": "session_expired",
                                "message": "Naukri session has expired. Please re-authenticate via Mobile OTP in Settings.",
                                "total_applies": 0,
                                "application_updates": 0,
                                "recruiter_actions": 0,
                                "new_notifications": 0,
                            }

                        # 3. Parse History Page
                        metrics, history_records = await self.parse_history_page(page)

                        # 4. Parse Notifications Feed (try current page first, fall back to mnjuser/homepage global navbar bell if empty)
                        feed_records = await self.parse_notifications_feed(page)
                        if not feed_records:
                            try:
                                await page.goto("https://www.naukri.com/mnjuser/homepage", wait_until="domcontentloaded", timeout=35000)
                                await asyncio.sleep(3.0)
                                feed_records = await self.parse_notifications_feed(page)
                            except Exception as home_err:
                                logger.debug(f"Homepage bell fallback notice for User {self.user_id}: {home_err}")
                                if not metrics and not history_records and is_proxy_tunnel_error(home_err) and attempt_idx < total_attempts - 1:
                                    if attempt_idx == 0 and proxy_cfg:
                                        mark_sticky_proxy_failed(self.user_id)
                                    last_nav_err = home_err
                                    retry_needed = True

                        if not retry_needed:
                            break

                if retry_needed and last_nav_err is not None:
                    raise last_nav_err

                all_scraped = history_records + feed_records
                print(
                    f"[NAUKRI_TRACKER] User {self.user_id}: Parsed metrics={metrics}, history={len(history_records)}, feed={len(feed_records)}",
                    flush=True,
                )
                logger.info(f"User {self.user_id}: Found {len(all_scraped)} status & notification records.")

                # 5. Idempotent Upsert & Local Application Matching
                # Fetch all user applications to link job_id and update status
                user_apps = db.query(Application).join(Job).filter(Application.user_id == self.user_id).all()
                app_by_company: Dict[str, List[Application]] = defaultdict(list)
                for app in user_apps:
                    norm_co = normalize_string(app.job.company_name if app.job else "")
                    if norm_co and len(norm_co) >= 2:
                        app_by_company[norm_co].append(app)

                # Pre-load existing dedupe keys to eliminate duplicate DB queries and prevent UNIQUE constraint collision
                existing_keys = set(
                    k[0] for k in db.query(NaukriNotification.dedupe_key)
                    .filter(NaukriNotification.user_id == self.user_id)
                    .all()
                )
                seen_in_batch = set()

                batch_base_time = utc_now()
                for idx, rec in enumerate(all_scraped):
                    company = rec.get("company_name", "")
                    title = rec.get("job_title", "")
                    notif_type = rec.get("notification_type", "RESUME_VIEWED")
                    act_time = rec.get("activity_time", "")
                    msg = rec.get("message_text", "")

                    # Compute deterministic dedupe key including message snippet for distinction
                    dedupe_raw = f"{company.strip().lower()}:{title.strip().lower()}:{notif_type}:{act_time.strip().lower()}:{msg.strip().lower()[:50]}"
                    dedupe_key = hashlib.md5(dedupe_raw.encode("utf-8")).hexdigest()

                    # Match with user application
                    candidate_apps: List[Application] = []
                    norm_scraped_co = normalize_string(company)
                    if norm_scraped_co and len(norm_scraped_co) >= 2:
                        if norm_scraped_co in app_by_company:
                            candidate_apps = app_by_company[norm_scraped_co]
                        else:
                            # Fuzzy partial substring match (require minimum 3 characters to avoid empty or single-char false matches)
                            if len(norm_scraped_co) >= 3:
                                for k, v_list in app_by_company.items():
                                    if len(k) >= 3 and (k in norm_scraped_co or norm_scraped_co in k):
                                        candidate_apps = v_list
                                        break

                    matched_app = None
                    if candidate_apps:
                        norm_scraped_title = normalize_string(title)
                        if norm_scraped_title and len(norm_scraped_title) >= 3:
                            for a in candidate_apps:
                                app_title = normalize_string(a.job.job_title if a.job else "")
                                if app_title and (norm_scraped_title in app_title or app_title in norm_scraped_title):
                                    matched_app = a
                                    break
                        if not matched_app:
                            matched_app = candidate_apps[-1]

                    job_id = matched_app.job_id if matched_app else None

                    # If matched application, update portal status with normalized notif_type token
                    if matched_app:
                        matched_app.portal_status = notif_type or rec.get("status_text", "")
                        matched_app.portal_updated_at = utc_now()
                        # If shortlisted, elevate status to Interview if currently Applied
                        if notif_type == "SHORTLISTED" and matched_app.status == "Applied":
                            matched_app.status = "Interview"
                            updated_apps_count += 1
                        elif notif_type == "NOT_SHORTLISTED" and matched_app.status == "Applied":
                            matched_app.status = "Rejected"
                            updated_apps_count += 1

                    if dedupe_key not in existing_keys and dedupe_key not in seen_in_batch:
                        seen_in_batch.add(dedupe_key)
                        new_notif = NaukriNotification(
                            user_id=self.user_id,
                            job_id=job_id,
                            notification_type=notif_type,
                            company_name=company,
                            job_title=title,
                            message_text=msg,
                            activity_time=act_time,
                            external_url=rec.get("external_url", ""),
                            is_read=False,
                            dedupe_key=dedupe_key,
                            created_at=batch_base_time - timedelta(milliseconds=idx),
                        )
                        db.add(new_notif)
                        new_notifications_count += 1

                db.commit()

                # Recalculate accurate metrics based on database state for this user
                db_metrics = get_user_naukri_stats(self.user_id, db)

                # Emit SSE event for real-time frontend notification
                try:
                    emit_event(
                        f"naukri:{self.user_id}",
                        "status_synced",
                        {
                            "user_id": self.user_id,
                            "total_applies": db_metrics["total_applies"],
                            "application_updates": db_metrics["application_updates"],
                            "recruiter_actions": db_metrics["recruiter_actions"],
                            "new_notifications": new_notifications_count,
                            "updated_applications": updated_apps_count,
                        }
                    )
                except Exception as sse_err:
                    logger.debug(f"SSE emit note: {sse_err}")

                return {
                    "status": "success",
                    "message": "Naukri application status synced successfully.",
                    "total_applies": db_metrics["total_applies"],
                    "application_updates": db_metrics["application_updates"],
                    "recruiter_actions": db_metrics["recruiter_actions"],
                    "new_notifications": new_notifications_count,
                    "updated_applications": updated_apps_count,
                    "synced_at": datetime.now(timezone.utc).isoformat()
                }

            except Exception as e:
                db.rollback()
                logger.error(f"User {self.user_id}: Failed to sync Naukri status: {e}")
                return {
                    "status": "error",
                    "message": f"Sync failed: {str(e)}",
                    "total_applies": 0,
                    "application_updates": 0,
                    "recruiter_actions": 0,
                    "new_notifications": 0,
                }


# ==============================================================================
# Helper CRUD Functions for REST API Endpoints (Step 3)
# ==============================================================================

def _parse_activity_age(activity_time: Optional[str]) -> timedelta:
    """Converts Naukri relative time strings ('4h ago', 'today', '2w ago') into an approximate age timedelta."""
    raw = (activity_time or "").strip().lower()
    if not raw or raw in ("just now", "today", "recently"):
        return timedelta(0)
    if "yesterday" in raw:
        return timedelta(days=1)

    m = re.search(r"(\d+)\s*(min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days|w|wk|wks|week|weeks|mo|mon|month|months|m)\b", raw)
    if not m:
        return timedelta(0)

    val = int(m.group(1))
    unit = m.group(2)
    if unit.startswith(("min",)):
        return timedelta(minutes=val)
    if unit.startswith("h"):
        return timedelta(hours=val)
    if unit.startswith("d"):
        return timedelta(days=val)
    if unit.startswith("w"):
        return timedelta(weeks=val)
    if unit.startswith(("mo", "m")):
        return timedelta(days=val * 30)
    return timedelta(0)


def _notification_sort_key(notif: NaukriNotification) -> tuple:
    """Orders notifications strictly newest-first using (created_at - activity_age), preserving batch top-to-bottom order."""
    base_dt = notif.created_at or datetime(1970, 1, 1, tzinfo=timezone.utc)
    if base_dt.tzinfo is None:
        base_dt = base_dt.replace(tzinfo=timezone.utc)
    event_ts = (base_dt - _parse_activity_age(notif.activity_time)).timestamp()
    # Bucket to 5s so items scraped in the exact same batch with equal relative age stay in Naukri's top-to-bottom order
    event_bucket = int(event_ts // 5)
    return (-event_bucket, notif.id or 0)


def get_user_naukri_notifications(user_id: int, db: Session, limit: int = 50) -> List[NaukriNotification]:
    """Retrieves newest-first notification events strictly scoped to user_id."""
    fetch_cap = max(limit * 4, 200)
    rows = db.query(NaukriNotification).filter(
        NaukriNotification.user_id == user_id
    ).order_by(desc(NaukriNotification.created_at), desc(NaukriNotification.id)).limit(fetch_cap).all()
    rows.sort(key=_notification_sort_key)
    return rows[:limit]


def get_user_unread_count(user_id: int, db: Session) -> int:
    """Calculates active unread badge number (e.g. [1], [2], [3]) for the bell icon."""
    return db.query(func.count(NaukriNotification.id)).filter(
        NaukriNotification.user_id == user_id,
        NaukriNotification.is_read == False
    ).scalar() or 0


def mark_user_notifications_read(user_id: int, db: Session) -> int:
    """Atomically marks all unread notifications as read so the badge disappears."""
    updated = db.query(NaukriNotification).filter(
        NaukriNotification.user_id == user_id,
        NaukriNotification.is_read == False
    ).update({"is_read": True}, synchronize_session=False)
    db.commit()
    return updated


def mark_single_notification_read(notification_id: int, user_id: int, db: Session) -> bool:
    """Atomically marks a single notification as read when candidate clicks it."""
    notif = db.query(NaukriNotification).filter(
        NaukriNotification.id == notification_id,
        NaukriNotification.user_id == user_id
    ).first()
    if notif:
        notif.is_read = True
        db.commit()
        return True
    return False


def get_user_naukri_stats(user_id: int, db: Session) -> Dict[str, Any]:
    """Computes high-level KPI metrics for the notification drawer top bar."""
    total_applies = db.query(func.count(Application.id)).filter(
        Application.user_id == user_id,
        Application.status.in_(["Applied", "Interview", "Offer", "Rejected"])
    ).scalar() or 0
    total_events = db.query(func.count(NaukriNotification.id)).filter(NaukriNotification.user_id == user_id).scalar() or 0
    recruiter_actions = db.query(func.count(NaukriNotification.id)).filter(
        NaukriNotification.user_id == user_id,
        NaukriNotification.notification_type.in_(["RESUME_VIEWED", "SHORTLISTED", "JOB_INVITE", "RECRUITER_EMAILED"])
    ).scalar() or 0
    unread_count = get_user_unread_count(user_id, db)

    return {
        "total_applies": total_applies,
        "application_updates": total_events,
        "recruiter_actions": recruiter_actions,
        "unread_count": unread_count,
    }
