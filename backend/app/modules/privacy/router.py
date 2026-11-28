from typing import Any, Literal, Optional
from fastapi import APIRouter, Depends, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.api.deps import get_auth_context, get_current_active_user
from app.core.envelope import ApiError, success_response
from app.database.session import get_db
from app.models.user import User, UserSession
from app.modules.privacy.service import (
    ALLOWED_CLIENT_AUDIT_EVENTS,
    delete_user_account,
    export_user_data,
    get_privacy_overview,
    record_audit_event,
    revoke_other_sessions,
    revoke_session,
)

router = APIRouter(tags=["Privacy & Audit"])


class AuditEventCreateRequest(BaseModel):
    eventType: str = Field(..., min_length=1, max_length=100)
    resourceType: str = Field(..., min_length=1, max_length=100)
    resourceId: Optional[str] = Field(default=None, max_length=100)
    metadataSafe: dict[str, Any] = Field(default_factory=dict)


class AccountDeleteRequest(BaseModel):
    confirmationText: str = Field(..., min_length=1, max_length=32)
    password: str = Field(..., min_length=1, max_length=128)


@router.get("/privacy/overview")
def privacy_overview(
    request: Request,
    auth_ctx: tuple[User, UserSession] = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    user, current_session = auth_ctx
    return success_response(request, get_privacy_overview(db, user, current_session.id))


@router.post("/audit-events", status_code=status.HTTP_201_CREATED)
def create_safe_audit_event(
    payload: AuditEventCreateRequest,
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    if payload.eventType not in ALLOWED_CLIENT_AUDIT_EVENTS:
        raise ApiError(
            code="FORBIDDEN",
            message="Client may only record permitted non-high-risk audit events.",
            status_code=status.HTTP_403_FORBIDDEN,
        )
    event = record_audit_event(
        db,
        user_id=current_user.id,
        event_type=payload.eventType,
        resource_type=payload.resourceType,
        resource_id=payload.resourceId,
        metadata_safe=payload.metadataSafe,
    )
    return success_response(
        request,
        {
            "id": event.id,
            "eventType": event.event_type,
            "resourceType": event.resource_type,
            "resourceId": event.resource_id,
            "metadataSafe": event.metadata_safe,
        },
        status_code=status.HTTP_201_CREATED,
    )


@router.post("/privacy/sessions/{session_id}/revoke")
def revoke_user_session(
    session_id: str,
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return success_response(request, revoke_session(db, current_user, session_id))


@router.post("/privacy/sessions/revoke-others")
def revoke_other_user_sessions(
    request: Request,
    auth_ctx: tuple[User, UserSession] = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    user, current_session = auth_ctx
    return success_response(request, revoke_other_sessions(db, user, current_session.id))


@router.get("/privacy/export")
def export_my_data(
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return success_response(request, export_user_data(db, current_user))


@router.delete("/privacy/account")
def delete_my_account(
    payload: AccountDeleteRequest,
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    result = delete_user_account(
        db,
        current_user,
        confirmation_text=payload.confirmationText,
        password=payload.password,
    )
    return success_response(request, result)
