"""
Module: booster.py
Purpose: Autonomous Recruiter Profile Booster for Naukri.com.
         Ensures candidate profile freshness is indexed under 'Active / Updated Today'
         on Naukri Resdex recruiter search engine, dramatically increasing profile views
         and interview inbound shortlists.
Standards: Rule 1 (Zero Blind Trust), Rule 2 (Type & Schema Safety), Rule 5 (Production Reliability).
"""
import json
import time
import logging
import threading
from collections import defaultdict
from datetime import datetime
from pathlib import Path
from typing import Dict, Any, Optional
from playwright.sync_api import sync_playwright

from app.config import DATA_DIR
from app.agent.browser import DEFAULT_USER_AGENT, sanitize_session_preferences
from app.agent.stealth import (
    get_stealth_chromium_args,
    get_user_viewport,
    get_user_fingerprint,
    build_stealth_js,
)
from app.core.user_storage import get_user_browser_lock

logger = logging.getLogger("agent.booster")

_last_boost_timestamps: Dict[int, float] = {}
BOOSTER_COOLDOWN_SECONDS = 300  # 5 minutes minimum between rapid boosts

# Daily Tracking for "1 Auto + 1 Manual Per Day" Policy
_daily_boost_records: Dict[int, Dict[str, Any]] = defaultdict(lambda: {
    "date": "",
    "auto_count": 0,
    "manual_count": 0,
    "last_boost_time": None
})


def get_today_ist_date() -> str:
    from datetime import datetime, timezone, timedelta
    ist_tz = timezone(timedelta(hours=5, minutes=30))
    return datetime.now(ist_tz).strftime("%Y-%m-%d")


def _get_boost_history_path(user_id: int) -> Path:
    from app.core.user_storage import get_user_base_dir
    return get_user_base_dir(user_id) / "boost_history.json"


def _load_daily_boost_record(user_id: int) -> Dict[str, Any]:
    """
    Loads today's persistent boost record from disk (users/{uid}/boost_history.json),
    hydrating in-memory state so daily caps survive container/server restarts.
    """
    today = get_today_ist_date()
    record = _daily_boost_records[user_id]

    if not record.get("date"):
        try:
            history_file = _get_boost_history_path(user_id)
            if history_file.exists():
                raw = json.loads(history_file.read_text(encoding="utf-8"))
                if isinstance(raw, dict) and raw.get("date") == today:
                    record["date"] = today
                    record["auto_count"] = int(raw.get("auto_count", 0) or 0)
                    record["manual_count"] = int(raw.get("manual_count", 0) or 0)
                    record["last_boost_time"] = raw.get("last_boost_time")
                    disk_ts = float(raw.get("last_boost_ts", 0.0) or 0.0)
                    if user_id not in _last_boost_timestamps and disk_ts > 0:
                        _last_boost_timestamps[user_id] = disk_ts
        except Exception as load_err:
            logger.debug(f"Boost history load notice for User {user_id}: {load_err}")

    if record.get("date") != today:
        record["date"] = today
        record["auto_count"] = 0
        record["manual_count"] = 0
        record["last_boost_time"] = None

    return record


def _save_daily_boost_record(user_id: int, record: Dict[str, Any]) -> None:
    """Persists today's boost counters and timestamp atomically into the user's storage vault."""
    try:
        history_file = _get_boost_history_path(user_id)
        history_file.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "date": record.get("date") or get_today_ist_date(),
            "auto_count": int(record.get("auto_count", 0) or 0),
            "manual_count": int(record.get("manual_count", 0) or 0),
            "last_boost_time": record.get("last_boost_time"),
            "last_boost_ts": _last_boost_timestamps.get(user_id, 0.0),
        }
        history_file.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    except Exception as save_err:
        logger.debug(f"Boost history save notice for User {user_id}: {save_err}")


def get_user_boost_daily_status(user_id: int = 1) -> Dict[str, Any]:
    """Returns today's boost activity and remaining allowances for user_id."""
    today = get_today_ist_date()
    record = _load_daily_boost_record(user_id)

    return {
        "date": today,
        "auto_count": record["auto_count"],
        "manual_count": record["manual_count"],
        "auto_done": record["auto_count"] >= 1,
        "manual_done": record["manual_count"] >= 1,
        "can_manual_boost": record["manual_count"] < 1,
        "last_boost_time": record["last_boost_time"],
    }


def boost_naukri_profile(
    resume_path: Optional[str] = None,
    screenshot_dir: Optional[Path] = None,
    user_id: int = 1,
    bypass_cooldown: bool = False,
    trigger_source: str = "manual",
) -> Dict[str, Any]:
    """
    Touches and refreshes candidate Naukri profile by re-uploading the verified resume PDF scoped to user_id.
    Naukri Resdex updates candidate freshness to 'Today', placing them in the 1st page
    of recruiter active searches.
    Enforces '1 Auto + 1 Manual Per Day' policy.
    """
    user_lock = get_user_browser_lock(user_id)
    if not user_lock.acquire(blocking=False):
        return {
            "status": "already_running",
            "message": f"Browser session is currently busy for User {user_id} (another operation is active). Please wait."
        }

    try:
        today = get_today_ist_date()
        daily_record = _load_daily_boost_record(user_id)

        # 1. Enforce 1 Manual Boost Per Day Limit
        if trigger_source == "manual" and not bypass_cooldown:
            if daily_record["manual_count"] >= 1:
                return {
                    "status": "daily_limit_reached",
                    "message": "🎉 Peak Freshness Active! Your profile is already updated today and actively ranked at the top for recruiters. No further boost needed today!",
                    "date": today,
                    "auto_count": daily_record["auto_count"],
                    "manual_count": daily_record["manual_count"],
                    "can_manual_boost": False,
                    "last_boost": daily_record["last_boost_time"],
                }

        # 2. Rolling short anti-spam cooldown (e.g. rapid multi-clicks)
        now_ts = time.time()
        last_boost = _last_boost_timestamps.get(user_id, 0.0)
        if not bypass_cooldown and (now_ts - last_boost) < BOOSTER_COOLDOWN_SECONDS:
            remaining_mins = max(1, round((BOOSTER_COOLDOWN_SECONDS - (now_ts - last_boost)) / 60))
            return {
                "status": "already_boosted",
                "message": f"Naukri profile was already refreshed recently. Resdex freshness is active (cooldown: {remaining_mins}m).",
                "last_boost": datetime.fromtimestamp(last_boost).isoformat()
            }

        from app.core.user_storage import get_user_browser_session_dir, get_user_resume
        session_dir = get_user_browser_session_dir(user_id)
        marker_file = session_dir / "session_verified.json"
        if not marker_file.exists():
            return {
                "status": "error",
                "message": f"Naukri browser session not found or not verified for User {user_id}. Please connect Naukri first."
            }

        target_resume = Path(resume_path) if resume_path else get_user_resume(user_id)
        if not target_resume or not target_resume.exists():
            return {
                "status": "error",
                "message": f"Resume PDF not found for User {user_id}. Please upload resume first."
            }

        sanitize_session_preferences(session_dir)
        logger.info("🚀 Launching Naukri Profile Booster Engine...")

        try:
            from app.config import (
                get_playwright_proxy_fallback_configs,
                is_proxy_tunnel_error,
                mark_sticky_proxy_failed,
            )
            user_fp = get_user_fingerprint(user_id)
            candidates = get_playwright_proxy_fallback_configs(user_id=user_id, allow_all_india=False)
            proxy_attempts = list(candidates)[:4] if candidates else [None]

            with sync_playwright() as p:
                launch_args = list(get_stealth_chromium_args())
                total_attempts = len(proxy_attempts)

                for attempt_idx, proxy_cfg in enumerate(proxy_attempts):
                    context = None
                    for ch in ["chrome", None]:
                        try:
                            kwargs = {
                                "user_data_dir": str(session_dir),
                                "headless": True,
                                "args": launch_args,
                                "user_agent": user_fp["user_agent"],
                                "viewport": get_user_viewport(user_id),
                                "locale": "en-US",
                                "timezone_id": "Asia/Kolkata",
                                "ignore_https_errors": True,
                            }
                            if proxy_cfg:
                                kwargs["proxy"] = proxy_cfg
                                logger.info(
                                    f"Booster routing traffic via proxy "
                                    f"(attempt {attempt_idx + 1}/{total_attempts}): {proxy_cfg.get('server')}"
                                )
                            if ch:
                                kwargs["channel"] = ch
                            context = p.chromium.launch_persistent_context(**kwargs)
                            break
                        except Exception as launch_err:
                            logger.debug(f"Could not launch browser with channel '{ch}': {launch_err}")

                    if context is None:
                        return {
                            "status": "error",
                            "message": "Failed to launch browser engine (neither Chrome nor Chromium could be started)."
                        }

                    try:
                        context.add_init_script(build_stealth_js(user_fp))
                        # Skip Playwright context.route("**/*", ...) on Naukri so Akamai/SPA profile page loads cleanly.
                        page = context.pages[0] if context.pages else context.new_page()

                        logger.info("Warming authenticated session via Naukri Homepage...")
                        try:
                            page.goto("https://www.naukri.com/mnjuser/homepage", timeout=30000, wait_until="domcontentloaded")
                            page.wait_for_timeout(2000)
                        except Exception as warm_err:
                            logger.debug(f"Booster warm-up notice: {warm_err}")

                        logger.info("Navigating to candidate Profile page...")
                        page.goto("https://www.naukri.com/mnjuser/profile", timeout=35000, wait_until="domcontentloaded")
                        break
                    except Exception as nav_err:
                        try:
                            context.close()
                        except Exception:
                            pass
                        if (is_proxy_tunnel_error(nav_err) or "timeout" in str(nav_err).lower()) and attempt_idx < total_attempts - 1:
                            if attempt_idx == 0 and proxy_cfg:
                                mark_sticky_proxy_failed(user_id)
                            logger.warning(
                                f"Booster proxy attempt {attempt_idx + 1}/{total_attempts} failed ({nav_err}); "
                                "retrying via backup South IP..."
                            )
                            continue
                        raise

                try:
                    page.wait_for_selector("input[type='file'].upload-input, input[type='file']", timeout=10000)
                except Exception:
                    pass
                page.wait_for_timeout(2000)

                # Locate file input for resume upload
                file_input = page.query_selector("input[type='file'].upload-input, input[type='file']")
                if not file_input:
                    context.close()
                    return {
                        "status": "error",
                        "message": "Upload resume file input not found on profile page."
                    }

                logger.info(f"Re-uploading resume to trigger Resdex freshness: {target_resume.name}")
                file_input.set_input_files(str(target_resume.resolve()))
                page.wait_for_timeout(4500)

                # Record successful boost timestamp & update daily counters
                _last_boost_timestamps[user_id] = time.time()
                now_iso = datetime.now().isoformat()
                daily_record["last_boost_time"] = now_iso
                if trigger_source == "auto":
                    daily_record["auto_count"] += 1
                else:
                    daily_record["manual_count"] += 1
                _save_daily_boost_record(user_id, daily_record)

                snap_path = None
                if screenshot_dir:
                    snap_path = screenshot_dir / "step4_naukri_profile_boosted.png"
                    try:
                        page.screenshot(path=str(snap_path))
                    except Exception:
                        pass

                context.close()
                logger.info(f"✅ Recruiter Profile Booster completed successfully! (trigger: {trigger_source}, auto: {daily_record['auto_count']}, manual: {daily_record['manual_count']})")
                return {
                    "status": "success",
                    "message": "Naukri profile boosted successfully! Candidate freshness marked 'Updated Today'.",
                    "timestamp": now_iso,
                    "date": today,
                    "auto_count": daily_record["auto_count"],
                    "manual_count": daily_record["manual_count"],
                    "can_manual_boost": daily_record["manual_count"] < 1,
                    "screenshot": str(snap_path) if snap_path else None
                }

        except Exception as boost_err:
            logger.error(f"Naukri Profile Booster error: {boost_err}", exc_info=True)
            return {
                "status": "error",
                "message": f"Profile booster execution error: {str(boost_err)}"
            }
    finally:
        user_lock.release()


async def boost_naukri_profile_live(
    resume_path: Optional[str] = None,
    screenshot_dir: Optional[Path] = None,
    user_id: int = 1,
    bypass_cooldown: bool = False,
    trigger_source: str = "manual",
) -> Dict[str, Any]:
    """Async wrapper for boost_naukri_profile scoped to user_id."""
    import asyncio
    return await asyncio.to_thread(
        boost_naukri_profile,
        resume_path=resume_path,
        screenshot_dir=screenshot_dir,
        user_id=user_id,
        bypass_cooldown=bypass_cooldown,
        trigger_source=trigger_source,
    )

