from pathlib import Path
from typing import Literal, Optional
from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, Query, Request, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.api.deps import bearer_scheme, get_current_active_user, resolve_user_and_session
from app.contracts import DOCUMENT_CATEGORIES
from app.core.envelope import ApiError, success_response
from app.core.rate_limit import rate_limit_upload
from app.core.security import verify_signed_document_token
from app.database.session import get_db
from app.models.document import Document, DocumentFieldValue, ProcessingJob
from app.models.user import User
from app.modules.documents.file_validation import validate_uploaded_file
from app.modules.documents.service import (
    add_manual_document_candidate,
    create_document_and_job,
    delete_owned_document,
    get_document_detail,
    get_document_extraction_payload,
    list_user_documents,
    review_extraction_fields,
    run_processing_job_in_background,
    update_document_metadata,
)
from app.modules.privacy.service import record_audit_event

router = APIRouter(prefix="/documents", tags=["Document Vault"])


class DocumentPatchRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    category: Optional[
        Literal["identity", "address", "income", "education", "bank", "certificate", "other"]
    ] = None


class ManualCandidateRequest(BaseModel):
    rawLabel: str = Field(..., min_length=1, max_length=255)
    value: str = Field(..., min_length=1, max_length=2000)
    canonicalKey: Optional[str] = Field(default=None, max_length=100)
    scope: Literal["GENERAL_PROFILE", "DOCUMENT_SPECIFIC"] = "DOCUMENT_SPECIFIC"
    page: Optional[int] = Field(default=1, ge=1, le=500)


class ExtractionReviewItem(BaseModel):
    fieldId: str = Field(..., min_length=1)
    reviewStatus: Literal[
        "PENDING_REVIEW", "APPROVED", "REJECTED", "DOCUMENT_ONLY", "EDITED"
    ]
    correctedValue: Optional[str] = Field(default=None, max_length=2000)
    canonicalKey: Optional[str] = Field(default=None, max_length=100)
    scope: Optional[Literal["GENERAL_PROFILE", "DOCUMENT_SPECIFIC"]] = None
    promoteToProfile: bool = False


class ExtractionReviewPatchRequest(BaseModel):
    items: list[ExtractionReviewItem] = Field(..., min_length=1, max_length=100)


@router.get("")
def list_documents(
    request: Request,
    search: Optional[str] = Query(default=None, max_length=120),
    category: Optional[str] = Query(default=None, max_length=40),
    doc_status: Optional[str] = Query(default=None, alias="status", max_length=40),
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    docs = list_user_documents(
        db, current_user, search=search, category=category, doc_status=doc_status
    )
    return success_response(request, {"documents": docs})


@router.post(
    "",
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(rate_limit_upload)],
)
@router.post(
    "/upload",
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(rate_limit_upload)],
)
async def upload_document(
    request: Request,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    title: Optional[str] = Form(default=None),
    category: str = Form(default="other"),
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    raw_bytes = await file.read()
    validated = validate_uploaded_file(
        filename=file.filename,
        declared_content_type=file.content_type,
        data=raw_bytes,
    )
    safe_cat = category if category in DOCUMENT_CATEGORIES else "other"
    doc, job, serialized = create_document_and_job(
        db,
        current_user,
        validated=validated,
        raw_bytes=raw_bytes,
        title=title,
        category=safe_cat,
    )
    background_tasks.add_task(
        run_processing_job_in_background, doc.id, job.id, current_user.id
    )
    return success_response(
        request,
        {
            "documentId": doc.id,
            "status": doc.status,
            "jobId": job.id,
            "jobStatus": job.status,
            "duplicateWarning": serialized["duplicateWarning"],
            "document": serialized,
        },
        status_code=status.HTTP_202_ACCEPTED,
    )


@router.get("/{document_id}")
def read_document(
    document_id: str,
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return success_response(request, get_document_detail(db, current_user, document_id))


@router.patch("/{document_id}")
def patch_document(
    document_id: str,
    payload: DocumentPatchRequest,
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    updated = update_document_metadata(
        db,
        current_user,
        document_id,
        title=payload.title,
        category=payload.category,
    )
    return success_response(request, updated)


@router.post("/{document_id}/reprocess", status_code=status.HTTP_202_ACCEPTED)
@router.post("/{document_id}/process", status_code=status.HTTP_202_ACCEPTED)
def reprocess_document(
    document_id: str,
    request: Request,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise ApiError(
            code="NOT_FOUND",
            message="Document not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    if doc.user_id != current_user.id:
        raise ApiError(
            code="FORBIDDEN",
            message="You do not have permission to reprocess this document.",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    job = ProcessingJob(
        user_id=current_user.id,
        document_id=doc.id,
        job_type="DOCUMENT_EXTRACTION",
        status="PENDING",
    )
    doc.status = "UPLOADED"
    db.add(job)
    db.commit()
    db.refresh(job)

    background_tasks.add_task(
        run_processing_job_in_background, doc.id, job.id, current_user.id
    )
    return success_response(
        request,
        {"documentId": doc.id, "jobId": job.id, "status": doc.status, "jobStatus": job.status},
        status_code=status.HTTP_202_ACCEPTED,
    )


@router.delete("/{document_id}")
def delete_document(
    document_id: str,
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return success_response(request, delete_owned_document(db, current_user, document_id))


@router.get("/{document_id}/content")
def serve_private_document_content(
    document_id: str,
    request: Request,
    token: Optional[str] = Query(default=None),
    download: bool = Query(default=False),
    credentials=Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise ApiError(
            code="NOT_FOUND",
            message="Document not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    authorized = False
    if token and verify_signed_document_token(token, doc.user_id, doc.id):
        authorized = True
    elif credentials and credentials.credentials:
        user, _ = resolve_user_and_session(credentials.credentials, db)
        if user.id != doc.user_id:
            raise ApiError(
                code="FORBIDDEN",
                message="You do not have permission to access this document.",
                status_code=status.HTTP_403_FORBIDDEN,
            )
        authorized = True

    if not authorized:
        raise ApiError(
            code="UNAUTHENTICATED",
            message="Valid signed access token or Bearer session required to view private document content.",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    file_path = Path(doc.storage_path)
    if not file_path.exists() or not file_path.is_file():
        raise ApiError(
            code="NOT_FOUND",
            message="Stored document binary could not be located.",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    record_audit_event(
        db,
        user_id=doc.user_id,
        event_type="DOCUMENT_ACCESSED",
        resource_type="document",
        resource_id=doc.id,
        metadata_safe={"accessMode": "signed_url" if token else "bearer"},
    )
    return FileResponse(
        path=str(file_path),
        media_type=doc.mime_type,
        filename=doc.original_filename,
        content_disposition_type="attachment" if download else "inline",
        headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
    )


@router.get("/{document_id}/extraction")
@router.get("/{document_id}/facts")
def read_document_extraction(
    document_id: str,
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    return success_response(
        request, get_document_extraction_payload(db, current_user, document_id)
    )


@router.post("/{document_id}/extraction/candidates", status_code=status.HTTP_201_CREATED)
def add_manual_candidate(
    document_id: str,
    payload: ManualCandidateRequest,
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    field = add_manual_document_candidate(
        db,
        current_user,
        document_id,
        raw_label=payload.rawLabel,
        value=payload.value,
        canonical_key=payload.canonicalKey,
        scope=payload.scope,
        page=payload.page,
    )
    return success_response(request, field, status_code=status.HTTP_201_CREATED)


@router.patch("/{document_id}/extraction/review")
def patch_extraction_review(
    document_id: str,
    payload: ExtractionReviewPatchRequest,
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    updated = review_extraction_fields(
        db,
        current_user,
        document_id,
        items=[item.model_dump() for item in payload.items],
    )
    return success_response(request, updated)


class FactUpdateRequest(BaseModel):
    correctedValue: Optional[str] = Field(default=None, max_length=2000)
    canonicalKey: Optional[str] = Field(default=None, max_length=100)
    scope: Optional[Literal["GENERAL_PROFILE", "DOCUMENT_SPECIFIC"]] = None


class FactApproveRequest(BaseModel):
    promoteToProfile: bool = False
    scope: Optional[Literal["GENERAL_PROFILE", "DOCUMENT_SPECIFIC"]] = None


facts_router = APIRouter(prefix="/facts", tags=["Extracted Facts"])


@facts_router.put("/{fact_id}")
def update_single_fact(
    fact_id: str,
    payload: FactUpdateRequest,
    request: Request,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    field = (
        db.query(DocumentFieldValue)
        .filter(DocumentFieldValue.id == fact_id, DocumentFieldValue.user_id == current_user.id)
        .first()
    )
    if not field:
        raise ApiError(
            code="NOT_FOUND",
            message="Extracted fact not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    updated = review_extraction_fields(
        db,
        current_user,
        field.document_id,
        items=[
            {
                "fieldId": fact_id,
                "reviewStatus": "EDITED",
                "correctedValue": payload.correctedValue,
                "canonicalKey": payload.canonicalKey,
                "scope": payload.scope,
                "promoteToProfile": False,
            }
        ],
    )
    return success_response(request, updated)


@facts_router.post("/{fact_id}/approve")
def approve_single_fact(
    fact_id: str,
    request: Request,
    payload: Optional[FactApproveRequest] = None,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    field = (
        db.query(DocumentFieldValue)
        .filter(DocumentFieldValue.id == fact_id, DocumentFieldValue.user_id == current_user.id)
        .first()
    )
    if not field:
        raise ApiError(
            code="NOT_FOUND",
            message="Extracted fact not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    promote = payload.promoteToProfile if payload else False
    scope = (payload.scope if payload else None) or (
        "GENERAL_PROFILE" if promote else "DOCUMENT_SPECIFIC"
    )
    updated = review_extraction_fields(
        db,
        current_user,
        field.document_id,
        items=[
            {
                "fieldId": fact_id,
                "reviewStatus": "APPROVED",
                "scope": scope,
                "promoteToProfile": promote,
            }
        ],
    )
    return success_response(request, updated)
