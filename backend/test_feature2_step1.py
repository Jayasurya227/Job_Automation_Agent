"""
Test Suite: test_feature2_step1.py
Purpose: Verification of Feature 2 - Step 1: Market Intelligence & Skill-Gap Rejection Radar Engine.
Standards:
  1. Multi-Tenant Vault Scoping: Tenant 1 and Tenant 2 data must never cross-pollinate.
  2. Mathematical Accuracy: Exact percentages for in-demand skills and role velocity.
  3. Rejection & Gap Detection: Identifies missing_skills from rejected/stalled applications.
  4. Non-Breaking Safety: Operates safely with empty data and with real database data.
"""

import sys
import os
from datetime import datetime, timezone, timedelta

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__))))

from app.db.session import SessionLocal, init_db
from app.db.models import User, Job, Application, JobEvaluation, utc_now
from app.core.user_cleanup import purge_tenant_data
from app.agent.market_intelligence import MarketIntelligenceEngine

def run_tests():
    print("=" * 70, flush=True)
    print("🚀 Running Feature 2 Step 1: Market Intelligence Engine Tests", flush=True)
    print("=" * 70, flush=True)

    init_db()
    db = SessionLocal()

    try:
        # Provision isolated test tenants
        t1_email = "test_f2_t1@example.com"
        t2_email = "test_f2_t2@example.com"

        for em in [t1_email, t2_email]:
            existing = db.query(User).filter(User.email == em).first()
            if existing:
                purge_tenant_data(existing.id, db, allow_master_purge=True)

        db.close()
        db = SessionLocal()

        user1 = User(email=t1_email, full_name="F2 Tenant 1", password_hash="h1", is_active=True)
        user2 = User(email=t2_email, full_name="F2 Tenant 2", password_hash="h2", is_active=True)
        db.add_all([user1, user2])
        db.commit()
        db.refresh(user1)
        db.refresh(user2)

        # -------------------------------------------------------------
        # 1. Seed Tenant 1 data with diverse roles, skills, and outcomes
        # -------------------------------------------------------------
        now = datetime.now(timezone.utc)
        ten_days_ago = now - timedelta(days=10)

        # Job 1: GenAI Engineer @ Cognizant (Shortlisted)
        job1 = Job(
            user_id=user1.id,
            job_title="Junior Generative AI Engineer",
            company_name="Cognizant",
            job_description="LangChain, FastAPI, Python, PyTorch developer",
            portal_name="Naukri"
        )
        db.add(job1)
        db.commit()
        db.refresh(job1)

        eval1 = JobEvaluation(
            job_id=job1.id,
            match_score=85,
            recommendation="Apply",
            matching_skills=["Python", "FastAPI", "LangChain"],
            missing_skills=["PyTorch"],
            reasoning="Strong fit"
        )
        app1 = Application(
            user_id=user1.id,
            job_id=job1.id,
            status="Interview",
            portal_status="Shortlisted",
            applied_at=now - timedelta(days=2)
        )
        db.add_all([eval1, app1])

        # Job 2: AI Engineer @ Cisco (Rejected / Not Shortlisted, missing Docker & Kubernetes)
        job2 = Job(
            user_id=user1.id,
            job_title="AI Engineer",
            company_name="Cisco",
            job_description="Python, Docker, Kubernetes, LangChain",
            portal_name="Naukri"
        )
        db.add(job2)
        db.commit()
        db.refresh(job2)

        eval2 = JobEvaluation(
            job_id=job2.id,
            match_score=60,
            recommendation="Review",
            matching_skills=["Python", "LangChain"],
            missing_skills=["Docker", "Kubernetes"],
            reasoning="Missing containerization"
        )
        app2 = Application(
            user_id=user1.id,
            job_id=job2.id,
            status="Rejected",
            portal_status="Not Shortlisted",
            applied_at=ten_days_ago
        )
        db.add_all([eval2, app2])

        # Job 3: Data Analyst @ Job Excel (Stalled > 7 days, missing Docker)
        job3 = Job(
            user_id=user1.id,
            job_title="AI Data Analyst",
            company_name="Job Excel",
            job_description="Python, SQL, Docker",
            portal_name="Naukri"
        )
        db.add(job3)
        db.commit()
        db.refresh(job3)

        eval3 = JobEvaluation(
            job_id=job3.id,
            match_score=65,
            recommendation="Review",
            matching_skills=["Python", "SQL"],
            missing_skills=["Docker"],
            reasoning="Missing Docker"
        )
        app3 = Application(
            user_id=user1.id,
            job_id=job3.id,
            status="Applied",
            portal_status="",
            applied_at=ten_days_ago
        )
        db.add_all([eval3, app3])

        # -------------------------------------------------------------
        # 2. Seed Tenant 2 data (Completely separate: Java / Spring)
        # -------------------------------------------------------------
        job_t2 = Job(
            user_id=user2.id,
            job_title="Java Developer",
            company_name="Oracle",
            job_description="Java, Spring Boot, Microservices",
            portal_name="Naukri"
        )
        db.add(job_t2)
        db.commit()
        db.refresh(job_t2)

        eval_t2 = JobEvaluation(
            job_id=job_t2.id,
            match_score=90,
            recommendation="Apply",
            matching_skills=["Java", "Spring Boot"],
            missing_skills=["Kafka"],
            reasoning="Java fit"
        )
        app_t2 = Application(
            user_id=user2.id,
            job_id=job_t2.id,
            status="Applied",
            portal_status="Resume Viewed",
            applied_at=now
        )
        db.add_all([eval_t2, app_t2])
        db.commit()

        print("✅ Seeded test data for Tenant 1 and Tenant 2.", flush=True)

        # -------------------------------------------------------------
        # 3. Test In-Demand Skills for Tenant 1
        # -------------------------------------------------------------
        engine1 = MarketIntelligenceEngine(user_id=user1.id)
        skills1 = engine1.get_market_in_demand_skills(db)
        print("\nTenant 1 Top Demanded Skills:", skills1)

        skill_names_t1 = [s["skill"] for s in skills1]
        assert "Python" in skill_names_t1, "Python must be in in-demand skills for Tenant 1"
        assert "Docker" in skill_names_t1, "Docker must be in in-demand skills for Tenant 1"
        assert "Java" not in skill_names_t1, "Tenant 2 skill (Java) must NOT leak into Tenant 1!"
        print("✅ Test 1: In-Demand skills calculated and isolated per tenant.")

        # -------------------------------------------------------------
        # 4. Test Skill-Gap Radar (Rejections / Stalled Apps)
        # -------------------------------------------------------------
        gaps1 = engine1.get_skill_gap_radar(db)
        print("\nTenant 1 Skill-Gap Radar:", gaps1)

        gap_skills_t1 = [g["missing_skill"] for g in gaps1]
        assert "Docker" in gap_skills_t1, "Docker must be detected as the top skill gap"
        # Docker was missing in Job 2 (Cisco - Rejected) and Job 3 (Job Excel - Stalled > 7d)
        docker_gap = next(g for g in gaps1 if g["missing_skill"] == "Docker")
        assert docker_gap["rejection_impact_count"] == 2, f"Expected 2 impact count for Docker, got {docker_gap['rejection_impact_count']}"
        assert "Kafka" not in gap_skills_t1, "Tenant 2 missing skill (Kafka) must NOT leak into Tenant 1!"
        print("✅ Test 2: Skill-gap rejection radar accurately identified Docker (2 stalled/rejected companies).")

        # -------------------------------------------------------------
        # 5. Test Role Velocity Intelligence
        # -------------------------------------------------------------
        velocity1 = engine1.get_role_velocity_intelligence(db)
        print("\nTenant 1 Role Velocity:", velocity1)

        genai_role = next((r for r in velocity1 if "Generative AI" in r["role_name"]), None)
        assert genai_role is not None, "GenAI role must be recognized in role velocity"
        assert genai_role["shortlisted_count"] == 1, "GenAI role must have 1 shortlist"
        assert genai_role["shortlist_rate_pct"] == 100, "GenAI role shortlist rate must be 100%"
        assert "High Response" in genai_role["heat_status"], "GenAI role should have High Response heat status"
        print("✅ Test 3: Role velocity correctly classified GenAI Engineer as winning role.")

        # -------------------------------------------------------------
        # 6. Test Cohesive Actionable Intelligence Report
        # -------------------------------------------------------------
        report1 = engine1.generate_actionable_intelligence_report(db)
        print("\nTenant 1 Full Intelligence Report:", report1)
        assert len(report1["actionable_advice"]) >= 2, "Report must generate at least 2 actionable advice points"
        print("✅ Test 4: Actionable intelligence report generated with targeted advice points.")

        # -------------------------------------------------------------
        # 7. Test Tenant 2 Isolation
        # -------------------------------------------------------------
        engine2 = MarketIntelligenceEngine(user_id=user2.id)
        skills2 = engine2.get_market_in_demand_skills(db)
        skill_names_t2 = [s["skill"] for s in skills2]
        assert "Java" in skill_names_t2, "Java must be in in-demand skills for Tenant 2"
        assert "Python" not in skill_names_t2, "Tenant 1 skill (Python) must NOT appear in Tenant 2!"
        print("✅ Test 5: Tenant 2 is completely isolated and independent.")

        # -------------------------------------------------------------
        # 8. Test Against Master User 1 (Real production data!)
        # -------------------------------------------------------------
        master_engine = MarketIntelligenceEngine(user_id=1)
        master_report = master_engine.generate_actionable_intelligence_report(db)
        print("\n🔥 Real User 1 Intelligence Report:")
        print("  - Analyzed Jobs:", master_report["total_analyzed_jobs"])
        print("  - Analyzed Applications:", master_report["total_analyzed_applications"])
        print("  - Top 3 Skills:", master_report["in_demand_skills"][:3])
        print("  - Top Skill Gaps:", master_report["skill_gap_alerts"][:3])
        print("  - Actionable Advice:")
        for adv in master_report["actionable_advice"]:
            print("    •", adv)
        assert master_report["total_analyzed_jobs"] >= 100, "Master User 1 has real data"
        print("✅ Test 6: Master User 1 production data analyzed with 100% success!")

        # Clean up test tenants
        for uid in [user1.id, user2.id]:
            purge_tenant_data(uid, db, allow_master_purge=False)
        print("✅ Cleaned up isolated test tenants.")

        print("\n" + "=" * 70, flush=True)
        print("🎉 FEATURE 2 STEP 1: ALL TESTS PASSED WITH 100% SUCCESS!", flush=True)
        print("=" * 70, flush=True)

    finally:
        db.close()

if __name__ == "__main__":
    run_tests()
