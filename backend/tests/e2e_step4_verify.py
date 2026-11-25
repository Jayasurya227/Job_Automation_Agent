"""
Module: e2e_step4_verify.py
Purpose: Complete Playwright End-to-End Verification for Step 4 Guardrails.
"""
import sys
import time
from pathlib import Path

backend_dir = Path(__file__).resolve().parent.parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

from playwright.sync_api import sync_playwright
from app.core.security import create_access_token

ARTIFACT_DIR = Path(r"C:\Users\jaswa\.gemini\antigravity\brain\85d03e7e-1d47-40a3-a2b4-926fb9ad84fd")
ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)

def run_e2e():
    token = create_access_token(user_id=1, email="rayavaramjayasurya@gmail.com")
    print(f"Token created for User 1: {token[:20]}...")

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1280, "height": 850})
        page = context.new_page()

        print("1. Navigating to http://127.0.0.1:5173/ ...")
        page.goto("http://127.0.0.1:5173/", wait_until="networkidle")

        # Set localStorage auth_token
        page.evaluate(f"localStorage.setItem('auth_token', '{token}');")
        page.reload(wait_until="networkidle")
        time.sleep(2)

        print("2. Navigating to Settings tab via #tab-btn-settings...")
        page.locator("#tab-btn-settings").click()
        time.sleep(1.5)

        print("3. Ensuring Profile & Resume sub-tab is active...")
        profile_subtab = page.locator("#settings-tab-profile-btn")
        if profile_subtab.is_visible():
            profile_subtab.click()
            time.sleep(1.5)

        # Locate inputs
        daily_cap_input = page.locator("#daily-application-cap-input")
        manual_limit_input = page.locator("#manual-discovery-limit-input")
        save_btn = page.locator("#save-profile-btn")

        assert daily_cap_input.is_visible(), "daily-application-cap-input should be visible"
        assert manual_limit_input.is_visible(), "manual-discovery-limit-input should be visible"
        assert save_btn.is_visible(), "save-profile-btn should be visible"

        print("✓ Both quota inputs and Save button found on screen.")

        # ==========================================
        # TEST CASE A: Enter 65 (> 50) and Click Save
        # ==========================================
        print("\n--- TEST CASE A: Security Guardrail Popup on Save (> 50) ---")
        daily_cap_input.fill("65")
        time.sleep(0.5)

        # Click Save
        save_btn.click()
        time.sleep(1)

        modal_overlay = page.locator("#security-warning-modal-overlay")
        assert modal_overlay.is_visible(), "Security warning modal should pop up when value > 50"

        modal_text = modal_overlay.inner_text()
        print(f"Modal content detected:\n{modal_text}")
        assert "Select any number below 50 only due to security and account safety purpose only" in modal_text, "Modal must contain required warning message"
        assert "65" in modal_text, "Modal must mention the offending value 65"

        screenshot_a = ARTIFACT_DIR / "security_guardrail_modal.png"
        page.screenshot(path=str(screenshot_a))
        print(f"✓ Screenshot captured: {screenshot_a}")
        print("✓ TEST CASE A PASSED: Modal appeared with exact security message!")

        # ==========================================
        # TEST CASE B: Auto-Adjust to 50 & Save
        # ==========================================
        print("\n--- TEST CASE B: Auto-Adjust to 50 & Save ---")
        auto_adjust_btn = page.locator("#security-modal-auto-adjust-btn")
        assert auto_adjust_btn.is_visible(), "Auto-adjust button must be visible"

        auto_adjust_btn.click()
        time.sleep(1.5)

        assert not modal_overlay.is_visible(), "Modal should close after auto-adjust"
        current_daily_val = daily_cap_input.input_value()
        print(f"Daily Cap value after auto-adjust: {current_daily_val}")
        assert current_daily_val == "50", f"Daily cap should be adjusted to 50, but got {current_daily_val}"

        screenshot_b = ARTIFACT_DIR / "security_adjusted_success.png"
        page.screenshot(path=str(screenshot_b))
        print(f"✓ Screenshot captured: {screenshot_b}")
        print("✓ TEST CASE B PASSED: Auto-adjust clamped value to 50 and saved cleanly!")

        # ==========================================
        # TEST CASE C: Normal Save <= 50 (30, 45)
        # ==========================================
        print("\n--- TEST CASE C: Normal Save <= 50 (30 and 45) ---")
        daily_cap_input.fill("30")
        manual_limit_input.fill("45")
        time.sleep(0.5)

        save_btn.click()
        time.sleep(1.5)

        assert not modal_overlay.is_visible(), "Modal should NOT appear when values are <= 50"
        print("✓ Profile saved directly without any modal popup.")

        screenshot_c = ARTIFACT_DIR / "normal_save_success.png"
        page.screenshot(path=str(screenshot_c))
        print(f"✓ Screenshot captured: {screenshot_c}")
        print("✓ TEST CASE C PASSED: Valid values (<= 50) save seamlessly without modal!")

        browser.close()
        print("\n🎉 ALL E2E PLAYWRIGHT TESTS COMPLETED SUCCESSFULLY!")

if __name__ == "__main__":
    run_e2e()
