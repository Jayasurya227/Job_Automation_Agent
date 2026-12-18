"""
Browser Automation & Session Management Module.
Implements persistent Chromium contexts with anti-bot stealth parameters and human-like interaction pacing.
Part of Phase 3: Browser Automation & Job Discovery.
"""

import asyncio
import random
import logging
from pathlib import Path
from typing import Optional, AsyncGenerator, Any, Dict, List, cast
from contextlib import asynccontextmanager
from playwright.async_api import async_playwright, BrowserContext, Page

logger = logging.getLogger("agent.browser")

try:
    from app.agent.stealth import (
        build_stealth_js,
        get_stealth_chromium_args,
        get_random_fingerprint,
        get_user_fingerprint,
        get_user_viewport,
        generate_bezier_trajectory,
        check_bot_challenge,
    )
except ImportError:
    from .stealth import (
        build_stealth_js,
        get_stealth_chromium_args,
        get_random_fingerprint,
        get_user_fingerprint,
        get_user_viewport,
        generate_bezier_trajectory,
        check_bot_challenge,
    )

# Path to persistent browser user data directory (gitignored)
DEFAULT_SESSION_DIR = Path(__file__).resolve().parent.parent.parent / "data" / "browser_session"

# Standard realistic Windows Chrome User-Agent
DEFAULT_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36"
)

# Active dynamic anti-detection script
STEALTH_INIT_SCRIPT = build_stealth_js()


def sanitize_session_preferences(session_dir: Path) -> None:
    """
    Ensures Chrome does not restore off-screen or negative window positions
    saved by previous headless scraping runs.
    """
    pref_file = session_dir / "Default" / "Preferences"
    if not pref_file.exists():
        return
    try:
        import json
        data = json.loads(pref_file.read_text(encoding="utf-8"))
        browser_sec = data.get("browser", {})
        wp = browser_sec.get("window_placement")
        if wp and isinstance(wp, dict):
            left = wp.get("left", 0)
            top = wp.get("top", 0)
            bottom = wp.get("bottom", 700)
            work_area_bottom = wp.get("work_area_bottom", 700)
            if left < 0 or top < 0 or (work_area_bottom > 0 and bottom > work_area_bottom):
                logger.info(f"Resetting window_placement (left={left}, top={top}, bottom={bottom}) to fit visible display.")
                wp["left"] = 40
                wp["top"] = 40
                wp["right"] = 1180
                wp["bottom"] = min(640, work_area_bottom - 20) if work_area_bottom > 100 else 640
                wp["maximized"] = False
                pref_file.write_text(json.dumps(data), encoding="utf-8")
    except Exception as e:
        logger.debug(f"Notice during Preferences sanitization: {e}")


class BrowserSessionManager:
    """
    Manages persistent Chromium browser contexts with stealth configurations
    and human-like pacing for job discovery and portal interaction.
    """

    def __init__(
        self,
        session_dir: Optional[Path] = None,
        headless: bool = True,
        viewport_width: Optional[int] = None,
        viewport_height: Optional[int] = None,
        user_agent: Optional[str] = None,
        user_id: Optional[int] = None,
    ):
        self.session_dir = Path(session_dir or DEFAULT_SESSION_DIR)
        self.headless = headless
        self.user_id = user_id
        self.fingerprint = get_user_fingerprint(user_id) if user_id is not None else get_random_fingerprint()
        default_vp = get_user_viewport(user_id) if user_id is not None else {"width": 1280, "height": 800}
        self.viewport = {
            "width": viewport_width if viewport_width is not None else default_vp["width"],
            "height": viewport_height if viewport_height is not None else default_vp["height"],
        }
        self.user_agent = user_agent or self.fingerprint["user_agent"]
        self._ensure_session_dir()

    def _ensure_session_dir(self) -> None:
        """Creates the session directory if it does not already exist."""
        self.session_dir.mkdir(parents=True, exist_ok=True)

    def get_launch_args(self, headless: bool = True) -> list[str]:
        """Returns hardened Chromium launch flags to bypass bot detection."""
        args = get_stealth_chromium_args()
        if not headless:
            args = [a for a in args if a not in ["--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding"]]
            args.extend([
                "--start-maximized",
                "--window-position=50,50",
                "--window-size=1280,900",
                "--disable-features=IsolateOrigins,site-per-process,AudioServiceSandbox",
            ])
        return args

    @asynccontextmanager
    async def get_context(
        self,
        headless: Optional[bool] = None,
        proxy_cfg: Optional[Dict[str, str]] = None,
    ) -> AsyncGenerator[BrowserContext, None]:
        """
        Async context manager providing a persistent Playwright browser context.
        Saves all cookies, local storage, and session tokens across runs.
        """
        is_headless = self.headless if headless is None else headless

        async with async_playwright() as playwright:
            context = None
            if proxy_cfg is None:
                from app.config import get_playwright_proxy_config
                proxy_cfg = get_playwright_proxy_config(user_id=self.user_id)

            # Prioritize genuine Google Chrome / Edge to bypass Akamai EdgeSuite bot detection
            for ch in ["chrome", "msedge", None]:
                try:
                    launch_kwargs = {
                        "user_data_dir": str(self.session_dir),
                        "headless": is_headless,
                        "viewport": None if not is_headless else cast(Any, self.viewport),
                        "user_agent": self.user_agent,
                        "args": self.get_launch_args(headless=is_headless),
                        "locale": "en-US",
                        "timezone_id": "Asia/Kolkata",
                        "ignore_https_errors": True,
                    }
                    if proxy_cfg:
                        launch_kwargs["proxy"] = proxy_cfg
                    if ch:
                        launch_kwargs["channel"] = ch
                    context = await playwright.chromium.launch_persistent_context(**launch_kwargs)
                    break
                except Exception as e:
                    logger.debug(f"Could not launch channel={ch}: {e}")
                    context = None

            if context is None:
                fallback_kwargs = {
                    "user_data_dir": str(self.session_dir),
                    "headless": is_headless,
                    "viewport": None if not is_headless else cast(Any, self.viewport),
                    "user_agent": self.user_agent,
                    "args": self.get_launch_args(headless=is_headless),
                    "locale": "en-US",
                    "timezone_id": "Asia/Kolkata",
                    "ignore_https_errors": True,
                }
                if proxy_cfg:
                    fallback_kwargs["proxy"] = proxy_cfg
                context = await playwright.chromium.launch_persistent_context(**fallback_kwargs)

            # Inject anti-detection stealth script matched to the session's user_agent & GPU profile
            await context.add_init_script(build_stealth_js(self.fingerprint))
            # Skip Playwright context.route("**/*", ...) so Akamai/SPA sync & portal pages load cleanly.

            # Auto-inject authenticated portal cookies (Naukri/Indeed) from persistent JSON if present
            await self._inject_saved_cookies(context)

            try:
                yield context
            finally:
                try:
                    await context.close()
                except Exception as e:
                    logger.debug(f"Context closed with notice: {e}")

    def _get_cookie_candidates(self) -> list[Path]:
        """Returns strict tenant-scoped cookie JSON candidates (never leaks User 1/global cookies to secondary users)."""
        data_dir = Path(__file__).resolve().parent.parent.parent / "data"
        session_path = Path(self.session_dir)
        candidates = [
            session_path / "naukri_cookies.json",
            session_path.parent / "naukri_cookies.json",
        ]
        is_master_user = (self.user_id == 1) or (self.user_id is None and "users" not in session_path.parts)
        if is_master_user:
            candidates.extend([
                data_dir / "naukri_cookies.json",
                data_dir / "users" / "1" / "naukri_cookies.json",
            ])
        return candidates

    async def _inject_saved_cookies(self, context: BrowserContext) -> None:
        """
        Auto-injects saved session cookies from tenant-scoped naukri_cookies.json if present.
        Strictly isolates secondary users from User 1 / legacy global cookies.
        """
        cookie_candidates = self._get_cookie_candidates()

        found_cookie_files = [p for p in cookie_candidates if p.exists()]
        if not found_cookie_files:
            return

        import json
        for cookie_file in set(found_cookie_files):
            try:
                raw_cookies = json.loads(cookie_file.read_text(encoding="utf-8"))
                if not isinstance(raw_cookies, list):
                    continue

                clean_cookies = []
                for c in raw_cookies:
                    if not isinstance(c, dict) or "name" not in c or "value" not in c:
                        continue
                    d = {
                        "name": str(c["name"]),
                        "value": str(c["value"]),
                        "domain": str(c.get("domain", ".naukri.com")),
                        "path": str(c.get("path", "/")),
                    }
                    if "expires" in c and c["expires"]:
                        try:
                            d["expires"] = float(c["expires"])
                        except (ValueError, TypeError):
                            pass
                    if "httpOnly" in c:
                        d["httpOnly"] = bool(c["httpOnly"])
                    if "secure" in c:
                        d["secure"] = bool(c["secure"])
                    if "sameSite" in c and c["sameSite"] in ["Lax", "Strict", "None"]:
                        d["sameSite"] = c["sameSite"]
                    clean_cookies.append(d)

                if clean_cookies:
                    await context.add_cookies(clean_cookies)
                    logger.info(f"Successfully auto-injected {len(clean_cookies)} cookies from {cookie_file.name} into browser session.")
            except Exception as e:
                logger.debug(f"Could not auto-inject cookies from {cookie_file}: {e}")

    @asynccontextmanager
    async def get_page(self, headless: Optional[bool] = None) -> AsyncGenerator[Page, None]:
        """
        Convenience context manager yielding an active, stealth-injected Page.
        """
        async with self.get_context(headless=headless) as context:
            pages = context.pages
            page = pages[0] if pages else await context.new_page()
            yield page

    @staticmethod
    async def random_delay(min_sec: float = 2.5, max_sec: float = 6.5) -> float:
        """
        Sleeps for a randomized duration to mimic human pauses and avoid bot triggers.
        Returns the actual duration slept.
        """
        duration = round(random.uniform(min_sec, max_sec), 2)
        await asyncio.sleep(duration)
        return duration

    @staticmethod
    async def human_scroll(page: Page, scrolls: int = 3, min_delay: float = 1.0, max_delay: float = 2.5) -> None:
        """
        Smoothly scrolls down the page in randomized increments to simulate human browsing.
        """
        for _ in range(scrolls):
            delta_y = random.randint(300, 700)
            await page.mouse.wheel(0, delta_y)
            await asyncio.sleep(random.uniform(min_delay, max_delay))

    @staticmethod
    async def human_type(page: Page, selector: str, text: str, min_delay_ms: int = 35, max_delay_ms: int = 110) -> None:
        """
        Types text character-by-character into an input field with natural typing cadence
        and slight micro-pauses at punctuation/spaces.
        """
        await page.click(selector)
        await asyncio.sleep(random.uniform(0.1, 0.25))
        for char in text:
            await page.keyboard.type(char)
            if char in " ,.-_@/":
                await asyncio.sleep(random.uniform(0.12, 0.26))
            else:
                await asyncio.sleep(random.uniform(min_delay_ms, max_delay_ms) / 1000.0)

    @staticmethod
    async def human_click(page: Page, selector: str) -> None:
        """
        Moves mouse along a curved Bézier path to target element before clicking.
        Prevents detection by behavioral biometrics analysis.
        """
        element = await page.query_selector(selector)
        if not element:
            return
        box = await element.bounding_box()
        if not box:
            await element.click()
            return

        target_x = box["x"] + box["width"] * random.uniform(0.3, 0.7)
        target_y = box["y"] + box["height"] * random.uniform(0.3, 0.7)
        start_x = target_x + random.uniform(-200, 200)
        start_y = target_y + random.uniform(-150, 150)

        trajectory = generate_bezier_trajectory((start_x, start_y), (target_x, target_y), steps=12)
        for x, y in trajectory:
            await page.mouse.move(x, y)
            await asyncio.sleep(random.uniform(0.008, 0.020))

        await asyncio.sleep(random.uniform(0.1, 0.25))
        await page.mouse.click(target_x, target_y)

    @staticmethod
    def check_challenge(page: Any) -> Optional[str]:
        """Inspects page for Cloudflare Turnstile, LinkedIn security checkpoint, or CAPTCHA."""
        return check_bot_challenge(page)

    @staticmethod
    async def safe_goto(page: Page, url: str, wait_until: Any = "domcontentloaded", timeout: int = 30000) -> bool:
        """
        Navigates to a URL safely with error handling and timeout protection.
        Returns True on success, False on network/timeout failure.
        """
        try:
            await page.goto(url, wait_until=wait_until, timeout=timeout)
            return True
        except Exception as e:
            logger.warning(f"Failed to navigate to {url}: {e}")
            return False


# Global default instance
browser_manager = BrowserSessionManager()
