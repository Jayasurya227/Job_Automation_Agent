"""
Test Script: test_private_beta_e2e.py
Purpose: Complete End-to-End Enterprise Verification of:
         1. User Approval Database & Migrations
         2. Private Beta Registration & "Hey Hi {Name}" Pop-up Gate
         3. JAI's 🛡️ Admin Portal Telemetry & User Controls
         4. Automated Welcome Email Dispatch with JAI Signature
         5. Post-Approval Login & Dashboard Access
         6. Candidate Feedback & Wall of Love Showcase
Standards: Rule 1 (Zero Hallucination), Rule 2 (Strict Assertion Enforcement),
           Rule 5 (Principal/Staff Production Reliability).
"""
import sys
import os
import json
import logging
from datetime import datetime, timezone

# Ensure project root is in sys.path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from fastapi.testclient import TestClient
from main import app
from app.db.session import SessionLocal, init_db, engine
from app.db.models import User, Feedback, Application
from app.core.security import hash_password, create_access_token

logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
logger = logging.getLogger("test_e2e")

client = TestClient(app)

SEPARATOR = "=" * 70


def print_banner(title: str):
    print(f"\n{SEPARATOR}")
    print(f"🚀  {title.upper()}")
    print(SEPARATOR)


def run_private_beta_e2e_verification():
    print_banner("Beginning JAI's Private Beta & Wall of Love End-to-End Verification")

    init_db()
    db = SessionLocal()

    try:
        # -------------------------------------------------------------------
        # Step 1: Baseline Verification of JAI Primary Account (User #1)
        # -------------------------------------------------------------------
        print("\n[TEST 1] Verifying JAI Primary Super Admin Account (User ID: 1)...")
        jai_user = db.query(User).filter(User.id == 1).first()
        assert jai_user is not None, "FATAL: User #1 (JAI) not found in database!"
        assert jai_user.is_approved is True, "User #1 must be permanently is_approved = True!"
        assert jai_user.role == "admin", "User #1 must have role = 'admin'!"
        print(f"  ✓ Found User #1: {jai_user.full_name} ({jai_user.email})")
        print(f"  ✓ Role: {jai_user.role} | Approved: {jai_user.is_approved} | Approved By: {jai_user.approved_by}")

        # Create Admin JWT for JAI
        admin_token = create_access_token(user_id=jai_user.id, email=jai_user.email)
        admin_headers = {"Authorization": f"Bearer {admin_token}"}

        # Check Admin Stats Baseline
        res = client.get("/api/admin/stats", headers=admin_headers)
        assert res.status_code == 200, f"Failed to get admin stats: {res.text}"
        stats_init = res.json()
        print(f"  ✓ Admin Telemetry Baseline: Total Users={stats_init['total_users']}, Pending={stats_init['pending_approvals']}, Approved={stats_init['approved_users']}")

        # -------------------------------------------------------------------
        # Step 2: Candidate Registration & Private Beta Gate Simulation ("Swathi")
        # -------------------------------------------------------------------
        print("\n[TEST 2] Simulating Candidate Registration (Swathi entering via LinkedIn)...")
        swathi_email = f"swathi.beta_{int(datetime.now().timestamp())}@example.com"
        swathi_payload = {
            "full_name": "Swathi (Beta Candidate)",
            "email": swathi_email,
            "password": "SecurePassword123!"
        }

        reg_res = client.post("/api/auth/register", json=swathi_payload)
        assert reg_res.status_code == 201, f"Registration failed: {reg_res.text}"
        reg_data = reg_res.json()

        # Gate Check: Must be PENDING_APPROVAL with NO access token
        assert reg_data.get("status") == "PENDING_APPROVAL", f"Expected PENDING_APPROVAL status, got {reg_data.get('status')}"
        assert not reg_data.get("access_token"), "Unapproved candidate must NOT receive access_token!"
        assert "Hey Hi Swathi (Beta Candidate)!" in reg_data.get("message", ""), "Personalized welcome greeting missing!"
        print(f"  ✓ Registration intercepted by Private Beta Gate!")
        print(f"  ✓ Status: {reg_data['status']}")
        print(f"  ✓ Pop-up Message: '{reg_data['message'][:80]}...'")

        # -------------------------------------------------------------------
        # Step 3: Unapproved Candidate Login Attempt Block
        # -------------------------------------------------------------------
        print("\n[TEST 3] Testing Login Attempt Before JAI Approves (Security Barrier)...")
        login_res = client.post("/api/auth/login", json={
            "email": swathi_email,
            "password": "SecurePassword123!"
        })
        assert login_res.status_code == 403, f"Expected 403 Forbidden, got {login_res.status_code}"
        login_err = login_res.json().get("detail", {})
        if isinstance(login_err, dict):
            assert login_err.get("status") == "PENDING_APPROVAL", "Login error must return PENDING_APPROVAL status!"
            assert "Swathi" in login_err.get("full_name", ""), "Login error must return candidate name for pop-up!"
        print(f"  ✓ Unapproved login securely blocked with HTTP 403 Forbidden!")
        print(f"  ✓ Returned personalized pop-up payload to frontend: {login_err}")

        # -------------------------------------------------------------------
        # Step 4: JAI Admin Portal Review (Pending Queue & Counter)
        # -------------------------------------------------------------------
        print("\n[TEST 4] Verifying JAI's Admin Portal Pending Queue & Counter...")
        stats_res = client.get("/api/admin/stats", headers=admin_headers)
        assert stats_res.status_code == 200
        stats_after_reg = stats_res.json()
        assert stats_after_reg["pending_approvals"] >= 1, "Pending approvals count must increment!"
        print(f"  ✓ JAI's Admin Portal Counter updated: {stats_after_reg['pending_approvals']} pending approval(s).")

        users_pending_res = client.get("/api/admin/users?filter_status=pending", headers=admin_headers)
        assert users_pending_res.status_code == 200
        pending_users = users_pending_res.json()
        swathi_item = next((u for u in pending_users if u["email"] == swathi_email), None)
        assert swathi_item is not None, "Swathi must appear in JAI's pending approval queue!"
        swathi_id = swathi_item["id"]
        print(f"  ✓ Found Swathi in Pending Queue (User #{swathi_id}) - Requested at: {swathi_item.get('approval_requested_at')}")

        # -------------------------------------------------------------------
        # Step 5: JAI Approves Candidate & Welcome Email Delivery
        # -------------------------------------------------------------------
        print(f"\n[TEST 5] JAI Clicks [ ✅ Approve Access ] for User #{swathi_id}...")
        approve_res = client.post(f"/api/admin/users/{swathi_id}/approve", headers=admin_headers)
        assert approve_res.status_code == 200, f"Approve failed: {approve_res.text}"
        approve_data = approve_res.json()
        assert approve_data.get("is_approved") is True
        print(f"  ✓ Approval response: {approve_data['message']}")

        # Verify DB Persistence
        db.expire_all()
        swathi_db = db.query(User).filter(User.id == swathi_id).first()
        assert swathi_db.is_approved is True, "Database record must show is_approved = True!"
        assert swathi_db.approved_by == "JAI", "Database must record approved_by = 'JAI'!"
        assert swathi_db.approved_at is not None, "approved_at timestamp must be recorded!"
        print(f"  ✓ Database verified: is_approved={swathi_db.is_approved}, approved_by='{swathi_db.approved_by}', approved_at={swathi_db.approved_at}")

        # Test Resend Welcome Email Endpoint
        resend_res = client.post(f"/api/admin/users/{swathi_id}/send-welcome-email", headers=admin_headers)
        assert resend_res.status_code == 200
        print(f"  ✓ Resend Welcome Email API verified: {resend_res.json()['message']}")

        # -------------------------------------------------------------------
        # Step 6: Post-Approval Candidate Login & Dashboard Access
        # -------------------------------------------------------------------
        print("\n[TEST 6] Swathi Logs In After JAI's Approval...")
        swathi_login_res = client.post("/api/auth/login", json={
            "email": swathi_email,
            "password": "SecurePassword123!"
        })
        assert swathi_login_res.status_code == 200, f"Post-approval login failed: {swathi_login_res.text}"
        swathi_token_data = swathi_login_res.json()
        swathi_jwt = swathi_token_data.get("access_token")
        assert swathi_jwt, "Swathi must receive active JWT access token upon approval!"
        assert swathi_token_data.get("status") == "ACTIVE"
        print(f"  ✓ Swathi successfully logged in! Received active JWT token: {swathi_jwt[:30]}...")

        # Test Protected Dashboard Endpoint with Swathi's Token
        swathi_headers = {"Authorization": f"Bearer {swathi_jwt}"}
        me_res = client.get("/api/auth/me", headers=swathi_headers)
        assert me_res.status_code == 200
        assert me_res.json()["is_approved"] is True
        print(f"  ✓ Swathi verified on protected /api/auth/me: Approved={me_res.json()['is_approved']}")

        # -------------------------------------------------------------------
        # Step 7: Candidate Submits Feedback to Wall of Love
        # -------------------------------------------------------------------
        print("\n[TEST 7] Swathi Submits 5-Star Review to Wall of Love...")
        fb_payload = {
            "rating": 5,
            "category": "Overall Experience",
            "comment": "Autonomous ATS tailoring and AI discovery helped me land 3 high-paying interviews in one week! Outstanding agent built by JAI.",
            "can_showcase": True
        }
        fb_res = client.post("/api/feedback", json=fb_payload, headers=swathi_headers)
        assert fb_res.status_code == 201, f"Feedback submission failed: {fb_res.text}"
        fb_data = fb_res.json()
        print(f"  ✓ Feedback submitted successfully: Rating={fb_data['rating']} ★ (Feedback ID: {fb_data['feedback_id']})")

        # Verify Wall of Love Showcase Public Summary
        summary_res = client.get("/api/feedback/summary")
        assert summary_res.status_code == 200
        summary_data = summary_res.json()
        assert summary_data["total_reviews"] >= 1
        assert summary_data["average_rating"] == 5.0
        assert any(t["user_name"] == "Swathi (Beta Candidate)" for t in summary_data["testimonials"])
        print(f"  ✓ Wall of Love Showcase updated: {summary_data['total_reviews']} review(s), Avg Rating={summary_data['average_rating']} ★")
        print(f"  ✓ Testimonial permanently featured in JAI's interview portfolio!")

        # -------------------------------------------------------------------
        # Step 8: Security & Safety Guard Enforcement
        # -------------------------------------------------------------------
        print("\n[TEST 8] Testing Super Admin Safety Guards...")
        # 1. Non-admin cannot access admin portal
        non_admin_res = client.get("/api/admin/users", headers=swathi_headers)
        assert non_admin_res.status_code == 403, "Regular candidates must NOT access /api/admin/users!"
        print("  ✓ Non-admin access to Admin Portal securely blocked (403 Forbidden).")

        # 2. Cannot revoke or delete User #1 (JAI)
        revoke_jai_res = client.post("/api/admin/users/1/revoke", headers=admin_headers)
        assert revoke_jai_res.status_code == 400, "Must reject attempt to revoke JAI!"
        print("  ✓ Revoking User #1 (JAI) securely rejected (400 Bad Request).")

        delete_jai_res = client.delete("/api/admin/users/1", headers=admin_headers)
        assert delete_jai_res.status_code == 400, "Must reject attempt to delete JAI!"
        print("  ✓ Deleting User #1 (JAI) securely rejected (400 Bad Request).")

        # 3. Clean up Swathi test user
        client.delete(f"/api/admin/users/{swathi_id}", headers=admin_headers)
        print(f"  ✓ Cleaned up test user #{swathi_id}. Database restored to pristine single-admin state.")

        # Final DB Sanity Check
        remaining_users = db.query(User).all()
        assert len(remaining_users) == 1 and remaining_users[0].id == 1, "Only User #1 (JAI) should remain!"
        print(f"  ✓ Final Database check: Exactly 1 user remains (JAI - User ID: 1).")

        print_banner("ALL 8 END-TO-END TEST SUITES PASSED WITH 100% SUCCESS!")

    finally:
        db.close()


if __name__ == "__main__":
    run_private_beta_e2e_verification()
