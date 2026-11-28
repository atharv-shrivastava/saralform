import datetime as dt
import shutil
from pathlib import Path
from typing import Any, Optional
from fastapi import status
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.envelope import ApiError
from app.core.security import iso_utc, utcnow, verify_password
from app.models import (
    Application,
    ApplicationDocument,
    ApplicationRequirement,
    AuditEvent,
    Document,
    DocumentExtraction,
    DocumentFieldValue,
    FieldConflict,
    ProcessingJob,
    ProfileFieldValue,
    ProfileValueAudit,
    User,
    UserProfile,
    UserSession,
)

FORBIDDEN_AUDIT_KEYS = {
    "rawvalue",
    "raw_value",
    "normalizedvalue",
    "normalized_value",
    "value",
    "value_json",
    "password",
    "password_hash",
    "token",
    "access_token",
    "raw_text",
    "document_text",
    "snippet",
    "aadhaar",
    "pan",
    "secret",
}

ALLOWED_CLIENT_AUDIT_EVENTS = {
    "EXTENSION_FORM_SCAN",
    "EXTENSION_FORM_FILL",
    "EXTENSION_PAIRING_COMPLETED",
    "DOCUMENT_PREVIEW_OPENED",
    "EXTENSION_SCAN",
    "EXTENSION_FILL_SAFE",
    "EXTENSION_FILL_REVIEW",
}


def sanitize_audit_metadata(metadata: Optional[dict[str, Any]]) -> dict[str, Any]:
    """Strip any keys that could contain raw extracted personal data or secrets."""
    if not metadata:
        return {}
    cleaned: dict[str, Any] = {}
    for key, val in metadata.items():
        lowered = str(key).strip().lower()
        if lowered in FORBIDDEN_AUDIT_KEYS:
            continue
        if isinstance(val, (str, int, float, bool)) or val is None:
            if isinstance(val, str):
                cleaned[key] = val[:160]
            else:
                cleaned[key] = val
    return cleaned


def record_audit_event(
    db: Session,
    *,
    user_id: str,
    event_type: str,
    resource_type: str,
    resource_id: Optional[str] = None,
    metadata_safe: Optional[dict[str, Any]] = None,
    commit: bool = True,
) -> AuditEvent:
    event = AuditEvent(
        user_id=user_id,
        event_type=event_type,
        resource_type=resource_type,
        resource_id=resource_id,
        metadata_safe=sanitize_audit_metadata(metadata_safe),
    )
    db.add(event)
    if commit:
        db.commit()
        db.refresh(event)
    else:
        db.flush()
    return event


def get_privacy_overview(db: Session, user: User, current_session_id: str) -> dict[str, Any]:
    sessions = (
        db.query(UserSession)
        .filter(UserSession.user_id == user.id)
        .order_by(UserSession.created_at.desc())
        .limit(25)
        .all()
    )
    events = (
        db.query(AuditEvent)
        .filter(AuditEvent.user_id == user.id)
        .order_by(AuditEvent.created_at.desc())
        .limit(50)
        .all()
    )

    serialized_sessions = [
        {
            "id": s.id,
            "clientType": s.client_type,
            "userAgent": s.user_agent or "Browser / API Client",
            "createdAt": iso_utc(s.created_at),
            "lastSeenAt": iso_utc(s.last_seen_at),
            "expiresAt": iso_utc(s.expires_at),
            "revokedAt": iso_utc(s.revoked_at),
            "isCurrent": s.id == current_session_id,
            "isActive": s.revoked_at is None and (s.expires_at.replace(tzinfo=dt.timezone.utc) if s.expires_at.tzinfo is None else s.expires_at) > utcnow(),
        }
        for s in sessions
    ]
    return {
        "permissions": [
            {
                "id": "vault_private_storage",
                "title": "Private Document Storage",
                "granted": True,
                "explanation": "Uploaded files are saved privately per user ID outside public web routes and viewed only via short-lived signed URLs.",
            },
            {
                "id": "extension_active_tab",
                "title": "Browser Extension Page Access (When Clicked)",
                "granted": True,
                "explanation": "When triggered by you, the extension inspects only eligible empty form field metadata (labels, names, placeholders, types) and never reads passwords, OTPs, CAPTCHAs, files, radio/checkbox groups, or browser history.",
            },
            {
                "id": "server_intelligence_boundary",
                "title": "Server-Side AI & OCR Boundary",
                "granted": True,
                "explanation": "AI provider keys remain exclusively on the backend server. Extracted values require explicit human review before reuse.",
            },
        ],
        "retentionPolicy": {
            "activeDeletion": "Deleting a document or account immediately removes database records and private file objects from active storage.",
            "backupCaveat": "Temporary infrastructure or database backups, where configured by the hosting environment, are not wiped instantaneously and age out per backup retention windows.",
            "complianceNotice": "Do not treat this MVP as legally certified until actual hosting, backup, and external AI vendor agreements are independently reviewed.",
        },
        "sessions": serialized_sessions,
        "activeSessions": [s for s in serialized_sessions if s["isActive"]],
        "auditEvents": [
            {
                "id": e.id,
                "eventType": e.event_type,
                "resourceType": e.resource_type,
                "resourceId": e.resource_id,
                "metadataSafe": e.metadata_safe or {},
                "createdAt": iso_utc(e.created_at),
            }
            for e in events
        ],
    }


def revoke_session(
    db: Session,
    user: User,
    target_session_id: str,
) -> dict[str, Any]:
    session = (
        db.query(UserSession)
        .filter(UserSession.id == target_session_id, UserSession.user_id == user.id)
        .first()
    )
    if not session:
        raise ApiError(
            code="NOT_FOUND",
            message="Session not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    if session.revoked_at is None:
        session.revoked_at = utcnow()
        record_audit_event(
            db,
            user_id=user.id,
            event_type="SESSION_REVOKED",
            resource_type="user_session",
            resource_id=session.id,
            metadata_safe={"clientType": session.client_type},
            commit=False,
        )
        db.commit()
        db.refresh(session)

    return {
        "sessionId": session.id,
        "revokedAt": iso_utc(session.revoked_at),
    }


def revoke_other_sessions(db: Session, user: User, current_session_id: str) -> dict[str, Any]:
    now = utcnow()
    others = (
        db.query(UserSession)
        .filter(
            UserSession.user_id == user.id,
            UserSession.id != current_session_id,
            UserSession.revoked_at.is_(None),
        )
        .all()
    )
    for sess in others:
        sess.revoked_at = now

    if others:
        record_audit_event(
            db,
            user_id=user.id,
            event_type="OTHER_SESSIONS_REVOKED",
            resource_type="user_session",
            resource_id=current_session_id,
            metadata_safe={"revokedCount": len(others)},
            commit=False,
        )
        db.commit()

    return {"revokedCount": len(others)}


def export_user_data(db: Session, user: User) -> dict[str, Any]:
    profile = db.query(UserProfile).filter(UserProfile.user_id == user.id).first()
    profile_values = (
        db.query(ProfileFieldValue).filter(ProfileFieldValue.user_id == user.id).all()
    )
    profile_audits = (
        db.query(ProfileValueAudit).filter(ProfileValueAudit.user_id == user.id).all()
    )
    conflicts = db.query(FieldConflict).filter(FieldConflict.user_id == user.id).all()
    documents = db.query(Document).filter(Document.user_id == user.id).all()
    doc_fields = (
        db.query(DocumentFieldValue).filter(DocumentFieldValue.user_id == user.id).all()
    )
    applications = db.query(Application).filter(Application.user_id == user.id).all()
    audit_events = (
        db.query(AuditEvent)
        .filter(AuditEvent.user_id == user.id)
        .order_by(AuditEvent.created_at.desc())
        .all()
    )

    record_audit_event(
        db,
        user_id=user.id,
        event_type="USER_DATA_EXPORTED",
        resource_type="user",
        resource_id=user.id,
        metadata_safe={"documentCount": len(documents), "applicationCount": len(applications)},
    )

    return {
        "exportedAt": iso_utc(utcnow()),
        "note": "JSON export of account metadata, profile fields, document extraction records, conflicts, applications, and audit history. Binary files can be downloaded individually from Document Vault.",
        "account": {
            "id": user.id,
            "email": user.email,
            "fullName": user.full_name,
            "phoneNumber": user.phone_number,
            "createdAt": iso_utc(user.created_at),
        },
        "generalProfile": {
            "fullName": profile.full_name if profile else None,
            "firstName": profile.first_name if profile else None,
            "middleName": profile.middle_name if profile else None,
            "lastName": profile.last_name if profile else None,
            "email": profile.email if profile else None,
            "phone": profile.phone if profile else None,
            "addressLine1": profile.address_line_1 if profile else None,
            "addressLine2": profile.address_line_2 if profile else None,
            "locality": profile.locality if profile else None,
            "city": profile.city if profile else None,
            "district": profile.district if profile else None,
            "state": profile.state if profile else None,
            "postalCode": profile.postal_code if profile else None,
            "country": profile.country if profile else None,
            "preferredLanguage": profile.preferred_language if profile else "en",
        },
        "profileFieldValues": [
            {
                "canonicalKey": pf.canonical_key,
                "value": pf.value_json,
                "displayValue": pf.display_value,
                "verificationStatus": pf.verification_status,
                "sourceType": pf.source_type,
                "sourceDocumentId": pf.source_document_id,
                "aliases": pf.aliases_json or [],
                "updatedAt": iso_utc(pf.updated_at),
            }
            for pf in profile_values
        ],
        "profileEditHistory": [
            {
                "canonicalKey": pa.canonical_key,
                "previousStatus": pa.previous_status,
                "newStatus": pa.new_status,
                "sourceType": pa.source_type,
                "changeReason": pa.change_reason,
                "createdAt": iso_utc(pa.created_at),
            }
            for pa in profile_audits
        ],
        "documents": [
            {
                "id": doc.id,
                "title": doc.title,
                "originalFilename": doc.original_filename,
                "category": doc.category,
                "mimeType": doc.mime_type,
                "sizeBytes": doc.size_bytes,
                "pageCount": doc.page_count,
                "checksum": doc.checksum,
                "status": doc.status,
                "createdAt": iso_utc(doc.created_at),
            }
            for doc in documents
        ],
        "documentFieldValues": [
            {
                "id": df.id,
                "documentId": df.document_id,
                "canonicalKey": df.canonical_key,
                "rawLabel": df.raw_label,
                "rawValue": df.raw_value,
                "normalizedValue": df.normalized_value,
                "confidence": df.confidence,
                "reviewStatus": df.review_status,
                "scope": df.scope,
            }
            for df in doc_fields
        ],
        "conflicts": [
            {
                "id": c.id,
                "canonicalKey": c.canonical_key,
                "currentValue": c.current_value,
                "incomingValue": c.incoming_value,
                "status": c.status,
                "resolutionAction": c.resolution_action,
                "resolvedAt": iso_utc(c.resolved_at),
            }
            for c in conflicts
        ],
        "applications": [
            {
                "id": app.id,
                "name": app.name,
                "portalUrl": app.portal_url,
                "status": app.status,
                "startedDate": app.started_date.isoformat(),
                "dueDate": app.due_date.isoformat() if app.due_date else None,
                "notes": app.notes,
            }
            for app in applications
        ],
        "auditEvents": [
            {
                "id": e.id,
                "eventType": e.event_type,
                "resourceType": e.resource_type,
                "resourceId": e.resource_id,
                "metadataSafe": e.metadata_safe or {},
                "createdAt": iso_utc(e.created_at),
            }
            for e in audit_events
        ],
    }


def delete_user_account(
    db: Session,
    user: User,
    *,
    confirmation_text: str,
    password: str,
) -> dict[str, Any]:
    if confirmation_text.strip().upper() != "DELETE":
        raise ApiError(
            code="VALIDATION_ERROR",
            message='Please type "DELETE" to confirm account deletion.',
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    if not verify_password(password, user.password_hash):
        raise ApiError(
            code="FORBIDDEN",
            message="Incorrect password. Account deletion cancelled.",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    user_id = user.id
    documents = db.query(Document).filter(Document.user_id == user_id).all()
    deleted_files = 0
    for doc in documents:
        file_path = Path(doc.storage_path)
        if file_path.exists() and file_path.is_file():
            try:
                file_path.unlink()
                deleted_files += 1
            except OSError:
                pass

    user_upload_dir = Path(settings.UPLOAD_DIR) / user_id
    if user_upload_dir.exists() and user_upload_dir.is_dir():
        shutil.rmtree(user_upload_dir, ignore_errors=True)

    # Explicit ordered delete for SQLite/PostgreSQL consistency
    db.query(FieldConflict).filter(FieldConflict.user_id == user_id).delete(synchronize_session=False)
    db.query(ProfileValueAudit).filter(ProfileValueAudit.user_id == user_id).delete(synchronize_session=False)
    db.query(ProfileFieldValue).filter(ProfileFieldValue.user_id == user_id).delete(synchronize_session=False)
    db.query(DocumentFieldValue).filter(DocumentFieldValue.user_id == user_id).delete(synchronize_session=False)
    doc_ids = [d.id for d in documents]
    if doc_ids:
        db.query(DocumentExtraction).filter(DocumentExtraction.document_id.in_(doc_ids)).delete(
            synchronize_session=False
        )
    db.query(ProcessingJob).filter(ProcessingJob.user_id == user_id).delete(synchronize_session=False)
    db.query(Document).filter(Document.user_id == user_id).delete(synchronize_session=False)
    app_ids = [a.id for a in db.query(Application).filter(Application.user_id == user_id).all()]
    if app_ids:
        db.query(ApplicationDocument).filter(ApplicationDocument.application_id.in_(app_ids)).delete(
            synchronize_session=False
        )
        db.query(ApplicationRequirement).filter(ApplicationRequirement.application_id.in_(app_ids)).delete(
            synchronize_session=False
        )
    db.query(Application).filter(Application.user_id == user_id).delete(synchronize_session=False)
    db.query(AuditEvent).filter(AuditEvent.user_id == user_id).delete(synchronize_session=False)
    db.query(UserSession).filter(UserSession.user_id == user_id).delete(synchronize_session=False)
    db.expire(user, ["profile", "sessions"])
    db.query(UserProfile).filter(UserProfile.user_id == user_id).delete(synchronize_session=False)
    db.delete(user)
    db.commit()

    return {
        "deleted": True,
        "deletedDocuments": len(documents),
        "deletedFilesFromActiveStorage": deleted_files,
        "retentionNotice": "Your account, profile, documents, extracted facts, jobs, and active storage objects have been deleted. Temporary encrypted backups (if maintained by hosting infrastructure) expire automatically per retention schedule.",
    }
