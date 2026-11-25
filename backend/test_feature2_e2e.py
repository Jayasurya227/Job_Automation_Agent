"""
Feature 2: Market Demand Intelligence & Skill-Gap Rejection Radar
End-to-End (E2E) Test Suite
"""
import sys
import os

# Add backend directory to sys.path
backend_dir = os.path.dirname(os.path.abspath(__file__))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from app.db.session import SessionLocal, init_db
from app.db.models import User
from app.routers.market_intelligence import get_market_radar_insights

def run_e2e_tests():
    print("=================================================================")
    print("🚀 Running Feature 2 End-to-End (E2E) Verification Suite")
    print("=================================================================")
    
    init_db()
    db = SessionLocal()
    try:
        # Test 1: Fetch Master User (User 1)
        user1 = db.query(User).filter(User.id == 1).first()
        assert user1 is not None, "User 1 should exist in database"
        print(f"✅ [Test 1] User 1 found: {user1.email} (ID: {user1.id})")
        
        # Test 2: Execute Market Radar Endpoint Logic for User 1
        radar_user1 = get_market_radar_insights(current_user=user1, db=db)
        assert isinstance(radar_user1, dict), "Response must be a dict"
        print("✅ [Test 2] Successfully called GET /api/analytics/market-radar for User 1")
        
        # Test 3: Validate Meta Metrics
        assert radar_user1["total_analyzed_jobs"] >= 100, f"Expected 100+ market jobs, got {radar_user1['total_analyzed_jobs']}"
        assert radar_user1["total_analyzed_applications"] >= 100, f"Expected 100+ user applications, got {radar_user1['total_analyzed_applications']}"
        print(f"✅ [Test 3] Meta Counts: {radar_user1['total_analyzed_jobs']} Market Jobs, {radar_user1['total_analyzed_applications']} User Apps")
        
        # Test 4: Validate In-Demand Market Skills
        assert len(radar_user1["in_demand_skills"]) > 0, "In-demand skills must not be empty"
        top_skill = radar_user1["in_demand_skills"][0]
        print(f"✅ [Test 4] Top In-Demand Skill: '{top_skill['skill']}' demanded in {top_skill['demand_count']} JDs ({top_skill['demand_percentage']}%)")
        assert top_skill["demand_count"] > 0
        assert top_skill["demand_percentage"] > 0
        
        # Test 5: Validate Skill-Gap Rejection Radar
        print(f"✅ [Test 5] Identified {len(radar_user1['skill_gap_alerts'])} Critical Skill Gaps causing rejections/stalls:")
        for gap in radar_user1["skill_gap_alerts"][:3]:
            print(f"   ⚠️ Skill Gap '{gap['missing_skill']}': Missing in {gap['rejection_impact_count']} rejected/stalled apps at {gap['sample_companies']} (Urgency: {gap['urgency']})")
            assert gap["rejection_impact_count"] > 0
            assert len(gap["sample_companies"]) > 0
            assert gap["urgency"] in ["High", "Medium", "Critical"]
            
        # Test 6: Validate Role Response Velocity
        print(f"✅ [Test 6] Analyzed {len(radar_user1['role_velocity'])} Role Categories for Callback Velocity:")
        for role in radar_user1["role_velocity"]:
            print(f"   ⚡ Role: '{role['role_name']}' | Apps: {role['total_applied']} | Shortlist Rate: {role['shortlist_rate_pct']}% | Heat: {role['heat_status']}")
            assert role["total_applied"] > 0
            assert "🔥" in role["heat_status"] or "⚡" in role["heat_status"] or "❄️" in role["heat_status"]
            
        # Test 7: Validate Actionable Career Advice
        assert len(radar_user1["actionable_advice"]) >= 2, "Should provide actionable recommendations"
        print(f"✅ [Test 7] Generated {len(radar_user1['actionable_advice'])} Actionable Advice Points:")
        for idx, advice in enumerate(radar_user1["actionable_advice"], 1):
            print(f"   [{idx}] {advice}")
            
        # Test 8: Multi-Tenant Data Isolation Check (User 2)
        user2 = db.query(User).filter(User.id == 2).first()
        if not user2:
            user2 = User(email="testuser2@demo.com", full_name="User Two")
            db.add(user2)
            db.commit()
            db.refresh(user2)
            
        radar_user2 = get_market_radar_insights(current_user=user2, db=db)
        # User 2 has 0 jobs and 0 applications, so all personal & pipeline metrics are strictly 0
        assert radar_user2["total_analyzed_jobs"] == 0, "User 2 should have 0 jobs"
        assert radar_user2["total_analyzed_applications"] == 0, "User 2 should have 0 applications"
        assert len(radar_user2["skill_gap_alerts"]) == 0, "User 2 should have 0 personal skill gaps"
        assert len(radar_user2["role_velocity"]) == 0, "User 2 should have 0 role velocity records"
        assert len(radar_user2["in_demand_skills"]) == 0, "User 2 should have 0 pipeline skills (strict tenant isolation)"
        print("✅ [Test 8] Multi-tenant isolation verified: User 2 data is 100% clean and isolated from User 1")
        
        print("\n🎉 ALL 8 END-TO-END TESTS PASSED WITH 100% SUCCESS!")
    finally:
        db.close()

if __name__ == "__main__":
    run_e2e_tests()
