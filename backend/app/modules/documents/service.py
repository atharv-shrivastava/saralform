import json
from pathlib import Path
from typing import Any, Optional
from fastapi import status
from sqlalchemy import or_
from sqlalchemy.orm import Session
from app.contracts import (
    CANONICAL_FIELD_KEYS,
    CANONICAL_FIELD_MAP,
    DATA_SCOPES,
    DOCUMENT_CATEGORIES,
    EXTRACTION_REVIEW_STATUSES,
)
from app.core.config import settings
from app.core.envelope import ApiError
from app.core.security import create_signed_document_token, iso_utc, utcnow
from app.database.session import get_background_session
from app.models.document import (
    Document,
    DocumentExtraction,
    DocumentFieldValue,
    ProcessingJob,
)
from app.models.profile import FieldConflict, ProfileFieldValue, ProfileValueAudit
from app.models.user import User
from app.modules.documents.file_validation import ValidatedFile, sanitize_filename
from app.modules.intelligence.contracts import LocalDocumentStorageReader
from app.modules.intelligence.registry import get_intelligence_service
from app.modules.privacy.service import record_audit_event


def _serialize_document(
    db: Session,
    doc: Document,
    *,
    include_preview: bool = False,
) -> dict[str, Any]:
    latest_job = (
        db.query(ProcessingJob)
        .filter(ProcessingJob.document_id == doc.id)
        .order_by(ProcessingJob.created_at.desc())
        .first()
    )
    fields = (
        db.query(DocumentFieldValue)
        .filter(DocumentFieldValue.document_id == doc.id)
        .all()
    )
    pending_count = sum(1 for f in fields if f.review_status == "PENDING_REVIEW")

    payload: dict[str, Any] = {
        "id": doc.id,
        "title": doc.title,
        "originalFilename": doc.original_filename,
        "category": doc.category,
        "mimeType": doc.mime_type,
        "sizeBytes": doc.size_bytes,
        "pageCount": doc.page_count,
        "checksum": doc.checksum,
        "status": doc.status,
        "duplicateWarning": doc.duplicate_of_document_id is not None,
        "duplicateOfDocumentId": doc.duplicate_of_document_id,
        "createdAt": iso_utc(doc.created_at),
        "updatedAt": iso_utc(doc.updated_at),
        "latestJobStatus": latest_job.status if latest_job else None,
        "latestJobErrorCode": latest_job.error_code if latest_job else None,
        "latestJobErrorMessage": latest_job.error_message if latest_job else None,
        "candidateCount": len(fields),
        "pendingReviewCount": pending_count,
    }

    if include_preview:
        signed_token, expires_at = create_signed_document_token(
            user_id=doc.user_id, document_id=doc.id
        )
        payload["previewUrl"] = (
            f"{settings.API_V1_STR}/documents/{doc.id}/content?token={signed_token}"
        )
        payload["previewExpiresAt"] = iso_utc(expires_at)

    return payload


def _serialize_extraction_field(df: DocumentFieldValue) -> dict[str, Any]:
    return {
        "id": df.id,
        "documentId": df.document_id,
        "extractionId": df.extraction_id,
        "canonicalKey": df.canonical_key,
        "rawLabel": df.raw_label,
        "rawValue": df.raw_value,
        "normalizedValue": df.normalized_value,
        "confidence": df.confidence,
        "evidence": df.evidence_ref or {},
        "pageOrLocation": df.page_or_location,
        "reviewStatus": df.review_status,
        "scope": df.scope,
        "promotedAt": iso_utc(df.promoted_at),
        "updatedAt": iso_utc(df.updated_at),
    }


def create_document_and_job(
    db: Session,
    user: User,
    *,
    validated: ValidatedFile,
    raw_bytes: bytes,
    title: Optional[str],
    category: str,
) -> tuple[Document, ProcessingJob, dict[str, Any]]:
    safe_category = category if category in DOCUMENT_CATEGORIES else "other"
    existing_dup = (
        db.query(Document)
        .filter(Document.user_id == user.id, Document.checksum == validated.checksum)
        .first()
    )

    doc_title = (title or Path(validated.sanitized_filename).stem).strip()[:200] or "Untitled Document"
    doc = Document(
        user_id=user.id,
        title=doc_title,
        original_filename=validated.sanitized_filename,
        category=safe_category,
        mime_type=validated.mime_type,
        storage_path="",
        size_bytes=validated.size_bytes,
        page_count=validated.page_count,
        checksum=validated.checksum,
        duplicate_of_document_id=existing_dup.id if existing_dup else None,
        status="UPLOADED",
    )
    db.add(doc)
    db.flush()

    target_dir = Path(settings.UPLOAD_DIR) / user.id / doc.id
    target_dir.mkdir(parents=True, exist_ok=True)
    target_path = target_dir / sanitize_filename(validated.sanitized_filename)
    target_path.write_bytes(raw_bytes)
    doc.storage_path = str(target_path.resolve())

    job = ProcessingJob(
        user_id=user.id,
        document_id=doc.id,
        job_type="DOCUMENT_EXTRACTION",
        status="PENDING",
        attempts=0,
    )
    db.add(job)

    record_audit_event(
        db,
        user_id=user.id,
        event_type="DOCUMENT_UPLOADED",
        resource_type="document",
        resource_id=doc.id,
        metadata_safe={
            "category": safe_category,
            "mimeType": validated.mime_type,
            "sizeBytes": validated.size_bytes,
            "duplicateDetected": existing_dup is not None,
        },
        commit=False,
    )
    db.commit()
    db.refresh(doc)
    db.refresh(job)

    return doc, job, _serialize_document(db, doc, include_preview=True)


def execute_processing_job(
    db: Session,
    *,
    document_id: str,
    job_id: str,
    user_id: str,
) -> None:
    """Execute document extraction via IntelligenceService interface idempotently."""
    job = db.query(ProcessingJob).filter(ProcessingJob.id == job_id, ProcessingJob.user_id == user_id).first()
    doc = db.query(Document).filter(Document.id == document_id, Document.user_id == user_id).first()
    if not job or not doc:
        return
    if job.status == "SUCCEEDED":
        return

    job.status = "RUNNING"
    job.attempts += 1
    doc.status = "PROCESSING"
    db.commit()

    try:
        storage_reader = LocalDocumentStorageReader(db)
        owned_doc = storage_reader.get_owned_document_for_processing(user_id, doc.id)
        intelligence = get_intelligence_service(db)
        result = intelligence.extract_document(
            user_id=user_id,
            document_id=owned_doc.documentId,
            mime_type=owned_doc.mimeType,
            private_read_url=owned_doc.privateReadUrl,
            storage_path=owned_doc.storagePath,
        )

        extraction = DocumentExtraction(
            document_id=doc.id,
            provider=result.provider,
            model=result.model,
            language=result.language,
            suggested_category=result.suggestedCategory,
            status=result.status,
            raw_text_ref=result.rawTextRef,
            error_code=result.errorCode,
            error_message=result.errorMessage,
        )
        db.add(extraction)
        db.flush()

        # Idempotent candidate insertion: remove prior unreviewed pending candidates for this document
        # while preserving previously approved/edited/rejected human decisions!
        db.query(DocumentFieldValue).filter(
            DocumentFieldValue.document_id == doc.id,
            DocumentFieldValue.review_status == "PENDING_REVIEW",
        ).delete(synchronize_session=False)

        for candidate in result.fields:
            key = candidate.canonicalKey if candidate.canonicalKey in CANONICAL_FIELD_KEYS else None
            default_scope = (
                CANONICAL_FIELD_MAP[key]["defaultScope"]
                if key
                else "DOCUMENT_SPECIFIC"
            )
            scope = candidate.scope if candidate.scope in DATA_SCOPES else default_scope
            val = candidate.normalizedValue if candidate.normalizedValue is not None else candidate.rawValue
            page_or_loc = None
            if candidate.evidence:
                if candidate.evidence.get("page") is not None:
                    page_or_loc = f"page:{candidate.evidence['page']}"
                elif candidate.evidence.get("sheet"):
                    page_or_loc = f"sheet:{candidate.evidence['sheet']}:{candidate.evidence.get('cell', '')}"

            df = DocumentFieldValue(
                extraction_id=extraction.id,
                document_id=doc.id,
                user_id=user_id,
                canonical_key=key,
                raw_label=candidate.rawLabel[:255],
                raw_value=candidate.rawValue,
                normalized_value=candidate.normalizedValue,
                confidence=float(candidate.confidence),
                evidence_ref=candidate.evidence or {},
                page_or_location=page_or_loc,
                review_status="PENDING_REVIEW",
                scope=scope,
            )
            db.add(df)

            # Conflict check: if canonical key matches a verified General Profile value with a different value,
            # flag an explicit conflict instead of ever overwriting silently!
            if key and val is not None and str(val).strip():
                existing_pf = (
                    db.query(ProfileFieldValue)
                    .filter(
                        ProfileFieldValue.user_id == user_id,
                        ProfileFieldValue.canonical_key == key,
                        ProfileFieldValue.verification_status.in_(
                            ["USER_VERIFIED", "DOCUMENT_VERIFIED"]
                        ),
                    )
                    .first()
                )
                if existing_pf and existing_pf.value_json is not None:
                    existing_str = str(existing_pf.value_json).strip()
                    incoming_str = str(val).strip()
                    if existing_str and incoming_str and existing_str.lower() != incoming_str.lower():
                        existing_conflict = (
                            db.query(FieldConflict)
                            .filter(
                                FieldConflict.user_id == user_id,
                                FieldConflict.canonical_key == key,
                                FieldConflict.status == "OPEN",
                                FieldConflict.incoming_value == incoming_str,
                            )
                            .first()
                        )
                        if not existing_conflict:
                            db.add(
                                FieldConflict(
                                    user_id=user_id,
                                    canonical_key=key,
                                    current_value=existing_str,
                                    current_source_type=existing_pf.source_type,
                                    current_source_document_id=existing_pf.source_document_id,
                                    current_source_label=existing_pf.source_label,
                                    current_verification_status=existing_pf.verification_status,
                                    incoming_value=incoming_str,
                                    incoming_source_document_id=doc.id,
                                    incoming_source_label=f"From {doc.title}",
                                    incoming_extraction_id=extraction.id,
                                    incoming_extracted_at=utcnow(),
                                    status="OPEN",
                                )
                            )

        doc.status = result.status
        job.status = "FAILED" if result.status == "FAILED" else "SUCCEEDED"
        job.error_code = result.errorCode
        job.error_message = result.errorMessage
        job.completed_at = utcnow()
        db.commit()
    except Exception as exc:
        db.rollback()
        failed_job = db.query(ProcessingJob).filter(ProcessingJob.id == job_id).first()
        failed_doc = db.query(Document).filter(Document.id == document_id).first()
        if failed_job:
            failed_job.status = "FAILED"
            failed_job.error_code = "INTERNAL_ERROR"
            failed_job.error_message = str(exc)[:300]
            failed_job.completed_at = utcnow()
        if failed_doc:
            failed_doc.status = "FAILED"
        db.commit()


def run_processing_job_in_background(document_id: str, job_id: str, user_id: str) -> None:
    with get_background_session() as bg_db:
        execute_processing_job(
            bg_db, document_id=document_id, job_id=job_id, user_id=user_id
        )


def list_user_documents(
    db: Session,
    user: User,
    *,
    search: Optional[str] = None,
    category: Optional[str] = None,
    doc_status: Optional[str] = None,
) -> list[dict[str, Any]]:
    query = db.query(Document).filter(Document.user_id == user.id)
    if category and category in DOCUMENT_CATEGORIES:
        query = query.filter(Document.category == category)
    if doc_status:
        query = query.filter(Document.status == doc_status)
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(Document.title.ilike(term), Document.original_filename.ilike(term))
        )
    docs = query.order_by(Document.created_at.desc()).all()
    return [_serialize_document(db, d) for d in docs]


def get_owned_document(db: Session, user_id: str, document_id: str) -> Document:
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise ApiError(
            code="NOT_FOUND",
            message="Document not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    if doc.user_id != user_id:
        raise ApiError(
            code="FORBIDDEN",
            message="You do not have permission to access this document.",
            status_code=status.HTTP_403_FORBIDDEN,
        )
    return doc


def get_document_detail(db: Session, user: User, document_id: str) -> dict[str, Any]:
    doc = get_owned_document(db, user.id, document_id)
    data = _serialize_document(db, doc, include_preview=True)
    jobs = (
        db.query(ProcessingJob)
        .filter(ProcessingJob.document_id == doc.id)
        .order_by(ProcessingJob.created_at.desc())
        .all()
    )
    data["jobs"] = [
        {
            "id": j.id,
            "jobType": j.job_type,
            "status": j.status,
            "attempts": j.attempts,
            "errorCode": j.error_code,
            "errorMessage": j.error_message,
            "createdAt": iso_utc(j.created_at),
            "completedAt": iso_utc(j.completed_at),
        }
        for j in jobs
    ]
    return data


def update_document_metadata(
    db: Session,
    user: User,
    document_id: str,
    *,
    title: Optional[str],
    category: Optional[str],
) -> dict[str, Any]:
    doc = get_owned_document(db, user.id, document_id)
    if title is not None and title.strip():
        doc.title = title.strip()[:200]
    if category is not None and category in DOCUMENT_CATEGORIES:
        doc.category = category
    record_audit_event(
        db,
        user_id=user.id,
        event_type="DOCUMENT_UPDATED",
        resource_type="document",
        resource_id=doc.id,
        metadata_safe={"category": doc.category},
        commit=False,
    )
    db.commit()
    db.refresh(doc)
    return _serialize_document(db, doc, include_preview=True)


def delete_owned_document(db: Session, user: User, document_id: str) -> dict[str, Any]:
    doc = get_owned_document(db, user.id, document_id)
    file_path = Path(doc.storage_path)
    removed_file = False
    if file_path.exists() and file_path.is_file():
        try:
            file_path.unlink()
            removed_file = True
        except OSError:
            pass
    doc_dir = file_path.parent
    if doc_dir.exists() and doc_dir.is_dir() and not any(doc_dir.iterdir()):
        try:
            doc_dir.rmdir()
        except OSError:
            pass

    db.delete(doc)
    record_audit_event(
        db,
        user_id=user.id,
        event_type="DOCUMENT_DELETED",
        resource_type="document",
        resource_id=document_id,
        metadata_safe={"fileRemoved": removed_file},
        commit=False,
    )
    db.commit()
    return {
        "deleted": True,
        "documentId": document_id,
        "fileRemovedFromActiveStorage": removed_file,
    }


def get_document_extraction_payload(
    db: Session, user: User, document_id: str
) -> dict[str, Any]:
    doc = get_owned_document(db, user.id, document_id)
    extraction = (
        db.query(DocumentExtraction)
        .filter(DocumentExtraction.document_id == doc.id)
        .order_by(DocumentExtraction.extracted_at.desc())
        .first()
    )
    fields = (
        db.query(DocumentFieldValue)
        .filter(DocumentFieldValue.document_id == doc.id)
        .order_by(DocumentFieldValue.created_at.asc())
        .all()
    )
    open_conflicts = (
        db.query(FieldConflict)
        .filter(
            FieldConflict.user_id == user.id,
            FieldConflict.incoming_source_document_id == doc.id,
            FieldConflict.status == "OPEN",
        )
        .all()
    )

    extraction_payload = None
    if extraction:
        raw_meta: dict[str, Any] = {}
        if extraction.raw_text_ref:
            try:
                parsed = json.loads(extraction.raw_text_ref)
                if isinstance(parsed, dict):
                    raw_meta = parsed
            except (ValueError, TypeError):
                raw_meta = {}
        extraction_payload = {
            "id": extraction.id,
            "provider": extraction.provider,
            "model": extraction.model,
            "language": extraction.language,
            "suggestedCategory": extraction.suggested_category,
            "status": extraction.status,
            "errorCode": extraction.error_code,
            "errorMessage": extraction.error_message,
            "extractedAt": iso_utc(extraction.extracted_at),
            "quality": raw_meta.get("quality"),
            "warnings": raw_meta.get("warnings", []),
            "textPreview": raw_meta.get("textPreview"),
        }

    return {
        "document": _serialize_document(db, doc, include_preview=True),
        "extraction": extraction_payload,
        "fields": [_serialize_extraction_field(f) for f in fields],
        "openConflictsCount": len(open_conflicts),
    }


def add_manual_document_candidate(
    db: Session,
    user: User,
    document_id: str,
    *,
    raw_label: str,
    value: str,
    canonical_key: Optional[str],
    scope: str,
    page: Optional[int] = None,
) -> dict[str, Any]:
    doc = get_owned_document(db, user.id, document_id)
    if canonical_key and canonical_key not in CANONICAL_FIELD_KEYS:
        raise ApiError(
            code="VALIDATION_ERROR",
            message=f"Unknown canonical key: '{canonical_key}'.",
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        )

    extraction = (
        db.query(DocumentExtraction)
        .filter(DocumentExtraction.document_id == doc.id)
        .order_by(DocumentExtraction.extracted_at.desc())
        .first()
    )
    if not extraction:
        extraction = DocumentExtraction(
            document_id=doc.id,
            provider="manual-entry",
            model=None,
            language="en",
            status="REVIEW_REQUIRED",
        )
        db.add(extraction)
        db.flush()

    valid_scope = scope if scope in DATA_SCOPES else "DOCUMENT_SPECIFIC"
    df = DocumentFieldValue(
        extraction_id=extraction.id,
        document_id=doc.id,
        user_id=user.id,
        canonical_key=canonical_key,
        raw_label=raw_label.strip()[:255],
        raw_value=value.strip(),
        normalized_value=value.strip(),
        confidence=1.0,
        evidence_ref={"page": page or 1, "snippet": f"Manually entered from {doc.title}"},
        page_or_location=f"page:{page or 1}",
        review_status="PENDING_REVIEW",
        scope=valid_scope,
    )
    db.add(df)
    if doc.status in ("UPLOADED", "FAILED"):
        doc.status = "REVIEW_REQUIRED"

    record_audit_event(
        db,
        user_id=user.id,
        event_type="MANUAL_EXTRACTION_FIELD_ADDED",
        resource_type="document",
        resource_id=doc.id,
        metadata_safe={"canonicalKey": canonical_key or "custom", "scope": valid_scope},
        commit=False,
    )
    db.commit()
    db.refresh(df)
    return _serialize_extraction_field(df)


def review_extraction_fields(
    db: Session,
    user: User,
    document_id: str,
    *,
    items: list[dict[str, Any]],
) -> dict[str, Any]:
    doc = get_owned_document(db, user.id, document_id)
    conflicts_created: list[dict[str, Any]] = []
    promoted_keys: list[str] = []

    for item in items:
        field_id = item["fieldId"]
        review_status = item["reviewStatus"]
        if review_status not in EXTRACTION_REVIEW_STATUSES:
            raise ApiError(
                code="VALIDATION_ERROR",
                message=f"Invalid review status: '{review_status}'.",
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            )

        df = (
            db.query(DocumentFieldValue)
            .filter(
                DocumentFieldValue.id == field_id,
                DocumentFieldValue.document_id == doc.id,
                DocumentFieldValue.user_id == user.id,
            )
            .first()
        )
        if not df:
            raise ApiError(
                code="NOT_FOUND",
                message=f"Extracted field '{field_id}' not found on this document.",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        if "canonicalKey" in item and item["canonicalKey"] is not None:
            if item["canonicalKey"] not in CANONICAL_FIELD_KEYS:
                raise ApiError(
                    code="VALIDATION_ERROR",
                    message=f"Unknown canonical key: '{item['canonicalKey']}'.",
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                )
            df.canonical_key = item["canonicalKey"]

        if item.get("correctedValue") is not None:
            cleaned = str(item["correctedValue"]).strip()
            df.normalized_value = cleaned
            if review_status == "PENDING_REVIEW":
                review_status = "EDITED"

        if item.get("scope") in DATA_SCOPES:
            df.scope = item["scope"]

        df.review_status = review_status

        if item.get("promoteToProfile"):
            if not df.canonical_key:
                raise ApiError(
                    code="VALIDATION_ERROR",
                    message="Custom fields without an approved canonical key cannot be promoted to General Profile.",
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                )
            if review_status == "REJECTED":
                raise ApiError(
                    code="VALIDATION_ERROR",
                    message="Rejected fields cannot be promoted to General Profile.",
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                )
            promote_value = df.normalized_value if df.normalized_value is not None else df.raw_value
            if promote_value is None or not str(promote_value).strip():
                raise ApiError(
                    code="VALIDATION_ERROR",
                    message="Empty field values cannot be promoted to General Profile.",
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                )

            incoming_str = str(promote_value).strip()
            existing_pf = (
                db.query(ProfileFieldValue)
                .filter(
                    ProfileFieldValue.user_id == user.id,
                    ProfileFieldValue.canonical_key == df.canonical_key,
                )
                .first()
            )
            if (
                existing_pf
                and existing_pf.verification_status in ("USER_VERIFIED", "DOCUMENT_VERIFIED")
                and existing_pf.value_json is not None
                and str(existing_pf.value_json).strip()
                and str(existing_pf.value_json).strip().lower() != incoming_str.lower()
            ):
                conflict = FieldConflict(
                    user_id=user.id,
                    canonical_key=df.canonical_key,
                    current_value=str(existing_pf.value_json).strip(),
                    current_source_type=existing_pf.source_type,
                    current_source_document_id=existing_pf.source_document_id,
                    current_source_label=existing_pf.source_label,
                    current_verification_status=existing_pf.verification_status,
                    incoming_value=incoming_str,
                    incoming_source_document_id=doc.id,
                    incoming_source_label=f"From {doc.title}",
                    incoming_extraction_id=df.extraction_id,
                    incoming_extracted_at=utcnow(),
                    status="OPEN",
                )
                db.add(conflict)
                db.flush()
                conflicts_created.append(
                    {"id": conflict.id, "canonicalKey": df.canonical_key}
                )
            else:
                prev_val = existing_pf.value_json if existing_pf else None
                prev_status = existing_pf.verification_status if existing_pf else None
                if existing_pf is None:
                    existing_pf = ProfileFieldValue(
                        user_id=user.id,
                        canonical_key=df.canonical_key,
                        value_json=incoming_str,
                        display_value=incoming_str,
                        verification_status="DOCUMENT_VERIFIED",
                        source_type="DOCUMENT_EXTRACTED",
                        source_document_id=doc.id,
                        source_label=f"From {doc.title}",
                        aliases_json=list(
                            CANONICAL_FIELD_MAP[df.canonical_key]["aliases"]
                        ),
                    )
                    db.add(existing_pf)
                else:
                    existing_pf.value_json = incoming_str
                    existing_pf.display_value = incoming_str
                    existing_pf.verification_status = "DOCUMENT_VERIFIED"
                    existing_pf.source_type = "DOCUMENT_EXTRACTED"
                    existing_pf.source_document_id = doc.id
                    existing_pf.source_label = f"From {doc.title}"

                db.add(
                    ProfileValueAudit(
                        user_id=user.id,
                        canonical_key=df.canonical_key,
                        previous_value_json=prev_val,
                        new_value_json=incoming_str,
                        previous_status=prev_status,
                        new_status="DOCUMENT_VERIFIED",
                        source_type="DOCUMENT_EXTRACTED",
                        source_document_id=doc.id,
                        change_reason=f"Promoted from document {doc.id}",
                    )
                )
                df.scope = "GENERAL_PROFILE"
                df.promoted_at = utcnow()
                if df.review_status == "PENDING_REVIEW":
                    df.review_status = "APPROVED"
                promoted_keys.append(df.canonical_key)

    # Recompute document review completion status
    remaining_pending = (
        db.query(DocumentFieldValue)
        .filter(
            DocumentFieldValue.document_id == doc.id,
            DocumentFieldValue.review_status == "PENDING_REVIEW",
        )
        .count()
    )
    total_fields = (
        db.query(DocumentFieldValue)
        .filter(DocumentFieldValue.document_id == doc.id)
        .count()
    )
    if total_fields > 0 and remaining_pending == 0:
        doc.status = "COMPLETED"
    elif total_fields > 0:
        doc.status = "REVIEW_REQUIRED"

    record_audit_event(
        db,
        user_id=user.id,
        event_type="EXTRACTION_REVIEWED",
        resource_type="document",
        resource_id=doc.id,
        metadata_safe={
            "reviewedCount": len(items),
            "promotedCount": len(promoted_keys),
            "conflictsCreated": len(conflicts_created),
        },
        commit=False,
    )
    db.commit()

    payload = get_document_extraction_payload(db, user, doc.id)
    payload["conflictsCreated"] = conflicts_created
    payload["promotedKeys"] = promoted_keys
    return payload
