from typing import Any, Literal, Optional
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.api.deps import get_current_active_user
from app.core.envelope import success_response
from app.database.session import get_db
from app.models.user import User
from app.modules.profile.service import (
    get_me_summary,
    get_profile_payload,
    list_conflicts,
    patch_profile_fields,
    resolve_conflict,
)

router = APIRouter(tags=["Me & General Profile"])


class ProfileFieldPatchItem(BaseModel):
    canonicalKey: str = Field(..., min_length=1, max_length=100)
    value: Optional[str | int | float | bool] = None
    displayValue: Optional[str] = Field(default=None, max_length=500)
    verificationStatus: Optional[
        Literal["UNVERIFIED", "USER_VERIFIED", "DOCUMENT_VERIFIED", "NEEDS_REVIEW"]
    ] = None
    aliases: Optional[list[str]] = None


class ProfilePatchRequest(BaseModel):
    fields: list[ProfileFieldPatchItem] = Field(..., min_length=1, max_length=50)
    preferredLanguage: Optional[Literal["en", "hi"]] = None


class ResolveConflictRequest(BaseModel):
    action: Literal[
        "KEEP_CURRENT",
        "REPLACE_WITH_NEW",
        "KEEP_DOCUMENT_SPECIFIC",
        "MARK_BOTH_REVIEW",
    ]


@router.get("/me")
def read_me(
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return success_response(request, get_me_summary(db, current_user))


@router.get("/profile")
def read_profile(
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return success_response(request, get_profile_payload(db, current_user))


@router.patch("/profile")
def update_profile(
    payload: ProfilePatchRequest,
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    updated = patch_profile_fields(
        db,
        current_user,
        fields_payload=[f.model_dump() for f in payload.fields],
        preferred_language=payload.preferredLanguage,
    )
    return success_response(request, updated)


@router.get("/profile/conflicts")
def get_profile_conflicts(
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return success_response(request, {"conflicts": list_conflicts(db, current_user)})


@router.post("/profile/conflicts/{conflict_id}/resolve")
def resolve_profile_conflict(
    conflict_id: str,
    payload: ResolveConflictRequest,
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    resolved = resolve_conflict(
        db, current_user, conflict_id=conflict_id, action=payload.action
    )
    return success_response(request, resolved)
