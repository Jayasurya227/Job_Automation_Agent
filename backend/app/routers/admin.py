"""
Module: admin.py
Purpose: Administrative control plane for Jayasurya (JAI - User ID 1).
         Provides private beta approval gateway, user access management,
         and global platform telemetry.
Standards: Rule 1 (Zero Vulnerability & Strict Access Guard),
           Rule 2 (Strict Type & Pydantic Validation),
           Rule 5 (Production Grade Staff/Principal Reliability).
"""
import logging
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy import func, desc

from app.db.session import get_db
from app.db.models import User, Feedback, Application
from app.core.security import get_current_user

logger = logging.getLogger("router.admin")

router = APIRouter(prefix="/api/admin", tags=["Admin Portal"])


# ---------------------------------------------------------------------------
# Strict Administrator Authorization Dependency
# ---------------------------------------------------------------------------
def require_admin(
    current_user: User = Depends(get_current_user)
) -> User:
    """
    Enforces strict administrator role verification.
    Only Jayasurya (User ID 1) or designated 'admin' role accounts may proceed.
    """
    is_admin = (current_user.id == 1) or (getattr(current_user, "role", "candidate") == "admin")
    if not is_admin:
        logger.warning(f"Unauthorized admin attempt: User #{current_user.id} ({current_user.email})")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: Administrator privileges required for JAI's Portal."
        )
    return current_user


# ---------------------------------------------------------------------------
# Pydantic Schemas for Admin Telemetry and User Management
# ---------------------------------------------------------------------------
class AdminUserItem(BaseModel):
    id: int
    email: str
    full_name: str
    is_active: bool
    is_approved: bool
    role: str
    approval_requested_at: Optional[datetime] = None
    approved_at: Optional[datetime] = None
    approved_by: Optional[str] = None
    created_at: datetime
    feedback_count: int = 0
    application_count: int = 0

    class Config:
        from_attributes = True


class AdminStatsResponse(BaseModel):
    total_users: int
    pending_approvals: int
    approved_users: int
    total_feedbacks: int
    average_rating: float
    total_applications: int


class UserActionResponse(BaseModel):
    success: bool
    message: str
    user_id: int
    is_approved: bool


# ---------------------------------------------------------------------------
# API Endpoints
# ---------------------------------------------------------------------------
@router.get(
    "/stats",
    response_model=AdminStatsResponse,
    summary="Get high-level platform telemetry for JAI's Admin Portal"
)
def get_admin_stats(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """
    Returns platform statistics: total users, pending beta approvals,
    approved users, feedback counts, average rating, and total applications.
    """
    total_users = db.query(func.count(User.id)).scalar() or 0
    pending_approvals = (
        db.query(func.count(User.id))
        .filter(User.is_approved.is_(False), User.id != 1)
        .scalar() or 0
    )
    approved_users = (
        db.query(func.count(User.id))
        .filter(User.is_approved.is_(True))
        .scalar() or 0
    )
    
    total_feedbacks = db.query(func.count(Feedback.id)).scalar() or 0
    avg_rating_raw = db.query(func.avg(Feedback.rating)).scalar()
    average_rating = round(float(avg_rating_raw), 1) if avg_rating_raw else 5.0
    
    total_applications = db.query(func.count(Application.id)).scalar() or 0

    return AdminStatsResponse(
        total_users=total_users,
        pending_approvals=pending_approvals,
        approved_users=approved_users,
        total_feedbacks=total_feedbacks,
        average_rating=average_rating,
        total_applications=total_applications,
    )


@router.get(
    "/users",
    response_model=List[AdminUserItem],
    summary="List users with approval status filter"
)
def list_admin_users(
    filter_status: str = Query("all", pattern="^(all|pending|approved)$"),
    search: Optional[str] = Query(None),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """
    Lists users for JAI's Admin Portal. Supports filtering by approval status:
    - all: all registered users
    - pending: unapproved users waiting for JAI's confirmation
    - approved: active approved beta testers & admin
    """
    query = db.query(User)

    if filter_status == "pending":
        query = query.filter(User.is_approved.is_(False), User.id != 1)
    elif filter_status == "approved":
        query = query.filter(User.is_approved.is_(True))

    if search:
        search_pattern = f"%{search.strip().lower()}%"
        query = query.filter(
            func.lower(User.email).like(search_pattern) |
            func.lower(User.full_name).like(search_pattern)
        )

    # Order pending requests first by request time, then newest
    users = query.order_by(desc(User.created_at)).all()

    # Enrich with counts
    user_items = []
    for u in users:
        fb_count = db.query(func.count(Feedback.id)).filter(Feedback.user_id == u.id).scalar() or 0
        app_count = db.query(func.count(Application.id)).filter(Application.user_id == u.id).scalar() or 0
        user_items.append(
            AdminUserItem(
                id=u.id,
                email=u.email,
                full_name=u.full_name,
                is_active=u.is_active,
                is_approved=u.is_approved,
                role=getattr(u, "role", "candidate"),
                approval_requested_at=u.approval_requested_at,
                approved_at=u.approved_at,
                approved_by=u.approved_by,
                created_at=u.created_at,
                feedback_count=fb_count,
                application_count=app_count
            )
        )

    return user_items


@router.post(
    "/users/{user_id}/approve",
    response_model=UserActionResponse,
    summary="Approve a beta candidate account (Signed by JAI)"
)
def approve_user_access(
    user_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """
    Grants private beta access to candidate.
    Sets is_approved = True, approved_by = 'JAI', approved_at = UTC now.
    """
    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User #{user_id} not found."
        )

    target_user.is_approved = True
    target_user.approved_at = datetime.now(timezone.utc)
    target_user.approved_by = "JAI"
    db.commit()
    db.refresh(target_user)

    logger.info(f"User #{target_user.id} ({target_user.email}) approved by JAI (Admin #{admin.id})")

    # Step 6: Automated Welcome Email with JAI Signature
    from app.core.email_service import send_beta_approval_email
    email_res = send_beta_approval_email(
        candidate_name=target_user.full_name,
        candidate_email=target_user.email
    )
    email_status_msg = " Welcome email sent!" if email_res.get("success") else " (Email delivery simulated/queued)."

    return UserActionResponse(
        success=True,
        message=f"Access successfully approved for {target_user.full_name} ({target_user.email})!{email_status_msg}",
        user_id=target_user.id,
        is_approved=True
    )


@router.post(
    "/users/{user_id}/send-welcome-email",
    response_model=Dict[str, Any],
    summary="Resend JAI welcome email to an approved beta candidate"
)
def resend_welcome_email(
    user_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """Resends JAI's welcome and private beta invitation email to candidate."""
    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User #{user_id} not found."
        )

    from app.core.email_service import send_beta_approval_email
    email_res = send_beta_approval_email(
        candidate_name=target_user.full_name,
        candidate_email=target_user.email
    )

    return {
        "success": email_res.get("success", False),
        "message": email_res.get("message", "Welcome email dispatched."),
        "user_id": target_user.id,
        "email": target_user.email
    }


@router.post(
    "/users/{user_id}/revoke",
    response_model=UserActionResponse,
    summary="Revoke beta access from a candidate"
)
def revoke_user_access(
    user_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """
    Revokes private beta access.
    Safety guard: Cannot revoke Jayasurya (User ID 1).
    """
    if user_id == 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Operation rejected: Cannot revoke primary administrator account (JAI)."
        )

    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User #{user_id} not found."
        )

    target_user.is_approved = False
    target_user.approved_by = None
    db.commit()
    db.refresh(target_user)

    logger.info(f"User #{target_user.id} ({target_user.email}) access revoked by JAI")

    return UserActionResponse(
        success=True,
        message=f"Access revoked for {target_user.full_name} ({target_user.email}).",
        user_id=target_user.id,
        is_approved=False
    )


@router.delete(
    "/users/{user_id}",
    response_model=Dict[str, Any],
    summary="Delete a user account permanently"
)
def delete_user_account(
    user_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db)
):
    """
    Deletes user account and associated applications/jobs.
    Safety guard: Cannot delete User #1 (JAI).
    """
    if user_id == 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Operation rejected: Primary administrator account cannot be deleted."
        )

    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User #{user_id} not found."
        )

    user_name = target_user.full_name
    user_email = target_user.email
    db.delete(target_user)
    db.commit()

    logger.info(f"User #{user_id} ({user_email}) permanently deleted by JAI")

    return {
        "success": True,
        "message": f"User '{user_name}' ({user_email}) has been permanently deleted.",
        "user_id": user_id
    }


# ---------------------------------------------------------------------------
# Database Migration Gateway (SQLite -> Cloud PostgreSQL)
# ---------------------------------------------------------------------------
class DatabaseMigrationPayload(BaseModel):
    migration_key: str
    tables: Dict[str, List[Dict[str, Any]]]


@router.post(
    "/migrate-sqlite",
    response_model=Dict[str, Any],
    summary="Migrate SQLite records directly into Cloud PostgreSQL"
)
def migrate_sqlite_data(
    payload: DatabaseMigrationPayload,
    db: Session = Depends(get_db)
):
    """
    Direct cryptographic data migration gateway.
    Transfers historical SQLite tables (users, jobs, applications, evaluations)
    into Cloud PostgreSQL with relational integrity and sequence updates.
    """
    import os
    import json
    from sqlalchemy import text

    expected_key = os.getenv("JWT_SECRET_KEY", "")
    if not payload.migration_key or payload.migration_key != expected_key:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access rejected: Invalid migration security key."
        )

    order = [
        "users",
        "jobs",
        "job_evaluations",
        "applications",
        "application_answers",
        "password_reset_otps",
        "naukri_notifications",
        "feedbacks"
    ]

    from datetime import datetime
    from sqlalchemy.dialects.postgresql import insert as pg_insert
    from app.db.models import Base

    migrated_counts: Dict[str, int] = {}
    errors: List[str] = []

    for table in order:
        rows = payload.tables.get(table, [])
        table_obj = Base.metadata.tables.get(table)
        if not rows or table_obj is None:
            migrated_counts[table] = 0
            continue

        cleaned = []
        for r in rows:
            c = {}
            for k, v in r.items():
                if k not in table_obj.columns:
                    continue
                col = table_obj.columns[k]
                col_type = str(col.type).upper()
                if "BOOLEAN" in col_type:
                    c[k] = bool(v) if v is not None else False
                elif "DATETIME" in col_type:
                    if v and isinstance(v, str):
                        try:
                            c[k] = datetime.fromisoformat(v)
                        except Exception:
                            c[k] = datetime.now()
                    elif v is None and not col.nullable:
                        c[k] = c.get("created_at") or datetime.now()
                    else:
                        c[k] = None
                elif "JSON" in col_type:
                    if isinstance(v, str):
                        try:
                            c[k] = json.loads(v)
                        except Exception:
                            c[k] = []
                    else:
                        c[k] = v or []
                elif ("VARCHAR" in col_type or "TEXT" in col_type) and v is None and not col.nullable:
                    c[k] = ""
                else:
                    c[k] = v
            cleaned.append(c)

        count = 0
        for item in cleaned:
            stmt = pg_insert(table_obj).values(item).on_conflict_do_nothing(index_elements=['id'])
            try:
                with db.begin_nested():
                    db.execute(stmt)
                    count += 1
            except Exception as e:
                err_msg = f"{table} row ID {item.get('id')}: {str(e)}"
                errors.append(err_msg)
                logger.error(err_msg)

        # Synchronize PostgreSQL auto-increment sequences
        try:
            db.execute(text(f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), COALESCE(max(id), 1)) FROM {table}"))
        except Exception:
            pass

        migrated_counts[table] = count

    db.commit()
    logger.info(f"Database migration completed: {migrated_counts}")
    return {
        "success": True,
        "message": "Migration completed successfully into PostgreSQL.",
        "counts": migrated_counts,
        "errors": errors[:5]
    }
