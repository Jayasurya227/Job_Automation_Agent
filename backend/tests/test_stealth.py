"""
Test Suite: test_stealth.py
Validates Sub-Phase 5.2 Anti-Detection, Fingerprint Spoofing, Bézier Motion & Bot Defense Evasion.
"""
import pytest
from pathlib import Path
from playwright.sync_api import sync_playwright

from app.agent.stealth import (
    build_stealth_js,
    get_stealth_chromium_args,
    get_random_fingerprint,
    get_user_fingerprint,
    get_user_viewport,
    STEALTH_VIEWPORTS,
    generate_bezier_trajectory,
    calculate_bezier_point,
    check_bot_challenge,
    HumanInteractionEngine,
    STEALTH_USER_AGENTS,
    should_block_bandwidth_request,
    apply_bandwidth_saver_sync,
    apply_bandwidth_saver_async,
)
from app.agent.applier import EasyApplyFiller, FormFillResult


def test_stealth_js_and_chromium_args_generation():
    """Verify stealth script and Chromium args contain required anti-bot signatures."""
    fp = get_random_fingerprint()
    assert "user_agent" in fp
    assert "vendor" in fp
    assert "renderer" in fp

    js = build_stealth_js(fp)
    assert "navigator.webdriver" in js
    assert "hardwareConcurrency" in js
    assert "deviceMemory" in js
    assert "fakePlugins" in js
    assert "window.chrome.runtime" in js
    assert "0x9245" in js  # UNMASKED_VENDOR_WEBGL
    assert "0x9246" in js  # UNMASKED_RENDERER_WEBGL
    assert fp["vendor"] in js
    assert fp["renderer"] in js
    assert "originalToDataURL" in js

    args = get_stealth_chromium_args()
    assert "--disable-blink-features=AutomationControlled" in args
    assert "--no-sandbox" in args
    assert "--disable-infobars" in args
    assert any("IsolateOrigins" in a for a in args)


def test_bezier_trajectory_math():
    """Verify cubic Bézier curve calculation and acceleration trajectory."""
    start = (100.0, 100.0)
    end = (500.0, 400.0)
    steps = 15

    points = generate_bezier_trajectory(start, end, steps=steps)
    assert len(points) == steps + 1
    assert points[0] == start
    assert points[-1] == end

    # Test midpoint calculation
    mid = calculate_bezier_point(
        (0.0, 0.0), (10.0, 20.0), (30.0, 40.0), (50.0, 50.0), 0.5
    )
    assert isinstance(mid, tuple)
    assert len(mid) == 2
    assert mid[0] > 0 and mid[1] > 0


def test_bot_challenge_detection():
    """Verify detection logic accurately catches bot verification pages and ignores normal pages."""
    class MockElement:
        def __init__(self, visible=True):
            self._visible = visible
        def is_visible(self):
            return self._visible

    class MockPageChallenge:
        def title(self):
            return "Attention Required! | Cloudflare"
        def query_selector(self, sel):
            return None

    class MockPageNormal:
        def title(self):
            return "Senior AI Engineer Application - NextGen AI"
        def query_selector(self, sel):
            return None

    class MockPageDOMChallenge:
        def title(self):
            return "Job Application Form"
        def query_selector(self, sel):
            if "cf-turnstile" in sel or "captcha" in sel:
                return MockElement(visible=True)
            return None

    # Title match
    res1 = check_bot_challenge(MockPageChallenge())
    assert res1 is not None
    assert "Challenge Title" in res1

    # Normal page
    res2 = check_bot_challenge(MockPageNormal())
    assert res2 is None

    # DOM element challenge
    res3 = check_bot_challenge(MockPageDOMChallenge())
    assert res3 is not None
    assert "Bot Challenge Element" in res3


def test_browser_stealth_dom_injection():
    """Verify in real Chromium that stealth script successfully spoofes browser properties."""
    fp = STEALTH_USER_AGENTS[0]
    args = get_stealth_chromium_args()

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, args=args)
        context = browser.new_context(
            viewport={"width": 1280, "height": 800},
            user_agent=fp["user_agent"],
        )
        context.add_init_script(build_stealth_js(fp))
        page = context.new_page()

        # Load blank or data page to execute init script
        page.goto("data:text/html,<html><body><h1>Stealth Test</h1></body></html>")

        # 1. navigator.webdriver must be undefined
        webdriver_flag = page.evaluate("() => navigator.webdriver")
        assert webdriver_flag is None or webdriver_flag is False

        # 2. Hardware specs spoofed
        concurrency = page.evaluate("() => navigator.hardwareConcurrency")
        assert concurrency == 8

        mem = page.evaluate("() => navigator.deviceMemory")
        assert mem == 8

        # 3. Plugins array populated
        plugins_count = page.evaluate("() => navigator.plugins.length")
        assert plugins_count >= 3

        # 4. Chrome runtime mocked
        has_runtime = page.evaluate("() => Boolean(window.chrome && window.chrome.runtime)")
        assert has_runtime is True

        # 5. WebGL vendor spoofed
        webgl_info = page.evaluate("""() => {
            const canvas = document.createElement('canvas');
            const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
            if (!gl) return { vendor: null, renderer: null };
            const ext = gl.getExtension('WEBGL_debug_renderer_info');
            return {
                vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : null,
                renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null
            };
        }""")

        assert webgl_info["vendor"] == fp["vendor"]
        assert webgl_info["renderer"] == fp["renderer"]
        assert "SwiftShader" not in (webgl_info["renderer"] or "")

        browser.close()


def test_human_interaction_and_staging():
    """Verify EasyApplyFiller operates with stealth scripts and human interactions."""
    mock_file = Path("data/mock_easy_apply.html").resolve()
    filler = EasyApplyFiller(headless=True)

    result = filler.fill_and_stage_application(
        target_url_or_path=str(mock_file),
        job_title="Lead AI Engineer",
        company_name="DeepInnovate Labs",
        thread_id="test_stealth_staging",
        auto_submit=False
    )

    assert isinstance(result, FormFillResult)
    assert result.status == "READY_FOR_REVIEW"
    assert result.steps_traversed >= 1
    assert result.snapshot_path is not None
    assert Path(result.snapshot_path).exists()
    assert len(result.filled_fields) > 0


def test_should_block_bandwidth_request_rules():
    """Verify bandwidth saver drops heavy assets & trackers while preserving HTML/CSS/JS/API."""
    # Blocked resource types
    assert should_block_bandwidth_request("image", "https://static.naukimg.com/logo.png") is True
    assert should_block_bandwidth_request("media", "https://cdn.example.com/promo.mp4") is True
    assert should_block_bandwidth_request("font", "https://cdn.example.com/inter.woff2") is True

    # Blocked third-party trackers even if typed as script/xhr
    assert should_block_bandwidth_request("script", "https://www.google-analytics.com/analytics.js") is True
    assert should_block_bandwidth_request("script", "https://www.googletagmanager.com/gtm.js") is True
    assert should_block_bandwidth_request("xhr", "https://stats.g.doubleclick.net/r/collect") is True
    assert should_block_bandwidth_request("script", "https://connect.facebook.net/en_US/fbevents.js") is True

    # Allowed essential assets & Naukri endpoints
    assert should_block_bandwidth_request("document", "https://www.naukri.com/jobs") is False
    assert should_block_bandwidth_request("stylesheet", "https://static.naukimg.com/app.css") is False
    assert should_block_bandwidth_request("script", "https://static.naukimg.com/app.js") is False
    assert should_block_bandwidth_request("xhr", "https://www.naukri.com/jobapi/v3/search") is False
    assert should_block_bandwidth_request("fetch", "https://www.naukri.com/cloudgateway-mynaukri/apply") is False

    # Never break inline data/blob/about URLs
    assert should_block_bandwidth_request("image", "data:image/png;base64,iVBORw0KGgo=") is False
    assert should_block_bandwidth_request("document", "about:blank") is False


def test_bandwidth_saver_sync_blocks_images_and_allows_css_js():
    """Verify in real Chromium that apply_bandwidth_saver_sync aborts image/font/tracker hits."""
    import threading
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

    requested_paths = []

    class TestHandler(BaseHTTPRequestHandler):
        def log_message(self, format, *args):
            pass

        def do_GET(self):
            requested_paths.append(self.path)
            if self.path == "/":
                body = (
                    b"<html><head>"
                    b"<link rel='stylesheet' href='/style.css'>"
                    b"</head><body>"
                    b"<h1>Jobs</h1>"
                    b"<img src='/company-logo.png' />"
                    b"<script src='/app.js'></script>"
                    b"<script src='https://www.google-analytics.com/analytics.js'></script>"
                    b"</body></html>"
                )
                self.send_response(200)
                self.send_header("Content-Type", "text/html")
                self.end_headers()
                self.wfile.write(body)
            elif self.path == "/style.css":
                self.send_response(200)
                self.send_header("Content-Type", "text/css")
                self.end_headers()
                self.wfile.write(b"h1 { color: green; }")
            elif self.path == "/app.js":
                self.send_response(200)
                self.send_header("Content-Type", "application/javascript")
                self.end_headers()
                self.wfile.write(b"window.__appLoaded = true;")
            else:
                self.send_response(200)
                self.end_headers()
                self.wfile.write(b"binary")

    server = ThreadingHTTPServer(("127.0.0.1", 0), TestHandler)
    port = server.server_address[1]
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context()
            apply_bandwidth_saver_sync(context)
            page = context.new_page()

            aborted_urls = []
            page.on("requestfailed", lambda req: aborted_urls.append(req.url))

            page.goto(f"http://127.0.0.1:{port}/", wait_until="networkidle")
            assert page.evaluate("() => window.__appLoaded") is True
            assert "/" in requested_paths
            assert "/style.css" in requested_paths
            assert "/app.js" in requested_paths
            assert "/company-logo.png" not in requested_paths
            assert any("company-logo.png" in u for u in aborted_urls)
            assert any("google-analytics.com" in u for u in aborted_urls)

            context.close()
            browser.close()
    finally:
        server.shutdown()
        server.server_close()


def test_bandwidth_saver_async_blocks_images():
    """Verify apply_bandwidth_saver_async aborts image requests in async Playwright."""
    import asyncio
    from playwright.async_api import async_playwright

    async def _run():
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            context = await browser.new_context()
            await apply_bandwidth_saver_async(context)
            page = await context.new_page()
            aborted = []
            page.on("requestfailed", lambda req: aborted.append(req.url))
            await page.set_content("<img src='https://static.naukimg.com/fake-banner.png' />")
            await page.wait_for_timeout(400)
            assert any("fake-banner.png" in u for u in aborted)
            await context.close()
            await browser.close()

    asyncio.run(_run())


def test_per_user_viewport_determinism_and_safety():
    """Verify each user_id gets a consistent, safe desktop viewport (>=1280px wide)."""
    assert len(STEALTH_VIEWPORTS) >= 5
    vp_u1_a = get_user_viewport(1)
    vp_u1_b = get_user_viewport(1)
    vp_u2 = get_user_viewport(2)
    vp_u3 = get_user_viewport(3)
    vp_none = get_user_viewport(None)

    assert vp_u1_a == vp_u1_b == vp_none
    assert vp_u1_a != vp_u2
    assert vp_u2 != vp_u3

    # Ensure returned dict is a fresh copy (mutations do not affect STEALTH_VIEWPORTS)
    vp_u1_a["width"] = 999
    assert get_user_viewport(1)["width"] != 999

    for uid in range(1, 12):
        vp = get_user_viewport(uid)
        assert vp["width"] >= 1280
        assert vp["height"] >= 720


def test_proxy_url_builder_and_jobspy_proxy_wiring():
    """Verify get_proxy_url builds encoded URLs and _run_jobspy_sync passes proxies when set."""
    from unittest.mock import patch, MagicMock
    import pandas as pd
    import app.config as cfg
    from app.agent.scraper import _run_jobspy_sync

    with patch.object(cfg, "RESIDENTIAL_PROXY_SERVER", "geo.iproyal.com:12321"), \
         patch.object(cfg, "RESIDENTIAL_PROXY_USERNAME", "user1"), \
         patch.object(cfg, "RESIDENTIAL_PROXY_PASSWORD", "p@ss#1"):
        url = cfg.get_proxy_url()
        assert url == "http://user1:p%40ss%231@geo.iproyal.com:12321"

        with patch("jobspy.scrape_jobs", return_value=pd.DataFrame()) as mock_scrape:
            _run_jobspy_sync("Python Developer", "Hyderabad", ["indeed"], 15, "India")
            mock_scrape.assert_called_once()
            assert mock_scrape.call_args.kwargs.get("proxies") == [url]

    with patch.object(cfg, "RESIDENTIAL_PROXY_SERVER", None):
        assert cfg.get_proxy_url() is None
        with patch("jobspy.scrape_jobs", return_value=pd.DataFrame()) as mock_scrape:
            _run_jobspy_sync("Python Developer", "Hyderabad", ["indeed"], 15, "India")
            mock_scrape.assert_called_once()
            assert "proxies" not in mock_scrape.call_args.kwargs


def test_booster_daily_history_persists_across_restart(tmp_path):
    """Verify booster daily caps survive in-memory clear (container/server restart)."""
    from unittest.mock import patch
    from app.agent import booster

    test_uid = 9991
    history_file = tmp_path / "boost_history.json"

    booster._daily_boost_records.pop(test_uid, None)
    booster._last_boost_timestamps.pop(test_uid, None)

    with patch.object(booster, "_get_boost_history_path", return_value=history_file):
        today = booster.get_today_ist_date()
        record = {
            "date": today,
            "auto_count": 1,
            "manual_count": 1,
            "last_boost_time": "2026-12-04T00:10:00",
        }
        booster._last_boost_timestamps[test_uid] = 1700000000.0
        booster._save_daily_boost_record(test_uid, record)

        # Simulate container restart by wiping in-memory caches
        booster._daily_boost_records.pop(test_uid, None)
        booster._last_boost_timestamps.pop(test_uid, None)

        restored = booster.get_user_boost_daily_status(test_uid)
        assert restored["date"] == today
        assert restored["auto_count"] == 1
        assert restored["manual_count"] == 1
        assert restored["auto_done"] is True
        assert restored["manual_done"] is True
        assert restored["can_manual_boost"] is False
        assert booster._last_boost_timestamps[test_uid] == 1700000000.0


def test_task_queue_max_workers_env_bounds():
    """Verify MAX_CONCURRENT_WORKERS parses safely and clamps within [1, 4]."""
    from unittest.mock import patch
    from app.agent.task_queue import get_configured_max_workers

    with patch.dict("os.environ", {}, clear=False):
        import os
        os.environ.pop("MAX_CONCURRENT_WORKERS", None)
        assert get_configured_max_workers() == 2

    with patch.dict("os.environ", {"MAX_CONCURRENT_WORKERS": "1"}):
        assert get_configured_max_workers() == 1

    with patch.dict("os.environ", {"MAX_CONCURRENT_WORKERS": "3"}):
        assert get_configured_max_workers() == 3

    with patch.dict("os.environ", {"MAX_CONCURRENT_WORKERS": "0"}):
        assert get_configured_max_workers() == 1

    with patch.dict("os.environ", {"MAX_CONCURRENT_WORKERS": "99"}):
        assert get_configured_max_workers() == 4

    with patch.dict("os.environ", {"MAX_CONCURRENT_WORKERS": "invalid"}):
        assert get_configured_max_workers() == 2


def test_per_user_fingerprint_determinism_and_dom_injection():
    """Verify each user_id gets a consistent device mask with valid Chrome hardware limits."""
    assert len(STEALTH_USER_AGENTS) >= 5
    fp1_a = get_user_fingerprint(1)
    fp1_b = get_user_fingerprint(1)
    fp2 = get_user_fingerprint(2)
    fp4 = get_user_fingerprint(4)

    assert fp1_a == fp1_b
    assert fp1_a["renderer"] != fp2["renderer"]
    assert fp2["renderer"] != fp4["renderer"]

    # Ensure returned dict is a fresh copy
    fp1_a["cores"] = 99
    assert get_user_fingerprint(1)["cores"] != 99

    # Authentic Chrome deviceMemory cap is in {4, 8}
    for uid in range(1, 12):
        fp = get_user_fingerprint(uid)
        assert fp["memory"] in (4, 8)
        assert fp["cores"] in (4, 8, 12)

    # Verify DOM injection actually injects User 4's AMD profile & hardware specs
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, args=get_stealth_chromium_args())
        context = browser.new_context(
            viewport=get_user_viewport(4),
            user_agent=fp4["user_agent"],
        )
        context.add_init_script(build_stealth_js(fp4))
        page = context.new_page()
        page.goto("data:text/html,<html><body><h1>FP Test</h1></body></html>")

        assert page.evaluate("() => navigator.hardwareConcurrency") == fp4["cores"]
        assert page.evaluate("() => navigator.deviceMemory") == fp4["memory"]
        renderer = page.evaluate("""() => {
            const c = document.createElement('canvas');
            const gl = c.getContext('webgl') || c.getContext('experimental-webgl');
            const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
            return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null;
        }""")
        assert renderer == fp4["renderer"]
        context.close()
        browser.close()


def test_scheduler_stagger_schedule_and_cancellation():
    """Verify multi-user Auto-Pilot staggering spreads runs naturally and cancels cleanly."""
    import asyncio
    from datetime import datetime
    from types import SimpleNamespace
    from unittest.mock import patch, AsyncMock
    from app.agent.scheduler import compute_stagger_schedule, AutoPilotScheduler, IST_TIMEZONE

    assert compute_stagger_schedule([]) == []
    assert compute_stagger_schedule([7]) == [(7, 0.0)]

    # 10 users: shuffled, first at 0s, strictly staggered, bounded within 30m spread
    sched_10 = compute_stagger_schedule(list(range(1, 11)))
    assert len(sched_10) == 10
    assert {uid for uid, _ in sched_10} == set(range(1, 11))
    assert sched_10[0][1] == 0.0
    delays = [d for _, d in sched_10]
    assert delays == sorted(delays)
    assert delays[-1] > 0.0
    assert delays[-1] <= 1800.0

    # 50 users still stay bounded inside max_spread_seconds
    sched_50 = compute_stagger_schedule(list(range(1, 51)), max_spread_seconds=1800.0)
    assert len(sched_50) == 50
    assert sched_50[-1][1] <= 1800.01

    # Verify _delayed_enqueue skips when user turns Auto-Pilot off during delay
    async def _test_async_guards():
        sched = AutoPilotScheduler()
        mock_prof_off = SimpleNamespace(preferences=SimpleNamespace(autopilot_enabled=False))
        day_dt = datetime(2026, 12, 4, 11, 0, tzinfo=IST_TIMEZONE)

        with patch("app.agent.scheduler.get_now_ist", return_value=day_dt), \
             patch("app.agent.scheduler.load_user_profile", return_value=mock_prof_off), \
             patch.object(sched, "_enqueue_autopilot_run", new_callable=AsyncMock) as mock_enq:
            await sched._delayed_enqueue(user_id=2, delay_seconds=0.01, trigger_source="work_slot_1")
            mock_enq.assert_not_called()

        # Verify _delayed_enqueue enqueues when enabled and in office hours
        mock_prof_on = SimpleNamespace(preferences=SimpleNamespace(autopilot_enabled=True))
        with patch("app.agent.scheduler.get_now_ist", return_value=day_dt), \
             patch("app.agent.scheduler.load_user_profile", return_value=mock_prof_on), \
             patch.object(sched, "_has_active_autopilot_task", return_value=False), \
             patch.object(sched, "_enqueue_autopilot_run", new_callable=AsyncMock) as mock_enq:
            await sched._delayed_enqueue(user_id=2, delay_seconds=0.01, trigger_source="work_slot_1")
            mock_enq.assert_awaited_once_with(2, "work_slot_1")

    asyncio.run(_test_async_guards())


def test_proxy_geo_resolution_and_provider_sticky_formatting(tmp_path):
    """Verify 4-level Indian metro resolution, VPN/private IP guards, and per-user sticky proxy syntax."""
    from types import SimpleNamespace
    from unittest.mock import patch
    import app.config as cfg
    from app.core import proxy_geo

    # 1. Town/state -> metro mapping & Remote ignore
    assert proxy_geo.map_text_to_metro_city("Warangal, Telangana") == "hyderabad"
    assert proxy_geo.map_text_to_metro_city("Vijayawada, Andhra Pradesh") == "hyderabad"
    assert proxy_geo.map_text_to_metro_city("Coimbatore, Tamil Nadu") == "chennai"
    assert proxy_geo.map_text_to_metro_city("Mysore, Karnataka") == "bangalore"
    assert proxy_geo.map_text_to_metro_city("Remote") is None

    # 2. 4-level city priority + non-Indian VPN guard
    geo_file = tmp_path / "proxy_geo.json"
    with patch.object(proxy_geo, "_get_proxy_geo_path", return_value=geo_file):
        # Level 2: Home location wins over preferred_locations
        prof_home = SimpleNamespace(
            personal_info=SimpleNamespace(location="Nalgonda, Telangana"),
            preferences=SimpleNamespace(preferred_locations=["Bangalore", "Hyderabad", "Chennai"]),
        )
        with patch("app.core.user_storage.load_user_profile", return_value=prof_home):
            assert proxy_geo.resolve_user_proxy_city(5) == "hyderabad"

        # Level 3: Preferred locations fallback when home location is empty
        prof_pref = SimpleNamespace(
            personal_info=SimpleNamespace(location=""),
            preferences=SimpleNamespace(preferred_locations=["Bangalore", "Hyderabad"]),
        )
        with patch("app.core.user_storage.load_user_profile", return_value=prof_pref):
            assert proxy_geo.resolve_user_proxy_city(5) == "bangalore"

        # Level 4: Deterministic metro fallback when only Remote is provided
        prof_remote = SimpleNamespace(
            personal_info=SimpleNamespace(location=""),
            preferences=SimpleNamespace(preferred_locations=["Remote"]),
        )
        with patch("app.core.user_storage.load_user_profile", return_value=prof_remote):
            c1 = proxy_geo.resolve_user_proxy_city(1)
            c2 = proxy_geo.resolve_user_proxy_city(2)
            assert c1 in proxy_geo.SUPPORTED_METRO_CITIES
            assert c1 != c2

        # Client IP auto-detect: ignores loopback/private & US VPN; accepts Indian city
        assert proxy_geo.record_user_client_ip_geo(5, "127.0.0.1") is None
        assert proxy_geo.record_user_client_ip_geo(5, "192.168.1.10") is None

        # Level 1 populated from Indian IP (e.g. Vijayawada -> hyderabad)
        res_in = proxy_geo.record_user_client_ip_geo(
            5,
            "49.205.10.20",
            lookup_fn=lambda ip: {"status": "success", "countryCode": "IN", "regionName": "Andhra Pradesh", "city": "Vijayawada"},
        )
        assert res_in == "hyderabad"

        # US VPN must NOT overwrite existing Indian record
        res_vpn = proxy_geo.record_user_client_ip_geo(
            5,
            "8.8.8.8",
            lookup_fn=lambda ip: {"status": "success", "countryCode": "US", "regionName": "Virginia", "city": "Ashburn"},
        )
        assert res_vpn is None
        with patch("app.core.user_storage.load_user_profile", return_value=prof_pref):
            assert proxy_geo.resolve_user_proxy_city(5) == "hyderabad"

        # Moving physically to Bangalore updates Level 1 to bangalore
        res_blr = proxy_geo.record_user_client_ip_geo(
            5,
            "106.51.20.30",
            lookup_fn=lambda ip: {"status": "success", "countryCode": "IN", "regionName": "Karnataka", "city": "Bengaluru"},
        )
        assert res_blr == "bangalore"
        with patch("app.core.user_storage.load_user_profile", return_value=prof_home):
            assert proxy_geo.resolve_user_proxy_city(5) == "bangalore"

    # 3. Provider sticky formatting (IPRoyal vs DataImpulse vs Generic)
    u_ipr, p_ipr = cfg.format_provider_proxy_credentials(
        "userA", "passB", user_id=3, city="chennai", provider="iproyal", city_targeting=True, date_str="20261204"
    )
    assert u_ipr == "userA"
    assert p_ipr == "passB_country-in_city-chennai_session-u3_20261204_lifetime-12h"

    u_di, p_di = cfg.format_provider_proxy_credentials(
        "userA", "passB", user_id=3, city="chennai", provider="dataimpulse", city_targeting=False, date_str="20261204"
    )
    assert u_di == "userA__cr.in;sessid.u3_20261204"
    assert p_di == "passB"

    u_di_city, _ = cfg.format_provider_proxy_credentials(
        "userA", "passB", user_id=3, city="chennai", provider="dataimpulse", city_targeting=True, date_str="20261204"
    )
    assert u_di_city == "userA__cr.in;city.chennai;sessid.u3_20261204"

    with patch.object(cfg, "RESIDENTIAL_PROXY_SERVER", "geo.iproyal.com:12321"), \
         patch.object(cfg, "RESIDENTIAL_PROXY_USERNAME", "myuser"), \
         patch.object(cfg, "RESIDENTIAL_PROXY_PASSWORD", "mypw"), \
         patch.object(cfg, "RESIDENTIAL_PROXY_PROVIDER", "iproyal"), \
         patch.object(cfg, "RESIDENTIAL_PROXY_CITY_TARGETING", True), \
         patch("app.core.proxy_geo.resolve_user_proxy_city", return_value="hyderabad"):
        pw_cfg = cfg.get_playwright_proxy_config(user_id=7)
        assert pw_cfg["server"] == "http://geo.iproyal.com:12321"
        assert pw_cfg["username"] == "myuser"
        assert "_country-in_city-hyderabad_session-u7_" in pw_cfg["password"]


def test_naukri_url_uses_job_age_and_freshness_date_guard():
    """Verify build_naukri_search_url preserves jobAge/experience without ?k= and stale cards are filtered."""
    from app.agent.scraper import build_naukri_search_url, is_date_within_freshness

    url = build_naukri_search_url(
        search_term="AI Engineer",
        location="Bengaluru",
        page_number=1,
        combined_query="AI Engineer, ML Engineer",
        freshness_days=1,
        experience_level="0-1",
    )
    assert url == "https://www.naukri.com/ai-engineer-jobs-in-bengaluru?jobAge=1&experience=0&experience=1"
    assert "k=" not in url
    assert "freshness=" not in url

    assert is_date_within_freshness("1 Day Ago", 1) is True
    assert is_date_within_freshness("Just Now", 1) is True
    assert is_date_within_freshness("4 Hours Ago", 1) is True
    assert is_date_within_freshness("3 Days Ago", 1) is False
    assert is_date_within_freshness("3+ Weeks Ago", 1) is False
    assert is_date_within_freshness("30+ Days Ago", 7) is False
    assert is_date_within_freshness("3 Days Ago", 3) is True
    assert is_date_within_freshness("3+ Weeks Ago", 0) is True


def test_dynamic_role_and_location_pair_rotation():
    """Verify 1x1, 1x3, 3x1, 2x3, 3x3 dynamic rotation covers all roles and cities without drops."""
    from app.agent.scraper import (
        build_interleaved_search_pairs,
        filter_search_locations,
        select_rotating_search_pairs,
        _user_rotation_steps,
    )

    # 1. 1x1 returns single pair without duplicates
    assert select_rotating_search_pairs(["AI Engineer"], ["Hyderabad"], max_pairs=2, rotation_step=0) == [
        ("AI Engineer", "Hyderabad")
    ]

    # 2. 1x3 covers all 3 cities across 2 steps
    s0 = select_rotating_search_pairs(["AI Engineer"], ["Hyderabad", "Bengaluru", "Chennai"], max_pairs=2, rotation_step=0)
    s1 = select_rotating_search_pairs(["AI Engineer"], ["Hyderabad", "Bengaluru", "Chennai"], max_pairs=2, rotation_step=1)
    assert len(s0) == 2 and len(s1) == 2
    assert {loc for _, loc in (s0 + s1)} == {"Hyderabad", "Bengaluru", "Chennai"}

    # 3. 3x1 covers all 3 roles across 2 steps
    r0 = select_rotating_search_pairs(["R1", "R2", "R3"], ["Chennai"], max_pairs=2, rotation_step=0)
    r1 = select_rotating_search_pairs(["R1", "R2", "R3"], ["Chennai"], max_pairs=2, rotation_step=1)
    assert {role for role, _ in (r0 + r1)} == {"R1", "R2", "R3"}

    # 4. 2x3 covers ALL 6 combinations in 3 slots (including Chennai and AI Engineer)
    roles_2 = ["AI ML Engineer", "AI Engineer"]
    locs_3 = ["Hyderabad", "Bengaluru", "Chennai"]
    covered_2x3 = []
    for step in range(3):
        batch = select_rotating_search_pairs(roles_2, locs_3, max_pairs=2, rotation_step=step)
        assert len({r for r, _ in batch}) == 2
        assert len({l for _, l in batch}) == 2
        covered_2x3.extend(batch)
    assert set(covered_2x3) == {(r, l) for r in roles_2 for l in locs_3}

    # 5. 3x3 covers ALL 9 combinations across 5 steps without losing any role/city
    roles_3 = ["R1", "R2", "R3"]
    locs_3b = ["Hyd", "Blr", "Che"]
    all_9 = build_interleaved_search_pairs(roles_3, locs_3b)
    assert len(all_9) == 9
    covered_3x3 = []
    for step in range(5):
        covered_3x3.extend(select_rotating_search_pairs(roles_3, locs_3b, max_pairs=2, rotation_step=step))
    assert set(covered_3x3) == set(all_9)

    # 6. Sequential manual rotation (rotation_step=None) is isolated per user_id
    _user_rotation_steps.pop(901, None)
    _user_rotation_steps.pop(902, None)
    u901_run1 = select_rotating_search_pairs(roles_2, locs_3, max_pairs=2, rotation_step=None, user_id=901)
    u901_run2 = select_rotating_search_pairs(roles_2, locs_3, max_pairs=2, rotation_step=None, user_id=901)
    u902_run1 = select_rotating_search_pairs(roles_2, locs_3, max_pairs=2, rotation_step=None, user_id=902)
    assert u901_run1 == u902_run1
    assert u901_run1 != u901_run2
    _user_rotation_steps.pop(901, None)
    _user_rotation_steps.pop(902, None)

    # 7. Work-mode filter behavior
    assert filter_search_locations(["Hyderabad", "Remote", "Chennai"]) == ["Hyderabad", "Chennai"]
    assert filter_search_locations(["Remote"]) == ["Remote"]


def test_profile_preferences_max_three_roles_and_locations():
    """Verify Preferences schema allows 1-3 roles/locations and blocks 4+ for bot safety."""
    from pydantic import ValidationError
    from app.schemas.profile import Preferences

    ok_1 = Preferences(target_roles=["AI Engineer"], preferred_locations=["Hyderabad"])
    assert len(ok_1.target_roles) == 1 and len(ok_1.preferred_locations) == 1

    ok_3 = Preferences(
        target_roles=["AI ML Engineer", "AI Engineer", "ML Engineer", "ai engineer"],
        preferred_locations=["Hyderabad", "Bengaluru", "Chennai"],
    )
    assert ok_3.target_roles == ["AI ML Engineer", "AI Engineer", "ML Engineer"]
    assert ok_3.preferred_locations == ["Hyderabad", "Bengaluru", "Chennai"]

    with pytest.raises(ValidationError):
        Preferences(target_roles=["R1", "R2", "R3", "R4"])

    with pytest.raises(ValidationError):
        Preferences(preferred_locations=["Hyd", "Blr", "Che", "Pune"])


def test_entry_level_senior_title_guard():
    """Verify entry-level guard filters senior/lead titles when targeting 0-1 yrs experience."""
    from app.agent.scraper import is_senior_title_for_entry_level

    assert is_senior_title_for_entry_level("Senior ML Engineer - Biometrics", "0-1") is True
    assert is_senior_title_for_entry_level("Lead .Net Developer For AI Team", "0-1") is True
    assert is_senior_title_for_entry_level("Sr. AI Engineer", "0") is True
    assert is_senior_title_for_entry_level("Principal AI Architect", "0-1") is True
    assert is_senior_title_for_entry_level("AI Engineer (5+ years)", "0-1") is True

    assert is_senior_title_for_entry_level("AI Engineer - Apprentice", "0-1") is False
    assert is_senior_title_for_entry_level("Junior ML Engineer", "0-1") is False
    assert is_senior_title_for_entry_level("AI / ML Data Scientist I", "0-1") is False
    # Senior titles are allowed when user targets broader experience levels
    assert is_senior_title_for_entry_level("Senior ML Engineer", "all") is False
    assert is_senior_title_for_entry_level("Lead AI Engineer", "2-4") is False


def test_dynamic_preference_spell_check_mocked_and_fail_open():
    """Verify check_preference_spelling detects IT/Non-IT/city typos dynamically and fails open on error."""
    from unittest.mock import patch, MagicMock
    from app.agent import query_expander as qe

    qe._IN_MEMORY_SPELL_CACHE.clear()

    fake_resp = MagicMock()
    fake_json = (
        '{"results": ['
        '{"field": "target_roles", "text": "Softwer Engineer", "has_typo": true, "suggested": "Software Engineer"},'
        '{"field": "target_roles", "text": "Acoutant", "has_typo": true, "suggested": "Accountant"},'
        '{"field": "preferred_locations", "text": "Vijyawada", "has_typo": true, "suggested": "Vijayawada"},'
        '{"field": "preferred_locations", "text": "Chennai", "has_typo": false, "suggested": "Chennai"}'
        ']}'
    )
    with patch("app.agent.query_expander.execute_with_rate_limit", return_value=fake_resp), \
         patch("app.agent.query_expander.response_text", return_value=fake_json), \
         patch("app.agent.query_expander._save_spell_cache"):
        res = qe.check_preference_spelling(
            target_roles=["Softwer Engineer", "Acoutant", "ML"],
            preferred_locations=["Vijyawada", "Chennai", "Remote"],
        )
        assert res["has_typos"] is True
        assert res["corrections"] == [
            {"field": "target_roles", "original": "Softwer Engineer", "suggested": "Software Engineer"},
            {"field": "target_roles", "original": "Acoutant", "suggested": "Accountant"},
            {"field": "preferred_locations", "original": "Vijyawada", "suggested": "Vijayawada"},
        ]

    # Fail-open verification when Claude is offline/errors out for uncached inputs
    qe._IN_MEMORY_SPELL_CACHE.clear()
    with patch("app.agent.query_expander.execute_with_rate_limit", side_effect=RuntimeError("API offline")):
        offline_res = qe.check_preference_spelling(target_roles=["DevSecOps"], preferred_locations=["Kochi"])
        assert offline_res == {"has_typos": False, "corrections": []}
    qe._IN_MEMORY_SPELL_CACHE.clear()


if __name__ == "__main__":
    pytest.main(["-v", __file__])
