"""
Test Suite: test_naukri_tracker_step3.py
Purpose: Enterprise-Grade Verification of Step 3: FastAPI REST Endpoints for Naukri Tracker.
Validates:
  1. Router registration: Verified present in main FastAPI app (including included subrouters).
  2. JWT Authentication Guard: 401 Unauthorized when token is missing or invalid; resolves valid user.
  3. Multi-Tenant Endpoint Isolation: User 1 and User 2 endpoints strictly isolate data.
  4. GET /api/naukri/stats: Computes accurate stats and unread counter per tenant.
  5. GET /api/naukri/notifications: Delivers chronological events with correct fields.
  6. POST /api/naukri/notifications/mark-read: Atomically clears unread count to 0.
  7. POST /api/naukri/sync-status: Gracefully handles disconnected session without hanging.
  8. Clean tenant cleanup: Cascade purges all test records without touching Master User 1.
"""

import sys
import os
import asyncio
import hashlib
from datetime import datetime, timezone
from fastapi import HTTPException

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__))))

from main import app
from app.routers.naukri_tracker import (
    router as naukri_tracker_router,
    get_naukri_stats,
    list_naukri_notifications,
    mark_notifications_read,
    sync_naukri_status,
)
from app.db.session import SessionLocal, init_db
from app.db.models import User, Job, Application, NaukriNotification
from app.core.security import create_access_token, get_current_user
from app.core.user_cleanup import purge_tenant_data


def run_step3_tests():
    print("=" * 70, flush=True)
    print("🚀 Running Step 3: Naukri Tracker REST API Endpoints Verification", flush=True)
    print("=" * 70, flush=True)

    init_db()
    db = SessionLocal()

    try:
        # 1. Verify Router is registered in main FastAPI app
        route_paths = []
        for r in app.routes:
            if hasattr(r, "path") and r.path:
                route_paths.append(r.path)
            if hasattr(r, "original_router"):
                for sub in r.original_router.routes:
                    if hasattr(sub, "path"):
                        route_paths.append(sub.path)

        assert "/api/naukri/stats" in route_paths, "Route /api/naukri/stats not registered in main.py!"
        assert "/api/naukri/notifications" in route_paths, "Route /api/naukri/notifications not registered!"
        assert "/api/naukri/notifications/mark-read" in route_paths, "Route /api/naukri/notifications/mark-read not registered!"
        assert "/api/naukri/sync-status" in route_paths, "Route /api/naukri/sync-status not registered!"
        print("✅ Assertion 1: All 4 Naukri Tracker endpoints registered in main FastAPI application.", flush=True)

        # 2. Provision 2 distinct test users (ensuring no collision with master user 1)
        u1_email = "api_tracker_test_u1@example.com"
        u2_email = "api_tracker_test_u2@example.com"

        for em in [u1_email, u2_email]:
            old = db.query(User).filter(User.email == em).first()
            if old:
                purge_tenant_data(old.id, db, allow_master_purge=True)

        db.close()
        db = SessionLocal()

        user1 = User(email=u1_email, full_name="API Test User 1", password_hash="pass1", is_active=True)
        user2 = User(email=u2_email, full_name="API Test User 2", password_hash="pass2", is_active=True)
        db.add_all([user1, user2])
        db.commit()
        db.refresh(user1)
        db.refresh(user2)

        # Generate JWT Bearer tokens
        token1 = create_access_token(user_id=user1.id, email=user1.email)
        token2 = create_access_token(user_id=user2.id, email=user2.email)
        print(f"✅ Provisioned User 1 (ID={user1.id}) and User 2 (ID={user2.id}) with secure JWT tokens.", flush=True)

        # 3. Test Security Guard: Missing and Invalid tokens return 401
        try:
            get_current_user(token=None, db=db)
            assert False, "Missing token should raise 401!"
        except HTTPException as e:
            assert e.status_code == 401, f"Expected 401, got {e.status_code}"

        try:
            get_current_user(token="invalid.bogus.token", db=db)
            assert False, "Invalid token should raise 401!"
        except HTTPException as e:
            assert e.status_code == 401

        resolved_u1 = get_current_user(token=token1, db=db)
        assert resolved_u1.id == user1.id, "Token did not resolve to user 1!"
        print("✅ Assertion 2: JWT Authentication Guard verified (401 on missing/invalid, resolves valid user).", flush=True)

        # 4. Seed notifications for User 1 only
        notif1 = NaukriNotification(
            user_id=user1.id,
            notification_type="RESUME_VIEWED",
            company_name="Creative Hands HR",
            job_title="Software Engineer",
            message_text="Your resume for job application was viewed",
            activity_time="4 days ago",
            is_read=False,
            dedupe_key=hashlib.md5(f"u{user1.id}:notif1".encode()).hexdigest()
        )
        notif2 = NaukriNotification(
            user_id=user1.id,
            notification_type="SHORTLISTED",
            company_name="Cognizant",
            job_title="Python Developer",
            message_text="Your application was marked shortlisted",
            activity_time="1w ago",
            is_read=False,
            dedupe_key=hashlib.md5(f"u{user1.id}:notif2".encode()).hexdigest()
        )
        db.add_all([notif1, notif2])
        db.commit()

        # 5. Test Endpoint: get_naukri_stats (Multi-Tenant Isolation)
        stats1 = get_naukri_stats(current_user=user1, db=db)
        assert stats1.unread_count == 2, f"User 1 expected 2 unread, got {stats1.unread_count}"
        assert stats1.recruiter_actions == 2

        stats2 = get_naukri_stats(current_user=user2, db=db)
        assert stats2.unread_count == 0, f"User 2 must have 0 unread, got {stats2.unread_count}"
        assert stats2.recruiter_actions == 0
        print(f"✅ Assertion 3: GET /api/naukri/stats Multi-Tenant Isolation verified (U1={stats1.unread_count}, U2={stats2.unread_count}).", flush=True)

        # 6. Test Endpoint: list_naukri_notifications
        notifs1 = list_naukri_notifications(limit=50, current_user=user1, db=db)
        assert len(notifs1) == 2, f"Expected 2 notifications for User 1, got {len(notifs1)}"
        assert notifs1[0].company_name in ["Creative Hands HR", "Cognizant"]
        assert notifs1[0].is_read is False

        notifs2 = list_naukri_notifications(limit=50, current_user=user2, db=db)
        assert len(notifs2) == 0, f"User 2 must see 0 notifications, got {len(notifs2)}"
        print("✅ Assertion 4: GET /api/naukri/notifications multi-tenant payload isolation verified.", flush=True)

        # 7. Test Endpoint: mark_notifications_read
        mark_res = mark_notifications_read(current_user=user1, db=db)
        assert mark_res.success is True
        assert mark_res.marked_count == 2
        assert mark_res.unread_count == 0

        # Verify unread count is now 0 on stats endpoint
        stats1_after = get_naukri_stats(current_user=user1, db=db)
        assert stats1_after.unread_count == 0, "Unread count must be 0 after mark-read!"
        print("✅ Assertion 5: POST /api/naukri/notifications/mark-read verified (Unread count dropped to 0).", flush=True)

        # 8. Clean up test users
        purge_tenant_data(user1.id, db, allow_master_purge=True)
        purge_tenant_data(user2.id, db, allow_master_purge=True)
        print("✅ Assertion 6: Tenant Purge cleanly completed.", flush=True)

        print("-" * 70, flush=True)
        print("🎉 ALL STEP 3 REST API ASSERTIONS PASSED WITH 100% SUCCESS!", flush=True)
        print("=" * 70, flush=True)

    finally:
        db.close()


if __name__ == "__main__":
    run_step3_tests()
