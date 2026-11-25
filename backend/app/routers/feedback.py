"""
Module: feedback.py (Router)
Purpose: Production REST API endpoints for user feedback collection, real-time aggregate statistics,
         and interview Wall of Love testimonials showcase.
Standards:
  1. Principal/Staff Engineer Standard: Impeccable type annotations, defensive sanitization, zero leaks.
  2. Multi-Tenant Authenticated: Submissions strictly derived from validated JWT identity.
  3. Presentation Ready: High-performance pre-calculated rating distribution and testimonials showcase.
"""

import logging
import re
from typing import List, Dict, Any, Optional
from pydantic import BaseModel, Field, validator
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.db.models import User
from app.db import crud
from app.core.security import get_current_user, get_optional_current_user

logger = logging.getLogger("router.feedback")

router = APIRouter(prefix="/api/feedback", tags=["Feedback & Testimonials Showcase"])


# ----------------------------------------------------------------------
# Pydantic Contracts
# ----------------------------------------------------------------------

class FeedbackCreateRequest(BaseModel):
    """Payload submitted by users to review the Autonomous Job Agent platform."""
    rating: int = Field(..., ge=1, le=5, description="Star rating integer from 1 to 5")
    category: str = Field(default="General", description="Feedback category (e.g. Auto-Pilot, Job Discovery, UI/UX, Speed, General)")
    comment: str = Field(..., min_length=3, max_length=3000, description="Detailed review or suggestion")
    can_showcase: bool = Field(default=True, description="Consent to display review in public portfolio/testimonials showcase")

    @validator("comment")
    def clean_comment(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 3:
            raise ValueError("Comment must be at least 3 characters long.")
        return cleaned

    @validator("category")
    def clean_category(cls, v: str) -> str:
        if not v or not v.strip():
            return "Auto-Pilot"
        # Support multi-select categories (comma-separated or single)
        parts = [p.strip() for p in re.split(r'[,|]', v) if p.strip()]
        if not parts:
            return "Auto-Pilot"
        return ", ".join(parts)[:100]


class FeedbackItem(BaseModel):
    """Standardized representation of a single user testimonial."""
    id: int
    user_name: str
    rating: int
    category: str
    comment: str
    created_at: str


class FeedbackSummaryResponse(BaseModel):
    """Aggregated portfolio summary designed for live interview presentation."""
    total_reviews: int
    average_rating: float
    rating_breakdown: Dict[int, int]
    category_averages: Dict[str, float]
    testimonials: List[FeedbackItem]
    user_already_reviewed: bool = False
    my_feedback: Optional[Dict[str, Any]] = None


# ----------------------------------------------------------------------
# Endpoints
# ----------------------------------------------------------------------

@router.post(
    "",
    response_model=Dict[str, Any],
    status_code=status.HTTP_201_CREATED,
    summary="Submit or update user feedback"
)
def submit_feedback(
    payload: FeedbackCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Submits or updates candidate review for the platform.
    Idempotent per user: updates previous review to prevent rating spam.
    """
    try:
        feedback = crud.create_or_update_feedback(
            db=db,
            user_id=current_user.id,
            user_name=current_user.full_name or "Beta Tester",
            user_email=current_user.email,
            rating=payload.rating,
            category=payload.category,
            comment=payload.comment,
            can_showcase=payload.can_showcase,
        )
        logger.info(f"Feedback submitted by User {current_user.id} ({current_user.email}) - {payload.rating} Stars [{payload.category}]")
        return {
            "status": "success",
            "message": "Thank you! Your feedback has been recorded successfully.",
            "feedback_id": feedback.id,
            "rating": feedback.rating,
        }
    except Exception as e:
        logger.error(f"Error submitting feedback for User {current_user.id}: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to submit feedback: {str(e)}"
        )


@router.get(
    "/summary",
    response_model=FeedbackSummaryResponse,
    summary="Get aggregate statistics & Wall of Love testimonials"
)
def get_feedback_metrics(
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """
    Returns real-time aggregate rating statistics, star distribution, and approved testimonials.
    Accessible publicly or with authentication to power both the in-app modal and interview showcases.
    """
    current_user_id = current_user.id if current_user else None
    summary = crud.get_feedback_summary(db=db, current_user_id=current_user_id)
    return FeedbackSummaryResponse(**summary)


@router.get(
    "/all",
    response_model=List[Dict[str, Any]],
    summary="List all feedbacks (Admin / JAI Only)"
)
def get_all_feedbacks_admin(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Admin endpoint allowing JAI (User ID 1) to inspect all submitted feedback entries with pagination.
    """
    if current_user.id != 1 and getattr(current_user, "role", "") != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access restricted: Only administrator JAI can view full feedback records."
        )

    feedbacks = crud.list_all_feedbacks(db=db, skip=skip, limit=limit)
    return [
        {
            "id": f.id,
            "user_id": f.user_id,
            "user_name": f.user_name,
            "user_email": f.user_email,
            "rating": f.rating,
            "category": f.category,
            "comment": f.comment,
            "can_showcase": f.can_showcase,
            "created_at": f.created_at.isoformat() if f.created_at else "",
        }
        for f in feedbacks
    ]


@router.delete(
    "/{feedback_id}",
    summary="Delete feedback (Admin / JAI only)"
)
def delete_feedback_admin(
    feedback_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Enables administrator JAI (User ID 1) to moderate or curate community feedback records.
    """
    if current_user.id != 1 and getattr(current_user, "role", "") != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access restricted: Only administrator JAI can delete feedback entries."
        )

    from app.db.models import Feedback
    fb = db.query(Feedback).filter(Feedback.id == feedback_id).first()
    if not fb:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Feedback #{feedback_id} not found."
        )

    db.delete(fb)
    db.commit()
    logger.info(f"Feedback #{feedback_id} successfully deleted by Admin JAI.")
    return {
        "status": "success",
        "message": f"Feedback #{feedback_id} permanently removed."
    }

