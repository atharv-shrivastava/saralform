import datetime as dt
from typing import Literal, Optional
from fastapi import APIRouter, Depends, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.api.deps import get_current_active_user
from app.core.envelope import success_response
from app.database.session import get_db
from app.models.user import User
from app.modules.applications.service import (
    CURATED_CHECKLIST_TEMPLATES,
    add_requirement_to_application,
    create_application,
    delete_application,
    get_application_detail,
    link_document_to_requirement,
    list_applications,
    update_application,
)

router = APIRouter(prefix="/applications", tags=["Application Tracker"])


class RequirementInput(BaseModel):
    requirementKey: str = Field(..., min_length=1, max_length=100)
    label: str = Field(..., min_length=1, max_length=255)
    required: bool = True
    expectedCategory: Literal[
        "identity", "address", "income", "education", "bank", "certificate", "other"
    ] = "other"


class ApplicationCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=255)
    portalUrl: Optional[str] = Field(default=None, max_length=500)
    status: Literal[
        "NOT_STARTED",
        "IN_PROGRESS",
        "WAITING_FOR_DOCUMENT",
        "READY_FOR_REVIEW",
        "SUBMITTED",
        "COMPLETED",
        "ABANDONED",
    ] = "NOT_STARTED"
    startedDate: Optional[dt.date] = None
    dueDate: Optional[dt.date] = None
    notes: Optional[str] = Field(default=None, max_length=4000)
    templateKey: Optional[str] = Field(default=None, max_length=64)
    requirements: Optional[list[RequirementInput]] = None


class ApplicationPatchRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=255)
    portalUrl: Optional[str] = Field(default=None, max_length=500)
    status: Optional[
        Literal[
            "NOT_STARTED",
            "IN_PROGRESS",
            "WAITING_FOR_DOCUMENT",
            "READY_FOR_REVIEW",
            "SUBMITTED",
            "COMPLETED",
            "ABANDONED",
        ]
    ] = None
    dueDate: Optional[dt.date] = None
    notes: Optional[str] = Field(default=None, max_length=4000)


class LinkDocumentRequest(BaseModel):
    requirementId: str = Field(..., min_length=1)
    documentId: str = Field(..., min_length=1)
    userConfirmed: bool = True


@router.get("/templates")
def get_application_templates(
    request: Request,
    _current_user: User = Depends(get_current_active_user),
):
    return success_response(
        request, {"templates": list(CURATED_CHECKLIST_TEMPLATES.values())}
    )


@router.get("")
def get_applications(
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return success_response(request, {"applications": list_applications(db, current_user)})


@router.post("", status_code=status.HTTP_201_CREATED)
def post_application(
    payload: ApplicationCreateRequest,
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    created = create_application(
        db,
        current_user,
        name=payload.name,
        portal_url=payload.portalUrl,
        status_value=payload.status,
        started_date=payload.startedDate,
        due_date=payload.dueDate,
        notes=payload.notes,
        template_key=payload.templateKey,
        requirements=[r.model_dump() for r in payload.requirements]
        if payload.requirements is not None
        else None,
    )
    return success_response(request, created, status_code=status.HTTP_201_CREATED)


@router.get("/{application_id}")
def get_application(
    application_id: str,
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return success_response(
        request, get_application_detail(db, current_user, application_id)
    )


@router.patch("/{application_id}")
def patch_application(
    application_id: str,
    payload: ApplicationPatchRequest,
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    updated = update_application(
        db,
        current_user,
        application_id,
        name=payload.name,
        portal_url=payload.portalUrl,
        status_value=payload.status,
        due_date=payload.dueDate,
        notes=payload.notes,
    )
    return success_response(request, updated)


@router.post("/{application_id}/requirements", status_code=status.HTTP_201_CREATED)
def post_requirement(
    application_id: str,
    payload: RequirementInput,
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    updated = add_requirement_to_application(
        db,
        current_user,
        application_id,
        requirement_key=payload.requirementKey,
        label=payload.label,
        expected_category=payload.expectedCategory,
        required=payload.required,
    )
    return success_response(request, updated, status_code=status.HTTP_201_CREATED)


@router.post("/{application_id}/documents")
def post_application_document_link(
    application_id: str,
    payload: LinkDocumentRequest,
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    updated = link_document_to_requirement(
        db,
        current_user,
        application_id,
        requirement_id=payload.requirementId,
        document_id=payload.documentId,
        user_confirmed=payload.userConfirmed,
    )
    return success_response(request, updated)


@router.delete("/{application_id}")
def remove_application(
    application_id: str,
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return success_response(request, delete_application(db, current_user, application_id))
