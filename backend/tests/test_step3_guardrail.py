"""
Module: test_step3_guardrail.py
Purpose: Verification for Step 3: Backend Schema & API Ceiling Guardrail (50 Cap)
"""
import sys
from pathlib import Path

backend_dir = Path(__file__).resolve().parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

import requests
from app.core.security import create_access_token
from app.schemas.profile import Preferences, CandidateProfile
from pydantic import ValidationError

def test_pydantic_schema_validation():
    print("Testing Pydantic schema validation directly...")
    
    # Valid values <= 50
    p = Preferences(autopilot_max_daily_apps=50, manual_discovery_limit=50)
    assert p.autopilot_max_daily_apps == 50
    assert p.manual_discovery_limit == 50
    print("✓ Preferences(50, 50) valid.")

    p_low = Preferences(autopilot_max_daily_apps=20, manual_discovery_limit=30)
    assert p_low.autopilot_max_daily_apps == 20
    assert p_low.manual_discovery_limit == 30
    print("✓ Preferences(20, 30) valid.")

    # Daily apps > 50 must fail
    try:
        Preferences(autopilot_max_daily_apps=51)
        assert False, "Should have failed for daily apps=51"
    except (ValidationError, ValueError):
        print("✓ Daily apps=51 properly rejected by schema validator.")

    # Manual limit > 50 must fail
    try:
        Preferences(manual_discovery_limit=51)
        assert False, "Should have failed for manual discovery limit=51"
    except (ValidationError, ValueError):
        print("✓ Manual discovery limit=51 properly rejected by schema validator.")

def test_live_api_endpoints():
    print("\nTesting Live FastAPI API endpoints with JWT authentication...")
    token = create_access_token(user_id=1, email="test@candidate.com")
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Reject daily apps > 50
    res1 = requests.put("http://127.0.0.1:8000/api/profile", json={
        "personal_info": {"name": "Candidate 1"},
        "preferences": {"autopilot_max_daily_apps": 65, "manual_discovery_limit": 30}
    }, headers=headers)
    assert res1.status_code == 422, f"Expected 422 for daily apps > 50, got {res1.status_code}"
    print(f"✓ Daily apps=65 returned HTTP 422 Unprocessable Entity ({res1.json()['detail'][0]['msg']})")

    # 2. Reject manual limit > 50
    res2 = requests.put("http://127.0.0.1:8000/api/profile", json={
        "personal_info": {"name": "Candidate 1"},
        "preferences": {"autopilot_max_daily_apps": 30, "manual_discovery_limit": 75}
    }, headers=headers)
    assert res2.status_code == 422, f"Expected 422 for manual limit > 50, got {res2.status_code}"
    print(f"✓ Manual limit=75 returned HTTP 422 Unprocessable Entity ({res2.json()['detail'][0]['msg']})")

    # 3. Accept valid values <= 50 (e.g. 30 and 50)
    res3 = requests.put("http://127.0.0.1:8000/api/profile", json={
        "personal_info": {"name": "Candidate 1"},
        "preferences": {"autopilot_max_daily_apps": 30, "manual_discovery_limit": 50}
    }, headers=headers)
    assert res3.status_code == 200, f"Expected 200 for valid settings, got {res3.status_code}"
    saved = res3.json()["preferences"]
    assert saved["autopilot_max_daily_apps"] == 30
    assert saved["manual_discovery_limit"] == 50
    print(f"✓ Saved valid preferences successfully (Daily: {saved['autopilot_max_daily_apps']}, Manual: {saved['manual_discovery_limit']})")

if __name__ == "__main__":
    test_pydantic_schema_validation()
    test_live_api_endpoints()
    print("\n🎉 ALL STEP 3 TESTS PASSED PERFECTLY!")
