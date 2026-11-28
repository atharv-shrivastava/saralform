from typing import Any, Literal, Optional
from fastapi import APIRouter, Depends, Request, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session
from app.api.deps import get_current_active_user
from app.contracts import ALLOWED_INPUT_TYPES, EXCLUDED_INPUT_TYPES
from app.core.envelope import ApiError, success_response
from app.core.rate_limit import rate_limit_intelligence
from app.database.session import get_db
from app.models.user import User
from app.modules.intelligence.registry import get_intelligence_service
from app.modules.privacy.service import record_audit_event

router = APIRouter(prefix="/intelligence", tags=["Intelligence Contract"])


class FormPageDescriptor(BaseModel):
    origin: str = Field(..., min_length=4, max_length=500)
    title: str = Field(default="", max_length=300)


class FormFieldOption(BaseModel):
    label: str = Field(..., max_length=200)
    value: str = Field(..., max_length=200)


class FormFieldCandidateRequest(BaseModel):
    candidateId: str = Field(..., min_length=1, max_length=100)
    label: Optional[str] = Field(default=None, max_length=300)
    name: Optional[str] = Field(default=None, max_length=200)
    id: Optional[str] = Field(default=None, max_length=200)
    placeholder: Optional[str] = Field(default=None, max_length=300)
    inputType: str = Field(..., min_length=1, max_length=40)
    autocomplete: Optional[str] = Field(default=None, max_length=100)
    required: bool = False
    associatedLabel: Optional[str] = Field(default=None, max_length=300)
    sectionHeading: Optional[str] = Field(default=None, max_length=300)
    options: list[FormFieldOption] = Field(default_factory=list, max_length=200)

    @field_validator("inputType")
    @classmethod
    def check_allowed_input_type(cls, value: str) -> str:
        normalized = value.strip().lower()
        if normalized in EXCLUDED_INPUT_TYPES or normalized not in ALLOWED_INPUT_TYPES:
            raise ApiError(
                code="UNSUPPORTED_PAGE_CONTEXT",
                message=f"Unsupported or excluded control type '{value}'. Sensitive, radio, checkbox, file, hidden, and submit controls are excluded.",
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            )
        return normalized


class FormMappingRequest(BaseModel):
    page: FormPageDescriptor
    fields: list[FormFieldCandidateRequest] = Field(..., min_length=1, max_length=200)


@router.post("/form-map", dependencies=[Depends(rate_limit_intelligence)])
def map_form_fields(
    payload: FormMappingRequest,
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """
    Workstream 2 mounting endpoint (/api/v1/intelligence/form-map).
    Validates eligible candidate controls and delegates to the registered IntelligenceService.
    """
    service = get_intelligence_service(db)
    result = service.map_form_fields(
        user_id=current_user.id,
        page=payload.page.model_dump(),
        fields=[field.model_dump() for field in payload.fields],
    )
    # The browser extension's fill instructions are string-based. Normalize safe
    # scalar profile values here so both Python and TypeScript providers return
    # the same public API shape.
    if isinstance(result, dict) and isinstance(result.get("mappings"), list):
        for mapping in result["mappings"]:
            if not isinstance(mapping, dict) or mapping.get("value") is None:
                continue
            value = mapping["value"]
            mapping["value"] = str(value).lower() if isinstance(value, bool) else str(value)
    record_audit_event(
        db,
        user_id=current_user.id,
        event_type="FORM_MAP_REQUESTED",
        resource_type="intelligence_form_map",
        resource_id=None,
        metadata_safe={
            "pageOrigin": payload.page.origin[:120],
            "fieldCount": len(payload.fields),
        },
    )
    return success_response(request, result)
