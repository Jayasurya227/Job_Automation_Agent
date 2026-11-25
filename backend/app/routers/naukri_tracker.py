"""
Module: naukri_tracker.py (Router)
Purpose: Enterprise-Grade FastAPI Endpoints for Naukri Status & Recruiter Action Tracking.
Standards:
  1. Multi-Tenant JWT Enforcement: Every endpoint requires authenticated current_user.
  2. Zero Leaks: Queries are strictly filtered by user_id = current_user.id.
  3. Strict Pydantic Validation: Clean response models with type safety.
  4. Dynamic Badging: Instant unread count and atomic mark-as-read.
"""

import logging
from typing import List, Optional, Dict, Any
from datetime import datetime
from pydantic import BaseModel, Field
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.db.models import User, Job, NaukriNotification
from app.core.security import get_current_user
from app.agent.naukri_tracker import (
    NaukriStatusTracker,
    get_user_naukri_notifications,
    get_user_unread_count,
    mark_user_notifications_read,
    mark_single_notification_read,
    get_user_naukri_stats,
)

logger = logging.getLogger("router.naukri_tracker")

router = APIRouter(prefix="/api/naukri", tags=["Naukri Tracker"])


# ==============================================================================
# Pydantic Schemas
# ==============================================================================

class NaukriNotificationItem(BaseModel):
    id: int
    user_id: int
    job_id: Optional[int] = None
    notification_type: str  # RESUME_VIEWED, SHORTLISTED, NOT_SHORTLISTED, JOB_INVITE, RECRUITER_EMAILED
    company_name: str
    job_title: str
    message_text: str
    activity_time: str
    external_url: str = ""
    is_read: bool
    created_at: str

    class Config:
        from_attributes = True


class NaukriStatsResponse(BaseModel):
    total_applies: int
    application_updates: int
    recruiter_actions: int
    unread_count: int


class NaukriSyncResponse(BaseModel):
    status: str
    message: str
    total_applies: int
    application_updates: int
    recruiter_actions: int
    new_notifications: int
    updated_applications: int = 0
    synced_at: Optional[str] = None


class MarkReadResponse(BaseModel):
    success: bool
    marked_count: int
    unread_count: int


# ==============================================================================
# Helper URL Resolver
# ==============================================================================

def resolve_naukri_notification_url(n: NaukriNotification, db: Session) -> str:
    """
    Intelligently determines the direct Naukri destination URL for this notification:
    1. If a valid external_url is already stored, return it.
    2. If linked to a Job with job_url, return that job's direct Naukri URL.
    3. If it's a JOB_INVITE or RECRUITER_EMAILED, point to Naukri notifications center.
    4. For application updates (RESUME_VIEWED, SHORTLISTED, NOT_SHORTLISTED),
       point to Naukri My Applications History page.
    """
    if n.external_url and n.external_url.strip().startswith("http"):
        return n.external_url.strip()
    
    if n.job_id:
        job = db.query(Job).filter(Job.id == n.job_id).first()
        if job and job.job_url and job.job_url.strip().startswith("http"):
            return job.job_url.strip()
            
    if n.notification_type in ("JOB_INVITE", "RECRUITER_EMAILED"):
        return "https://www.naukri.com/mnjuser/notifications"
        
    return "https://www.naukri.com/myapply/historypage?src=gnbOpportunities"


# ==============================================================================
# Endpoints
# ==============================================================================

@router.get(
    "/stats",
    response_model=NaukriStatsResponse,
    summary="Get Naukri application and recruiter action statistics for the bell badge"
)
def get_naukri_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Returns total applies, application updates, recruiter actions,
    and the dynamic unread badge count (e.g. [1], [2], [3] or 0).
    """
    stats_data = get_user_naukri_stats(current_user.id, db)
    return NaukriStatsResponse(**stats_data)


@router.get(
    "/notifications",
    response_model=List[NaukriNotificationItem],
    summary="List chronological Naukri recruiter actions and status updates"
)
def list_naukri_notifications(
    limit: int = Query(50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Returns recent status updates (Resume viewed, Shortlisted, Not shortlisted, Job Invites)
    strictly scoped to current_user.
    """
    notifs = get_user_naukri_notifications(current_user.id, db, limit=limit)
    return [
        NaukriNotificationItem(
            id=n.id,
            user_id=n.user_id,
            job_id=n.job_id,
            notification_type=n.notification_type,
            company_name=n.company_name,
            job_title=n.job_title,
            message_text=n.message_text,
            activity_time=n.activity_time or "",
            external_url=resolve_naukri_notification_url(n, db),
            is_read=n.is_read,
            created_at=n.created_at.isoformat() if n.created_at else ""
        )
        for n in notifs
    ]


@router.post(
    "/notifications/{notification_id}/mark-read",
    response_model=MarkReadResponse,
    summary="Mark a single notification as read when candidate taps or opens it"
)
def mark_single_notification_read_endpoint(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Marks a single notification as read when clicked, and returns the updated unread count.
    """
    success = mark_single_notification_read(notification_id, current_user.id, db)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found"
        )
    remaining_unread = get_user_unread_count(current_user.id, db)
    return MarkReadResponse(
        success=True,
        marked_count=1,
        unread_count=remaining_unread
    )


@router.post(
    "/notifications/mark-read",
    response_model=MarkReadResponse,
    summary="Mark all unread notifications as read so the badge number disappears"
)
def mark_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Atomically clears the unread status for current_user.
    The bell badge number immediately disappears.
    """
    marked = mark_user_notifications_read(current_user.id, db)
    remaining_unread = get_user_unread_count(current_user.id, db)
    return MarkReadResponse(
        success=True,
        marked_count=marked,
        unread_count=remaining_unread
    )


@router.post(
    "/sync-status",
    response_model=NaukriSyncResponse,
    summary="Trigger immediate Playwright scraping of Naukri /myapply/historypage and notifications"
)
async def sync_naukri_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Launches headless browser with the user's isolated session vault
    (data/users/{uid}/browser_session/), parses /myapply/historypage,
    updates local Kanban applications, and saves new notifications.
    """
    tracker = NaukriStatusTracker(user_id=current_user.id, headless=True)
    res = await tracker.sync(db)
    return NaukriSyncResponse(
        status=res.get("status", "unknown"),
        message=res.get("message", ""),
        total_applies=res.get("total_applies", 0),
        application_updates=res.get("application_updates", 0),
        recruiter_actions=res.get("recruiter_actions", 0),
        new_notifications=res.get("new_notifications", 0),
        updated_applications=res.get("updated_applications", 0),
        synced_at=res.get("synced_at")
    )
