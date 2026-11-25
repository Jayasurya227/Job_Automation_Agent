"""
Module: market_intelligence.py (Router)
Purpose: REST API Endpoints for Feature 2 - Market Demand Intelligence & Skill-Gap Rejection Radar.
Standards:
  1. Multi-Tenant JWT Enforcement: Strictly scoped to current_user.id.
  2. Strict Pydantic Response Models: Type safe, clean contract.
  3. Zero Leaks: Queries never expose cross-tenant data.
"""

import logging
from typing import List, Dict, Any, Optional
from pydantic import BaseModel, Field
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.db.models import User
from app.core.security import get_current_user
from app.agent.market_intelligence import MarketIntelligenceEngine

logger = logging.getLogger("router.market_intelligence")

router = APIRouter(prefix="/api/analytics", tags=["Market Intelligence & Skill-Gap Radar"])


# ----------------------------------------------------------------------
# Pydantic Schemas
# ----------------------------------------------------------------------

class SkillDemandItem(BaseModel):
    skill: str
    demand_count: int
    demand_percentage: int

class SkillGapItem(BaseModel):
    missing_skill: str
    rejection_impact_count: int
    sample_companies: List[str] = Field(default_factory=list)
    urgency: str = "Medium"

class RoleVelocityItem(BaseModel):
    role_name: str
    total_applied: int
    viewed_count: int
    shortlisted_count: int
    view_rate_pct: int
    shortlist_rate_pct: int
    heat_status: str

class MarketRadarResponse(BaseModel):
    user_id: int
    generated_at: str
    in_demand_skills: List[SkillDemandItem]
    skill_gap_alerts: List[SkillGapItem]
    role_velocity: List[RoleVelocityItem]
    actionable_advice: List[str]
    total_analyzed_jobs: int
    total_analyzed_applications: int


# ----------------------------------------------------------------------
# Endpoints
# ----------------------------------------------------------------------

@router.get("/market-radar", response_model=MarketRadarResponse)
def get_market_radar_insights(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Computes and returns real-time market in-demand skills, skill-gap rejection alerts,
    and role response velocity strictly scoped to the authenticated user.
    """
    try:
        engine = MarketIntelligenceEngine(user_id=current_user.id)
        report = engine.generate_actionable_intelligence_report(db)
        return report
    except Exception as e:
        logger.error(f"Error computing market radar for user {current_user.id}: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to generate market intelligence report: {str(e)}"
        )
