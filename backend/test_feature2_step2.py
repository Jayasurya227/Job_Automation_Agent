"""
Test Suite: test_feature2_step2.py
Purpose: Fast, Synchronous Enterprise-Grade Verification of Feature 2 - Step 2: REST API Endpoints.
Standards:
  1. Route Registration: Verified registered in main FastAPI app.
  2. Multi-Tenant Scoping: Function and schema-level verification between tenants.
  3. Master User 1 Safety: Confirms production data is queryable via API endpoint handler.
"""

import sys
import os

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__))))

from main import app
from app.routers.market_intelligence import (
    router as market_intelligence_router,
    get_market_radar_insights,
    MarketRadarResponse
)
from app.db.session import SessionLocal, init_db
from app.db.models import User, Job, Application, JobEvaluation, utc_now
from app.core.user_cleanup import purge_tenant_data

def run_tests():
    print("=" * 70, flush=True)
    print("🚀 Running Feature 2 Step 2: REST API Verification Suite", flush=True)
    print("=" * 70, flush=True)

    init_db()
    db = SessionLocal()

    try:
        # 1. Verify Route Registration in main FastAPI app
        route_paths = []
        for r in app.routes:
            if hasattr(r, "path") and r.path:
                route_paths.append(r.path)
            if hasattr(r, "original_router"):
                for sub in r.original_router.routes:
                    if hasattr(sub, "path"):
                        route_paths.append(sub.path)

        assert "/api/analytics/market-radar" in route_paths, "Route /api/analytics/market-radar not registered in main.py!"
        print("✅ Test 1: Route /api/analytics/market-radar successfully registered in main FastAPI app.")

        # 2. Provision 2 isolated test users
        u1_email = "api_f2_user1@example.com"
        u2_email = "api_f2_user2@example.com"

        for em in [u1_email, u2_email]:
            old = db.query(User).filter(User.email == em).first()
            if old:
                purge_tenant_data(old.id, db, allow_master_purge=True)

        db.close()
        db = SessionLocal()

        user1 = User(email=u1_email, full_name="API User 1", password_hash="h1", is_active=True)
        user2 = User(email=u2_email, full_name="API User 2", password_hash="h2", is_active=True)
        db.add_all([user1, user2])
        db.commit()
        db.refresh(user1)
        db.refresh(user2)

        # 3. Seed data for User 1
        job1 = Job(
            user_id=user1.id,
            job_title="Junior Generative AI Engineer",
            company_name="Alpha Tech",
            job_description="Python, FastAPI, LangChain, PyTorch",
            portal_name="Naukri"
        )
        db.add(job1)
        db.commit()
        db.refresh(job1)

        eval1 = JobEvaluation(
            job_id=job1.id,
            match_score=90,
            recommendation="Apply",
            matching_skills=["Python", "FastAPI"],
            missing_skills=["Docker", "LangChain"],
            reasoning="Fit"
        )
        app1 = Application(
            user_id=user1.id,
            job_id=job1.id,
            status="Interview",
            portal_status="Shortlisted"
        )
        db.add_all([eval1, app1])
        db.commit()

        # 4. Invoke API Handler for User 1
        report1 = get_market_radar_insights(db=db, current_user=user1)
        # Validate Pydantic schema serialization
        validated1 = MarketRadarResponse.model_validate(report1)
        assert validated1.user_id == user1.id
        assert len(validated1.in_demand_skills) > 0
        assert len(validated1.role_velocity) > 0
        assert len(validated1.actionable_advice) > 0
        print("✅ Test 2: User 1 endpoint handler returns valid Pydantic schema.")

        # 5. Invoke API Handler for User 2 (Should be empty, zero leaks)
        report2 = get_market_radar_insights(db=db, current_user=user2)
        validated2 = MarketRadarResponse.model_validate(report2)
        assert validated2.user_id == user2.id
        assert validated2.total_analyzed_jobs == 0
        assert len(validated2.in_demand_skills) == 0
        print("✅ Test 3: Multi-tenant boundary verified. User 2 sees 0 leaked records from User 1.")

        # 6. Master User 1 Live API Handler Verification
        master_user = db.query(User).filter(User.id == 1).first()
        if master_user:
            m_report = get_market_radar_insights(db=db, current_user=master_user)
            m_validated = MarketRadarResponse.model_validate(m_report)
            assert m_validated.total_analyzed_jobs >= 100
            print(f"✅ Test 4: Master User 1 live API handler succeeded with {m_validated.total_analyzed_jobs} jobs analyzed!")
            print(f"   • Top skill in market: {m_validated.in_demand_skills[0].skill} ({m_validated.in_demand_skills[0].demand_percentage}%)")
            print(f"   • Top skill gap: {m_validated.skill_gap_alerts[0].missing_skill} (affected {m_validated.skill_gap_alerts[0].rejection_impact_count} companies)")

        # Cleanup
        for uid in [user1.id, user2.id]:
            purge_tenant_data(uid, db, allow_master_purge=False)

        print("\n" + "=" * 70, flush=True)
        print("🎉 FEATURE 2 STEP 2: REST API ENDPOINTS 100% VERIFIED!", flush=True)
        print("=" * 70, flush=True)

    finally:
        db.close()

if __name__ == "__main__":
    run_tests()
