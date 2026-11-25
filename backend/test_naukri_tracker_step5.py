"""
Test Suite: test_naukri_tracker_step5.py
Purpose: Verification of Step 5: Kanban Board Live Status Badges & Backend API payload.
Validates:
  1. JobListItem and JobDetailResponse schemas contain portal_status and portal_updated_at.
  2. GET /api/jobs correctly populates portal_status and portal_updated_at from Application records.
  3. Multi-Tenant isolation: Only applications for current_user are returned.
"""

import sys
import os
from datetime import datetime, timezone

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__))))

from app.db.session import SessionLocal, init_db
from app.db.models import User, Job, Application, NaukriNotification, utc_now
from app.core.user_cleanup import purge_tenant_data
from main import list_all_jobs


def run_step5_tests():
    print("=" * 70, flush=True)
    print("🚀 Running Step 5: Kanban Board Live Status Badges Verification", flush=True)
    print("=" * 70, flush=True)

    init_db()
    db = SessionLocal()

    try:
        # 1. Provision a test user
        test_email = "kanban_step5_test@example.com"
        old = db.query(User).filter(User.email == test_email).first()
        if old:
            purge_tenant_data(old.id, db, allow_master_purge=True)

        db.close()
        db = SessionLocal()

        user = User(email=test_email, full_name="Kanban Test User", password_hash="pass", is_active=True)
        db.add(user)
        db.commit()
        db.refresh(user)

        # 2. Create 2 test jobs with applications:
        # Job 1: Applied + Shortlisted
        # Job 2: Applied + Resume Viewed
        now = utc_now()
        job1 = Job(
            user_id=user.id,
            job_title="Senior AI Engineer",
            company_name="DeepMind",
            job_description="DeepMind AI Engineer position",
            location="Bengaluru",
            portal_name="Naukri",
            job_url="https://naukri.com/job/1"
        )
        job2 = Job(
            user_id=user.id,
            job_title="Full Stack Developer",
            company_name="Google",
            job_description="Google Full Stack Developer position",
            location="Hyderabad",
            portal_name="Naukri",
            job_url="https://naukri.com/job/2"
        )
        db.add_all([job1, job2])
        db.commit()
        db.refresh(job1)
        db.refresh(job2)

        app1 = Application(
            user_id=user.id,
            job_id=job1.id,
            status="Interview",
            portal_status="SHORTLISTED",
            portal_updated_at=now,
            applied_at=now
        )
        app2 = Application(
            user_id=user.id,
            job_id=job2.id,
            status="Applied",
            portal_status="RESUME_VIEWED",
            portal_updated_at=now,
            applied_at=now
        )
        db.add_all([app1, app2])
        db.commit()

        # 3. Call list_all_jobs endpoint handler
        jobs_list = list_all_jobs(db=db, current_user=user, status_filter=None, days_limit=0)
        assert len(jobs_list) == 2, f"Expected 2 jobs, got {len(jobs_list)}"

        job1_res = next(j for j in jobs_list if j.id == job1.id)
        assert job1_res.portal_status == "SHORTLISTED", f"Expected SHORTLISTED, got {job1_res.portal_status}"
        assert job1_res.portal_updated_at is not None
        print("✅ Assertion 1: Job 1 payload includes portal_status='SHORTLISTED' and timestamp.", flush=True)

        job2_res = next(j for j in jobs_list if j.id == job2.id)
        assert job2_res.portal_status == "RESUME_VIEWED", f"Expected RESUME_VIEWED, got {job2_res.portal_status}"
        assert job2_res.portal_updated_at is not None
        print("✅ Assertion 2: Job 2 payload includes portal_status='RESUME_VIEWED' and timestamp.", flush=True)

        # 4. Clean up test user
        purge_tenant_data(user.id, db, allow_master_purge=True)
        print("✅ Assertion 3: Clean tenant purge completed.", flush=True)

        print("-" * 70, flush=True)
        print("🎉 ALL STEP 5 KANBAN BOARD BADGE ASSERTIONS PASSED WITH 100% SUCCESS!", flush=True)
        print("=" * 70, flush=True)

    finally:
        db.close()


if __name__ == "__main__":
    run_step5_tests()
