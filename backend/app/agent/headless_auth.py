"""
Module: headless_auth.py
Purpose: Enterprise-grade Headless Authentication Engine for Mobile Portal Connection.
Standards: Supports silent background login with Playwright async stealth, automatic OTP detection,
           and in-memory session keep-alive for mobile interactive verification.
Part of Dual-Mode Portal Connection (Mobile OTP + Laptop Browser).
"""

import sys
import time
import uuid
import json
import random
import logging
import asyncio
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional, Any, Tuple
from dataclasses import dataclass

from playwright.async_api import async_playwright, BrowserContext, Page, Playwright

# Safe Windows stdout encoding
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

backend_dir = Path(__file__).resolve().parent.parent.parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

from app.config import DATA_DIR
from app.core.user_storage import get_user_browser_session_dir, get_user_indeed_session_dir
from app.agent.browser import (
    DEFAULT_SESSION_DIR,
    sanitize_session_preferences,
    DEFAULT_USER_AGENT,
)
from app.agent.stealth import get_stealth_chromium_args, build_stealth_js, get_user_viewport, get_user_fingerprint
from login_session import check_portal_login_sync

logger = logging.getLogger("agent.headless_auth")


def _log_auth(msg: str) -> None:
    """Logs auth lifecycle events to both Python logger and stdout for Docker visibility."""
    logger.info(msg)
    print(f"[HEADLESS_AUTH] {msg}", flush=True)


async def _cleanup_playwright(context: Optional[BrowserContext], p: Optional[Playwright]) -> None:
    """Safely closes Playwright BrowserContext and Playwright instance."""
    if context:
        try:
            await context.close()
        except Exception:
            pass
    if p:
        try:
            await p.stop()
        except Exception:
            pass


async def _query_first_visible(page: Page, selectors: list[str]) -> Tuple[Optional[Any], Optional[str]]:
    """Queries selectors one at a time (preventing mixed CSS/text parser errors) and returns the first visible match."""
    for sel in selectors:
        try:
            el = await page.query_selector(sel)
            if el and await el.is_visible():
                return el, sel
        except Exception as e:
            logger.debug(f"Selector check skipped ({sel}): {e}")
    return None, None


async def _is_access_denied(page: Page) -> bool:
    """Detects Akamai / WAF Access Denied pages cleanly."""
    try:
        title = (await page.title() or "").strip().lower()
        if "access denied" in title:
            return True
        snippet = await page.evaluate("() => (document.body && document.body.innerText ? document.body.innerText.slice(0, 400) : '')")
        low = (snippet or "").lower()
        return "access denied" in low or "you don't have permission to access" in low
    except Exception:
        return False


def _is_otp_sent_disclaimer(text: str) -> bool:
    """Returns True for Naukri's standard post-Get-OTP privacy disclaimer ('An OTP has been sent... may not receive if not registered')."""
    low = (text or "").strip().lower()
    return "otp has been sent" in low or "otp sent to" in low


async def _read_naukri_error(page: Page) -> Optional[str]:
    """Reads visible Naukri error text safely without mixing CSS and text= selectors."""
    err_selectors = [
        ".server-err",
        ".err",
        ".error-message",
        "[class*='errorMessage']",
        "[class*='err-msg']",
        "[role='alert']",
    ]
    for sel in err_selectors:
        try:
            for el in await page.query_selector_all(sel):
                if await el.is_visible():
                    txt = (await el.inner_text() or "").strip()
                    if len(txt) >= 3 and not _is_otp_sent_disclaimer(txt):
                        return txt
        except Exception:
            pass

    text_err_selectors = [
        "text='Invalid OTP'",
        "text='Incorrect OTP'",
        "text='OTP expired'",
        "text=/invalid mobile|valid mobile|too many|limit exceeded|try again later|unable to send/i",
    ]
    el, _ = await _query_first_visible(page, text_err_selectors)
    if el:
        try:
            txt = (await el.inner_text() or "").strip()
            if len(txt) >= 3 and not _is_otp_sent_disclaimer(txt):
                return txt
        except Exception:
            pass
    return None


async def _detect_naukri_captcha(page: Page) -> bool:
    """Checks for a visible CAPTCHA widget on Naukri login/OTP screens."""
    captcha_selectors = [
        "iframe[src*='recaptcha']",
        "iframe[src*='captcha']",
        "iframe[title*='captcha' i]",
        "[class*='g-recaptcha']",
    ]
    el, _ = await _query_first_visible(page, captcha_selectors)
    return el is not None


async def _detect_naukri_otp_screen(page: Page) -> bool:
    """Detects genuine Naukri OTP entry screen (never matches the initial 10-digit phone input)."""
    otp_box_selectors = [
        "input[placeholder*='OTP' i]",
        "input[name*='otp' i]",
        "input.otp-input",
        ".otp-box input",
        "input.digit-input",
        "input[maxlength='1']",
        "input[type='tel'][maxlength='6']",
        "input[type='number'][maxlength='6']",
    ]
    el, _ = await _query_first_visible(page, otp_box_selectors)
    if el:
        try:
            ph = (await el.get_attribute("placeholder") or "").lower()
            if "mobile" not in ph and "10 digit" not in ph:
                return True
        except Exception:
            return True

    otp_text_selectors = [
        "text=/OTP has been sent/i",
        "text=/Enter OTP/i",
        "text=/OTP sent/i",
        "text=/Resend OTP/i",
        "text=/Verification Code/i",
        "button:has-text('Verify')",
    ]
    el, _ = await _query_first_visible(page, otp_text_selectors)
    return el is not None


async def _first_visible_locator(page: Page, selectors: list[str]) -> Tuple[Optional[Any], Optional[str]]:
    """Returns a Playwright Locator pointing strictly to the first visible element across selectors."""
    for sel in selectors:
        try:
            matches = page.locator(sel)
            count = await matches.count()
            for idx in range(count):
                candidate = matches.nth(idx)
                if await candidate.is_visible():
                    return candidate, sel
        except Exception as e:
            logger.debug(f"Locator check skipped ({sel}): {e}")
    return None, None


async def _fill_locator_safely(
    page: Page,
    selectors: list[str],
    value: str,
    delay_ms: int = 45,
    retries: int = 3,
) -> bool:
    """Fills a visible input using Playwright Locator (auto-recovers from React DOM re-renders)."""
    for attempt in range(retries):
        loc, matched_sel = await _first_visible_locator(page, selectors)
        if not loc:
            await asyncio.sleep(0.4)
            continue
        try:
            await loc.click(timeout=5000)
            await loc.fill("", timeout=5000)
            await loc.press_sequentially(value, delay=delay_ms, timeout=10000)
            return True
        except Exception as e:
            if attempt == retries - 1:
                raise
            _log_auth(f"Retrying input fill after DOM refresh ({matched_sel}, attempt {attempt + 1}): {e}")
            await asyncio.sleep(0.5)
    return False


async def _click_locator_safely(
    page: Page,
    selectors: list[str],
    retries: int = 3,
) -> Optional[str]:
    """Clicks the first visible button/link via Playwright Locator (resilient to React re-renders)."""
    for attempt in range(retries):
        loc, matched_sel = await _first_visible_locator(page, selectors)
        if not loc:
            await asyncio.sleep(0.4)
            continue
        try:
            await loc.click(timeout=5000)
            return matched_sel
        except Exception as e:
            if attempt == retries - 1:
                raise
            _log_auth(f"Retrying click after DOM refresh ({matched_sel}, attempt {attempt + 1}): {e}")
            await asyncio.sleep(0.5)
    return None


_LOCK_ACQUIRE_TIMEOUT_SECONDS = 25.0


async def _acquire_auth_lock(user_id: int) -> Tuple[Optional[Any], Optional[Dict[str, Any]]]:
    """Acquires per-user browser lock with extended timeout, or returns structured busy error."""
    from app.core.user_storage import get_user_browser_lock
    user_lock = get_user_browser_lock(user_id)
    acquired = await asyncio.to_thread(user_lock.acquire, True, _LOCK_ACQUIRE_TIMEOUT_SECONDS)
    if not acquired:
        return None, {
            "status": "ERROR",
            "message": f"Browser session for User {user_id} is currently busy with another operation (Discover/Sync). Please wait 20-30s and retry once.",
            "user_id": user_id,
        }
    return user_lock, None


async def _launch_and_navigate_with_south_fallback(
    target_session_dir: Path,
    user_id: int,
    urls: List[str],
    portal_label: str = "Naukri",
    nav_timeout_ms: int = 35000,
    check_access_denied: bool = False,
) -> Tuple[Playwright, BrowserContext, Page]:
    """
    Launches persistent headless Chromium and navigates to target portal login URL.
    On proxy tunnel/timeout or Akamai Access Denied errors, cleanly closes the failed
    browser context and retries using South Main Cities backup proxies (never North India).
    """
    from app.config import (
        get_playwright_proxy_fallback_configs,
        is_proxy_tunnel_error,
        mark_sticky_proxy_failed,
    )

    candidates = get_playwright_proxy_fallback_configs(user_id=user_id, allow_all_india=False)
    attempts: List[Optional[Dict[str, str]]] = list(candidates)[:4] if candidates else [None]

    launch_args = list(get_stealth_chromium_args())
    launch_args.extend(["--no-first-run", "--no-default-browser-check"])
    user_fp = get_user_fingerprint(user_id)
    user_vp = get_user_viewport(user_id)

    total = len(attempts)
    for idx, proxy_cfg in enumerate(attempts):
        p: Optional[Playwright] = None
        context: Optional[BrowserContext] = None
        try:
            p = await async_playwright().start()
            launch_kwargs: Dict[str, Any] = {
                "user_data_dir": str(target_session_dir),
                "headless": True,
                "args": launch_args,
                "user_agent": user_fp["user_agent"],
                "viewport": user_vp,
                "locale": "en-US",
                "timezone_id": "Asia/Kolkata",
                "ignore_https_errors": True,
            }
            if proxy_cfg:
                launch_kwargs["proxy"] = proxy_cfg

            for ch in ["chrome", "msedge", None]:
                try:
                    kw = dict(launch_kwargs)
                    if ch:
                        kw["channel"] = ch
                    context = await p.chromium.launch_persistent_context(**kw)
                    break
                except Exception as e:
                    logger.debug(f"Could not launch channel={ch}: {e}")

            if not context:
                context = await p.chromium.launch_persistent_context(**launch_kwargs)

            await context.add_init_script(build_stealth_js(user_fp))
            page = context.pages[0] if context.pages else await context.new_page()

            nav_success = False
            nav_err_inner: Optional[Exception] = None
            for target_url in urls:
                try:
                    _log_auth(f"User {user_id}: Navigating to {target_url} ...")
                    await page.goto(target_url, wait_until="domcontentloaded", timeout=nav_timeout_ms)
                    nav_success = True
                    break
                except Exception as inner_e:
                    nav_err_inner = inner_e
                    logger.debug(f"{portal_label} nav notice ({target_url}): {inner_e}")

            if not nav_success and nav_err_inner is not None:
                raise nav_err_inner

            if check_access_denied and await _is_access_denied(page):
                _log_auth(f"User {user_id}: {portal_label} returned Access Denied on proxy attempt {idx + 1}/{total}.")
                await _cleanup_playwright(context, p)
                if idx == 0 and proxy_cfg:
                    mark_sticky_proxy_failed(user_id)
                if idx < total - 1:
                    continue
                raise RuntimeError(f"{portal_label} temporarily blocked the login page (Access Denied). Please try again in a moment.")

            return p, context, page
        except Exception as err:
            await _cleanup_playwright(context, p)
            if idx == 0 and proxy_cfg and (is_proxy_tunnel_error(err) or "timeout" in str(err).lower()):
                mark_sticky_proxy_failed(user_id)
            can_retry = (
                idx < total - 1
                and (is_proxy_tunnel_error(err) or "timeout" in str(err).lower())
            )
            if can_retry:
                _log_auth(f"User {user_id}: {portal_label} proxy attempt {idx + 1}/{total} failed ({err}); retrying via backup South IP...")
                continue
            raise

    raise RuntimeError(f"Unable to launch {portal_label} headless session for User {user_id}.")


@dataclass
class PendingAuthSession:
    """Tracks an active headless browser session waiting for user OTP."""
    session_id: str
    portal: str
    identifier: str
    playwright: Playwright
    context: BrowserContext
    page: Page
    created_at: float
    timeout_sec: float = 120.0  # 2 minutes keep-alive for user to enter SMS/email OTP
    user_id: int = 1
    session_dir: Optional[Path] = None
    lock_held: bool = False


class HeadlessAuthManager:
    """
    Manages headless browser instances for mobile portal login & OTP validation.
    Runs asynchronously on the native event loop to guarantee 100% stability
    across Windows asyncio environments without sync/async conflicts.
    """

    def __init__(self, session_dir: Optional[Path] = None, indeed_session_dir: Optional[Path] = None):
        self.session_dir = Path(session_dir or DEFAULT_SESSION_DIR)
        self.session_dir.mkdir(parents=True, exist_ok=True)
        self.indeed_session_dir = Path(indeed_session_dir or (DATA_DIR / "indeed_session"))
        self.indeed_session_dir.mkdir(parents=True, exist_ok=True)
        self._active_sessions: Dict[str, PendingAuthSession] = {}

    async def cleanup_expired_sessions(self) -> None:
        """Closes and removes any abandoned login sessions older than timeout_sec."""
        now = time.time()
        expired_ids = [
            sid for sid, s in list(self._active_sessions.items())
            if now - s.created_at > s.timeout_sec
        ]
        for sid in expired_ids:
            logger.info(f"Closing expired headless auth session {sid}")
            await self.close_session(sid)

    async def close_user_sessions(self, user_id: int) -> None:
        """Closes all active/pending auth sessions for a specific user and immediately releases browser locks."""
        stale_sids = [
            sid for sid, s in list(self._active_sessions.items())
            if s.user_id == user_id
        ]
        for sid in stale_sids:
            logger.info(f"Proactively terminating pending auth session {sid} for User {user_id}")
            await self.close_session(sid)

    async def close_session(self, session_id: str) -> None:
        """Safely closes Playwright context and frees resources asynchronously, guaranteed to release lock."""
        session = self._active_sessions.pop(session_id, None)
        if session:
            try:
                if session.context:
                    try:
                        await session.context.close()
                    except Exception as e:
                        logger.debug(f"Notice closing context: {e}")
                if session.playwright:
                    try:
                        await session.playwright.stop()
                    except Exception as e:
                        logger.debug(f"Notice stopping playwright: {e}")
            finally:
                if getattr(session, "lock_held", False):
                    from app.core.user_storage import get_user_browser_lock
                    try:
                        get_user_browser_lock(session.user_id).release()
                    except Exception:
                        pass
                    session.lock_held = False

    def _close_session(self, session_id: str) -> None:
        """Sync fallback helper for task/signal handlers with guaranteed lock release."""
        session = self._active_sessions.pop(session_id, None)
        if session:
            try:
                loop = asyncio.get_event_loop()
                if loop.is_running():
                    if session.context:
                        loop.create_task(session.context.close())
                    if session.playwright:
                        loop.create_task(session.playwright.stop())
                else:
                    if session.context:
                        loop.run_until_complete(session.context.close())
                    if session.playwright:
                        loop.run_until_complete(session.playwright.stop())
            except Exception:
                pass
            finally:
                if getattr(session, "lock_held", False):
                    from app.core.user_storage import get_user_browser_lock
                    try:
                        get_user_browser_lock(session.user_id).release()
                    except Exception:
                        pass
                    session.lock_held = False

    async def start_naukri_login(
        self,
        identifier: str,
        password: Optional[str] = None,
        use_otp_mode: bool = False,
        custom_session_id: Optional[str] = None,
        user_id: int = 1,
    ) -> Dict[str, Any]:
        """
        Initiates headless Naukri login using Playwright async stealth scoped strictly to user_id.
        """
        await self.cleanup_expired_sessions()
        # Proactively terminate any prior pending/stale auth sessions for this user so locks are immediately released
        await self.close_user_sessions(user_id)
        session_id = custom_session_id or str(uuid.uuid4())
        target_session_dir = get_user_browser_session_dir(user_id)
        sanitize_session_preferences(target_session_dir)

        user_lock, lock_err = await _acquire_auth_lock(user_id)
        if lock_err:
            return lock_err
        lock_held = True

        p = None
        context = None
        try:
            p, context, page = await _launch_and_navigate_with_south_fallback(
                target_session_dir=target_session_dir,
                user_id=user_id,
                urls=["https://www.naukri.com/nlogin/login"],
                portal_label="Naukri",
                nav_timeout_ms=35000,
                check_access_denied=True,
            )

            # Wait cleanly up to 15s for Naukri React login DOM or WAF block (avoid fixed 2s proxy race)
            login_ready_selectors = [
                "button:has-text('Use OTP')",
                "a:has-text('Use OTP')",
                ".otp-link",
                "#usernameField",
                "input[type='tel']",
                "input[placeholder*='Email' i]",
            ]
            page_ready = False
            for _ in range(30):
                if await _is_access_denied(page):
                    _log_auth(f"User {user_id}: Naukri nlogin returned Access Denied.")
                    await _cleanup_playwright(context, p)
                    return {
                        "status": "ERROR",
                        "message": "Naukri temporarily blocked the login page (Access Denied). Please try again in a moment.",
                        "portal": "naukri",
                        "user_id": user_id,
                    }
                cookies = await context.cookies()
                is_logged_in, _ = check_portal_login_sync("Naukri", page.url, cookies) if "nlogin" not in page.url else (False, "")
                if is_logged_in:
                    self._save_session_marker(page, cookies, portal="Naukri", target_dir=target_session_dir)
                    await _cleanup_playwright(context, p)
                    return {
                        "status": "SUCCESS",
                        "message": "Already authenticated into Naukri candidate session.",
                        "portal": "naukri",
                        "user_id": user_id,
                    }
                ready_el, _ = await _query_first_visible(page, login_ready_selectors)
                if ready_el:
                    page_ready = True
                    break
                await asyncio.sleep(0.5)

            if not page_ready:
                page_title = ""
                try:
                    page_title = await page.title()
                except Exception:
                    pass
                _log_auth(f"User {user_id}: Naukri login form did not load within 15s (title={page_title!r}, url={page.url})")
                await _cleanup_playwright(context, p)
                return {
                    "status": "ERROR",
                    "message": "Naukri login page took too long to load over proxy. Please retry.",
                    "portal": "naukri",
                    "user_id": user_id,
                }

            if password and not use_otp_mode:
                username_input = await page.query_selector("#usernameField, input[placeholder*='Username'], input[placeholder*='Email']")
                password_input = await page.query_selector("#passwordField, input[type='password']")
                submit_btn = await page.query_selector("button[type='submit'], .loginButton, button:has-text('Login')")

                if not username_input or not password_input or not submit_btn:
                    await _cleanup_playwright(context, p)
                    return {"status": "ERROR", "message": "Naukri login fields could not be found."}

                await username_input.click()
                await asyncio.sleep(0.2)
                await username_input.fill("")
                for c in identifier:
                    await username_input.type(c, delay=random.uniform(25, 75))
                await asyncio.sleep(0.4)

                await password_input.click()
                await asyncio.sleep(0.2)
                await password_input.fill("")
                for c in password:
                    await password_input.type(c, delay=random.uniform(25, 75))
                await asyncio.sleep(0.5)

                await submit_btn.click()
                _log_auth(f"User {user_id}: Submitted password credentials, awaiting challenge / response...")

                for _ in range(15):
                    await asyncio.sleep(1)
                    curr_url = page.url.lower()

                    if "nlogin" not in curr_url and ("mnjuser" in curr_url or "mynaukri" in curr_url or "naukri.com" in curr_url):
                        cookies = await context.cookies()
                        auth_ok, reason = check_portal_login_sync("Naukri", page.url, cookies)
                        if auth_ok:
                            self._save_session_marker(page, cookies, portal="Naukri", target_dir=target_session_dir)
                            await _cleanup_playwright(context, p)
                            return {
                                "status": "SUCCESS",
                                "message": "Successfully logged into Naukri candidate profile!",
                                "portal": "naukri",
                                "user_id": user_id,
                            }

                    err_text = await _read_naukri_error(page)
                    if err_text:
                        await _cleanup_playwright(context, p)
                        return {"status": "ERROR", "message": f"Naukri Login Failed: {err_text}"}

                    if await _detect_naukri_otp_screen(page):
                        _log_auth(f"User {user_id}: OTP Challenge detected on Naukri after password submit!")
                        self._active_sessions[session_id] = PendingAuthSession(
                            session_id=session_id,
                            portal="naukri",
                            identifier=identifier,
                            playwright=p,
                            context=context,
                            page=page,
                            created_at=time.time(),
                            user_id=user_id,
                            session_dir=target_session_dir,
                            lock_held=True,
                        )
                        return {
                            "status": "OTP_REQUIRED",
                            "session_id": session_id,
                            "portal": "naukri",
                            "message": "Naukri sent a 6-digit verification OTP to your registered mobile number.",
                            "user_id": user_id,
                        }

                await _cleanup_playwright(context, p)
                return {
                    "status": "ERROR",
                    "message": "Naukri login timed out without confirmation. Please retry.",
                    "portal": "naukri",
                    "user_id": user_id,
                }

            # Mobile OTP Mode (must confirm Use OTP -> tel input -> Get OTP -> real OTP screen)
            otp_toggle_selectors = [
                "button:has-text('Use OTP')",
                "a:has-text('Use OTP')",
                ".otp-link",
                "span:has-text('Use OTP')",
                "text=/Use OTP/i",
            ]
            toggle_sel = await _click_locator_safely(page, otp_toggle_selectors)
            if toggle_sel:
                _log_auth(f"User {user_id}: Clicked OTP toggle ({toggle_sel})")
                # Allow Naukri React form transition to settle before locating the tel input
                await asyncio.sleep(0.8)

            mobile_input = None
            get_otp_btn = None
            mobile_selectors = [
                "input[type='tel']",
                "input[placeholder*='mobile' i]",
                "input[placeholder*='10 digit' i]",
            ]
            get_otp_selectors = [
                "button:has-text('Get OTP')",
                "button:has-text('Send OTP')",
            ]
            for _ in range(20):
                mobile_input, _ = await _query_first_visible(page, mobile_selectors)
                get_otp_btn, _ = await _query_first_visible(page, get_otp_selectors)
                if mobile_input and get_otp_btn:
                    break
                await asyncio.sleep(0.5)

            if not mobile_input or not get_otp_btn:
                _log_auth(
                    f"User {user_id}: Mobile OTP form not ready (mobile_input={bool(mobile_input)}, get_otp_btn={bool(get_otp_btn)})"
                )
                await _cleanup_playwright(context, p)
                return {
                    "status": "ERROR",
                    "message": "Could not open Naukri Mobile OTP form (page timed out or layout blocked). Please retry.",
                    "portal": "naukri",
                    "user_id": user_id,
                }

            filled = await _fill_locator_safely(page, mobile_selectors, identifier, delay_ms=45)
            if not filled:
                await _cleanup_playwright(context, p)
                return {
                    "status": "ERROR",
                    "message": "Naukri mobile number field refreshed unexpectedly. Please retry.",
                    "portal": "naukri",
                    "user_id": user_id,
                }
            await asyncio.sleep(0.4)
            clicked_btn = await _click_locator_safely(page, get_otp_selectors)
            if not clicked_btn:
                await _cleanup_playwright(context, p)
                return {
                    "status": "ERROR",
                    "message": "Could not click Naukri Get OTP button. Please retry.",
                    "portal": "naukri",
                    "user_id": user_id,
                }
            _log_auth(f"User {user_id}: Clicked Get OTP for {identifier[:4]}***")

            # Verify Naukri actually transitioned to OTP screen instead of error/CAPTCHA/block
            for _ in range(24):
                await asyncio.sleep(0.5)
                if await _is_access_denied(page):
                    _log_auth(f"User {user_id}: Naukri blocked Get OTP request (Access Denied).")
                    await _cleanup_playwright(context, p)
                    return {
                        "status": "ERROR",
                        "message": "Naukri temporarily blocked the OTP request (Access Denied). Please try again shortly.",
                        "portal": "naukri",
                        "user_id": user_id,
                    }

                if await _detect_naukri_captcha(page):
                    _log_auth(f"User {user_id}: CAPTCHA detected after clicking Get OTP.")
                    await _cleanup_playwright(context, p)
                    return {
                        "status": "ERROR",
                        "message": "Naukri triggered a CAPTCHA check on OTP request. Please retry in a few minutes.",
                        "portal": "naukri",
                        "user_id": user_id,
                    }

                if await _detect_naukri_otp_screen(page):
                    _log_auth(f"User {user_id}: Confirmed Naukri OTP input screen is visible!")
                    self._active_sessions[session_id] = PendingAuthSession(
                        session_id=session_id,
                        portal="naukri",
                        identifier=identifier,
                        playwright=p,
                        context=context,
                        page=page,
                        created_at=time.time(),
                        user_id=user_id,
                        session_dir=target_session_dir,
                        lock_held=True,
                    )
                    return {
                        "status": "OTP_REQUIRED",
                        "session_id": session_id,
                        "portal": "naukri",
                        "message": f"Naukri sent an OTP to {identifier}.",
                        "user_id": user_id,
                    }

                err_text = await _read_naukri_error(page)
                if err_text:
                    _log_auth(f"User {user_id}: Naukri returned OTP error: {err_text}")
                    await _cleanup_playwright(context, p)
                    return {
                        "status": "ERROR",
                        "message": f"Naukri could not send OTP: {err_text}",
                        "portal": "naukri",
                        "user_id": user_id,
                    }

            _log_auth(f"User {user_id}: Get OTP clicked but Naukri OTP screen did not appear within 12s (url={page.url})")
            await _cleanup_playwright(context, p)
            return {
                "status": "ERROR",
                "message": "Naukri did not confirm OTP dispatch. Make sure this 10-digit mobile number is registered & verified on Naukri, then retry.",
                "portal": "naukri",
                "user_id": user_id,
            }

        except Exception as e:
            logger.error(f"Error starting headless Naukri login: {e}")
            if context:
                try:
                    await context.close()
                except Exception:
                    pass
            if p:
                try:
                    await p.stop()
                except Exception:
                    pass
            return {"status": "ERROR", "message": f"Headless login error: {str(e)}"}
        finally:
            if lock_held and session_id not in self._active_sessions:
                try:
                    user_lock.release()
                except Exception:
                    pass

    async def verify_naukri_otp(
        self,
        session_id: str,
        otp: str,
        expected_user_id: Optional[int] = None,
    ) -> Dict[str, Any]:
        """Submits user OTP to active headless Naukri browser session with user ownership validation."""
        clean_otp = otp.strip().replace(" ", "").replace("-", "")
        if not clean_otp or len(clean_otp) < 4:
            return {"status": "ERROR", "message": "Invalid OTP format. Please enter a valid 6-digit OTP."}

        session = self._active_sessions.get(session_id)
        if not session:
            return {
                "status": "ERROR",
                "message": "Login session expired or not found. Please click Connect to request a fresh OTP.",
            }

        # Multi-user security validation
        if expected_user_id is not None and session.user_id != expected_user_id:
            logger.warning(
                f"Unauthorized OTP submission: session user_id={session.user_id} does not match expected_user_id={expected_user_id}"
            )
            return {
                "status": "ERROR",
                "message": "Access denied: This login session belongs to another user account.",
            }

        target_dir = session.session_dir or get_user_browser_session_dir(session.user_id)
        page = session.page
        context = session.context
        try:
            logger.info(f"Entering OTP for session {session_id} (User {session.user_id})...")
            otp_selectors = [
                "input[placeholder*='OTP']",
                "input[name*='otp']",
                "input.otp-input",
                "input[type='tel']",
                "input[type='number']",
                "input[maxlength='6']",
                "form input[type='text']",
            ]
            otp_input = None
            for sel in otp_selectors:
                el = await page.query_selector(sel)
                if el and await el.is_visible():
                    otp_input = el
                    break

            raw_digit_inputs = await page.query_selector_all(".otp-box input, input.digit-input, [class*='otp' i] input, input[maxlength='1']")
            digit_inputs = [d for d in raw_digit_inputs if await d.is_visible()]
            if len(digit_inputs) in (4, 6) and len(clean_otp) == len(digit_inputs):
                digit_loc = page.locator(".otp-box input:visible, input.digit-input:visible, [class*='otp' i] input:visible, input[maxlength='1']:visible")
                for idx, digit in enumerate(clean_otp):
                    await digit_loc.nth(idx).click(timeout=5000)
                    await digit_loc.nth(idx).fill(digit, timeout=5000)
                    await asyncio.sleep(0.08)
            elif otp_input:
                await _fill_locator_safely(page, otp_selectors, clean_otp, delay_ms=45)
            else:
                await page.keyboard.type(clean_otp, delay=50)

            await asyncio.sleep(0.5)

            verify_btn_selectors = [
                "button:has-text('Verify')",
                "button:has-text('Submit')",
                "button:has-text('Login')",
                "button[type='submit']",
                ".submit-btn",
                ".verify-btn",
            ]
            btn_sel = await _click_locator_safely(page, verify_btn_selectors)
            if btn_sel:
                _log_auth(f"User {session.user_id}: Clicked OTP submit button ({btn_sel})")

            for _ in range(12):
                await asyncio.sleep(1)
                cookies = await context.cookies()
                auth_ok, auth_reason = check_portal_login_sync("Naukri", page.url, cookies)
                if auth_ok:
                    self._save_session_marker(page, cookies, portal="Naukri", target_dir=target_dir)
                    _log_auth(f"User {session.user_id}: ✅ OTP Verified successfully ({len(cookies)} cookies)!")
                    await self.close_session(session_id)
                    return {
                        "status": "SUCCESS",
                        "message": "Naukri account successfully connected and verified via Mobile OTP!",
                        "portal": "naukri",
                        "cookie_count": len(cookies),
                        "user_id": session.user_id,
                    }

                err_msg = await _read_naukri_error(page)
                if err_msg and any(w in err_msg.lower() for w in ["otp", "invalid", "incorrect", "expired"]):
                    _log_auth(f"User {session.user_id}: Naukri OTP verification rejected: {err_msg}")
                    return {"status": "ERROR", "message": f"Verification failed: {err_msg}"}

            cookies = await context.cookies()
            auth_ok, auth_reason = check_portal_login_sync("Naukri", page.url, cookies)
            if auth_ok:
                self._save_session_marker(page, cookies, portal="Naukri", target_dir=target_dir)
                _log_auth(f"User {session.user_id}: ✅ OTP Verified successfully ({len(cookies)} cookies)!")
                await self.close_session(session_id)
                return {
                    "status": "SUCCESS",
                    "message": "Naukri account successfully connected!",
                    "portal": "naukri",
                    "cookie_count": len(cookies),
                    "user_id": session.user_id,
                }

            _log_auth(f"User {session.user_id}: OTP verification timed out (status={auth_reason})")
            return {
                "status": "ERROR",
                "message": f"OTP verification timed out or did not complete. (Status: {auth_reason})",
            }

        except Exception as e:
            logger.error(f"Error during OTP verification: {e}")
            if any(term in str(e).lower() for term in ["closed", "connection", "disconnected"]):
                await self.close_session(session_id)
            return {"status": "ERROR", "message": f"Verification error: {str(e)}"}

    async def start_indeed_login(
        self,
        identifier: str,
        password: Optional[str] = None,
        use_code_mode: bool = False,
        custom_session_id: Optional[str] = None,
        user_id: int = 1,
    ) -> Dict[str, Any]:
        """
        Initiates headless Indeed login natively using Playwright async stealth scoped strictly to user_id.
        Supports both email/password (with potential 2FA code) and direct email/SMS login code.
        """
        await self.cleanup_expired_sessions()
        # Proactively terminate any prior pending/stale auth sessions for this user so locks are immediately released
        await self.close_user_sessions(user_id)
        session_id = custom_session_id or str(uuid.uuid4())
        target_session_dir = get_user_indeed_session_dir(user_id)
        sanitize_session_preferences(target_session_dir)

        user_lock, lock_err = await _acquire_auth_lock(user_id)
        if lock_err:
            return lock_err
        lock_held = True

        p = None
        context = None
        try:
            p, context, page = await _launch_and_navigate_with_south_fallback(
                target_session_dir=target_session_dir,
                user_id=user_id,
                urls=["https://secure.indeed.com/auth", "https://in.indeed.com/account/login"],
                portal_label="Indeed",
                nav_timeout_ms=35000,
                check_access_denied=False,
            )
            await asyncio.sleep(2)

            cookies = await context.cookies()
            is_logged_in, _ = check_portal_login_sync("Indeed", page.url, cookies) if "/auth" not in page.url else (False, "")
            if is_logged_in:
                self._save_session_marker(page, cookies, portal="Indeed", target_dir=target_session_dir)
                await context.close()
                await p.stop()
                return {
                    "status": "SUCCESS",
                    "message": "Already authenticated into Indeed candidate session.",
                    "portal": "indeed",
                    "user_id": user_id,
                }

            email_selectors = [
                "input[name='__email']",
                "input[type='email']",
                "input#ifl-InputFormField-3",
                "input[name='identifier']",
                "input[id*='email']",
                "input[type='text']",
            ]
            identifier_input = None
            for sel in email_selectors:
                el = await page.query_selector(sel)
                if el and await el.is_visible():
                    identifier_input = el
                    break

            if not identifier_input:
                sign_in_btn = await page.query_selector("a:has-text('Sign in'), button:has-text('Sign in')")
                if sign_in_btn:
                    await sign_in_btn.click()
                    await asyncio.sleep(2)
                    for sel in email_selectors:
                        el = await page.query_selector(sel)
                        if el and await el.is_visible():
                            identifier_input = el
                            break

            if not identifier_input:
                await context.close()
                await p.stop()
                return {"status": "ERROR", "message": "Could not locate Indeed login input field."}

            await identifier_input.click()
            await asyncio.sleep(0.2)
            await identifier_input.fill("")
            for c in identifier:
                await identifier_input.type(c, delay=random.uniform(25, 75))
            await asyncio.sleep(0.4)

            continue_selectors = [
                "button[type='submit']",
                "button:has-text('Continue')",
                "button:has-text('Next')",
                "button#login-submit-button",
            ]
            for csel in continue_selectors:
                cbtn = await page.query_selector(csel)
                if cbtn and await cbtn.is_visible():
                    await cbtn.click()
                    logger.info(f"Clicked Indeed Continue button ({csel})")
                    break

            await asyncio.sleep(2.5)

            password_input = await page.query_selector("input[type='password'], input[name='__password']")
            if password_input and password and not use_code_mode:
                logger.info("Entering Indeed password...")
                await password_input.click()
                await asyncio.sleep(0.2)
                await password_input.fill("")
                for c in password:
                    await password_input.type(c, delay=random.uniform(25, 75))
                await asyncio.sleep(0.4)

                submit_btn = await page.query_selector("button[type='submit'], button:has-text('Sign in'), button:has-text('Log in')")
                if submit_btn:
                    await submit_btn.click()
                await asyncio.sleep(2.5)

            elif use_code_mode or not password:
                code_opt = await page.query_selector(
                    "button:has-text('login code'), a:has-text('login code'), "
                    "button:has-text('Send a code'), a:has-text('Send a code'), "
                    "button:has-text('Email a code'), a:has-text('Email a code')"
                )
                if code_opt:
                    await code_opt.click()
                    await asyncio.sleep(2)

            for _ in range(6):
                curr_url = page.url.lower()
                cookies = await context.cookies()
                auth_ok, _ = check_portal_login_sync("Indeed", curr_url, cookies)
                if auth_ok:
                    self._save_session_marker(page, cookies, portal="Indeed")
                    await context.close()
                    await p.stop()
                    return {
                        "status": "SUCCESS",
                        "message": "Successfully logged into Indeed candidate profile!",
                        "portal": "indeed",
                    }
                await asyncio.sleep(1)

            err_el = await page.query_selector(".error-message, [class*='error'], [data-testid*='error']")
            if err_el and await err_el.is_visible():
                err_text = (await err_el.inner_text()).strip()
                if err_text and ("password" in err_text.lower() or "invalid" in err_text.lower() or "not recognized" in err_text.lower()):
                    await context.close()
                    await p.stop()
                    return {"status": "ERROR", "message": f"Indeed Login Failed: {err_text}"}

            logger.info(f"Indeed verification code prompt active for User {user_id}. Keeping session alive for user code.")
            self._active_sessions[session_id] = PendingAuthSession(
                session_id=session_id,
                portal="indeed",
                identifier=identifier,
                playwright=p,
                context=context,
                page=page,
                created_at=time.time(),
                user_id=user_id,
                session_dir=target_session_dir,
                lock_held=True,
            )
            return {
                "status": "OTP_REQUIRED",
                "session_id": session_id,
                "portal": "indeed",
                "message": f"Indeed verification code requested. Please enter the 6-digit code sent to {identifier}.",
                "user_id": user_id,
            }

        except Exception as e:
            logger.error(f"Error starting headless Indeed login: {e}")
            if context:
                try:
                    await context.close()
                except Exception:
                    pass
            if p:
                try:
                    await p.stop()
                except Exception:
                    pass
            return {"status": "ERROR", "message": f"Indeed headless login error: {str(e)}"}
        finally:
            if lock_held and session_id not in self._active_sessions:
                try:
                    user_lock.release()
                except Exception:
                    pass

    async def verify_indeed_otp(
        self,
        session_id: str,
        otp: str,
        expected_user_id: Optional[int] = None,
    ) -> Dict[str, Any]:
        """Submits verification code to active headless Indeed browser session verifying user ownership."""
        clean_code = otp.strip().replace(" ", "").replace("-", "")
        if not clean_code or len(clean_code) < 4:
            return {"status": "ERROR", "message": "Invalid code format. Please enter a valid verification code."}

        session = self._active_sessions.get(session_id)
        if not session:
            return {
                "status": "ERROR",
                "message": "Login session expired or not found. Please click Connect to request a fresh code.",
            }

        # Multi-Tenant Session Ownership Guard
        if expected_user_id is not None and session.user_id != expected_user_id:
            logger.warning(
                f"🚨 Anti-Hijack: User {expected_user_id} attempted to verify Indeed session {session_id} "
                f"belonging to User {session.user_id}!"
            )
            return {"status": "ERROR", "message": "Access denied: session belongs to another user."}

        target_dir = session.session_dir or get_user_indeed_session_dir(session.user_id)
        page = session.page
        context = session.context
        try:
            logger.info(f"Entering Indeed verification code for User {session.user_id} (session: {session_id})...")
            code_selectors = [
                "input[data-testid='verification-code-input']",
                "input[name='verificationCode']",
                "input#code",
                "input[placeholder*='code']",
                "input[placeholder*='OTP']",
                "input[type='tel']",
                "input[type='number']",
                "input[maxlength='6']",
                "input[type='text']",
            ]
            code_input = None
            for sel in code_selectors:
                el = await page.query_selector(sel)
                if el and await el.is_visible():
                    code_input = el
                    break

            digit_inputs = await page.query_selector_all("input[data-testid*='otp-input'], [class*='code-box'] input, [class*='digit'] input")
            if len(digit_inputs) == 6 and len(clean_code) == 6:
                for idx, digit in enumerate(clean_code):
                    await digit_inputs[idx].click()
                    await digit_inputs[idx].fill(digit)
                    await asyncio.sleep(0.08)
            elif code_input:
                await code_input.click()
                await code_input.fill("")
                for c in clean_code:
                    await code_input.type(c, delay=random.uniform(30, 80))
            else:
                await page.keyboard.type(clean_code, delay=50)

            await asyncio.sleep(0.5)

            verify_btn_selectors = [
                "button[type='submit']",
                "button:has-text('Verify')",
                "button:has-text('Sign in')",
                "button:has-text('Continue')",
                "button:has-text('Submit')",
            ]
            for btn_sel in verify_btn_selectors:
                btn = await page.query_selector(btn_sel)
                if btn and await btn.is_visible():
                    await btn.click()
                    logger.info(f"Clicked Indeed code submit button ({btn_sel})")
                    break

            for _ in range(12):
                await asyncio.sleep(1)
                cookies = await context.cookies()
                auth_ok, auth_reason = check_portal_login_sync("Indeed", page.url, cookies)
                if auth_ok:
                    self._save_session_marker(page, cookies, portal="Indeed", target_dir=target_dir)
                    logger.info(f"✅ Indeed code verified successfully for User {session.user_id} ({session.identifier})!")
                    await self.close_session(session_id)
                    return {
                        "status": "SUCCESS",
                        "message": "Indeed account successfully connected and verified via Mobile Code!",
                        "portal": "indeed",
                        "cookie_count": len(cookies),
                        "user_id": session.user_id,
                    }

                err_el, _ = await _query_first_visible(
                    page,
                    [".error-message", "[class*='error']", "text='Invalid code'", "text='Incorrect code'", "text='Code expired'"],
                )
                if err_el:
                    err_msg = (await err_el.inner_text()).strip()
                    if err_msg and any(w in err_msg.lower() for w in ["code", "invalid", "incorrect", "expired"]):
                        return {"status": "ERROR", "message": f"Verification failed: {err_msg}"}

            cookies = await context.cookies()
            auth_ok, auth_reason = check_portal_login_sync("Indeed", page.url, cookies)
            if auth_ok:
                self._save_session_marker(page, cookies, portal="Indeed", target_dir=target_dir)
                await self.close_session(session_id)
                return {
                    "status": "SUCCESS",
                    "message": "Indeed account successfully connected!",
                    "portal": "indeed",
                    "cookie_count": len(cookies),
                    "user_id": session.user_id,
                }

            return {
                "status": "ERROR",
                "message": f"Indeed verification timed out. (Status: {auth_reason})",
            }

        except Exception as e:
            logger.error(f"Error during Indeed code verification: {e}")
            if any(term in str(e).lower() for term in ["closed", "connection", "disconnected"]):
                await self.close_session(session_id)
            return {"status": "ERROR", "message": f"Verification error: {str(e)}"}

    def _save_session_marker(
        self,
        page: Page,
        cookies: list[dict],
        portal: str = "Naukri",
        target_dir: Optional[Path] = None,
    ) -> None:
        """Saves session_verified.json into respective session_dir."""
        if not target_dir:
            target_dir = self.indeed_session_dir if portal.lower() == "indeed" else self.session_dir
        target_dir = Path(target_dir)
        target_dir.mkdir(parents=True, exist_ok=True)
        marker_file = target_dir / "session_verified.json"
        try:
            marker_file.write_text(json.dumps({
                "portal": portal,
                "connected": True,
                "verified_at": datetime.now(timezone.utc).isoformat(),
                "cookie_count": len(cookies),
                "verified_url": page.url,
                "connection_method": "mobile_headless_otp",
            }, indent=2), encoding="utf-8")
        except Exception as e:
            logger.debug(f"Notice saving session marker: {e}")


# Singleton engine instance
headless_auth_manager = HeadlessAuthManager()
