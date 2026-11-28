from typing import Any, Optional
from fastapi import status
from sqlalchemy.orm import Session
from app.contracts import (
    CANONICAL_FIELD_KEYS,
    CANONICAL_FIELD_MAP,
    CANONICAL_FIELDS,
    DEFAULT_MAX_FILE_SIZE_MB,
    DEFAULT_MAX_PDF_PAGES,
    ALLOWED_MIME_TYPES,
    VERIFICATION_STATUSES,
)
from app.core.config import settings
from app.core.envelope import ApiError
from app.core.security import iso_utc, utcnow
from app.models.application import Application, ApplicationRequirement
from app.models.document import Document, DocumentFieldValue
from app.models.profile import (
    FieldConflict,
    ProfileFieldValue,
    ProfileValueAudit,
    UserProfile,
)
from app.models.user import User
from app.modules.privacy.service import record_audit_event

GENERAL_PROFILE_CANONICAL_KEYS = [
    f["key"] for f in CANONICAL_FIELDS if f["defaultScope"] == "GENERAL_PROFILE"
]

PROFILE_COLUMN_KEYS = {
    "full_name",
    "first_name",
    "middle_name",
    "last_name",
    "email",
    "phone",
    "address_line_1",
    "address_line_2",
    "locality",
    "city",
    "district",
    "state",
    "postal_code",
    "country",
}


def _compute_completeness(fields: list[ProfileFieldValue]) -> tuple[int, int, int]:
    total = len(GENERAL_PROFILE_CANONICAL_KEYS)
    by_key = {f.canonical_key: f for f in fields if f.canonical_key in GENERAL_PROFILE_CANONICAL_KEYS}
    filled = sum(
        1
        for k, f in by_key.items()
        if f.value_json is not None and str(f.value_json).strip() != ""
    )
    verified = sum(
        1
        for k, f in by_key.items()
        if f.verification_status in ("USER_VERIFIED", "DOCUMENT_VERIFIED")
        and f.value_json is not None
        and str(f.value_json).strip() != ""
    )
    pct = round((filled / total) * 100) if total else 0
    return pct, filled, verified


def get_me_summary(db: Session, user: User) -> dict[str, Any]:
    fields = (
        db.query(ProfileFieldValue)
        .filter(ProfileFieldValue.user_id == user.id)
        .all()
    )
    completeness_pct, filled_count, verified_count = _compute_completeness(fields)

    docs = db.query(Document).filter(Document.user_id == user.id).all()
    docs_pending = sum(1 for d in docs if d.status in ("REVIEW_REQUIRED", "PARTIALLY_EXTRACTED"))
    docs_processing = sum(1 for d in docs if d.status in ("UPLOADED", "PROCESSING"))
    docs_failed = sum(1 for d in docs if d.status == "FAILED")

    pending_candidates = (
        db.query(DocumentFieldValue)
        .filter(
            DocumentFieldValue.user_id == user.id,
            DocumentFieldValue.review_status == "PENDING_REVIEW",
        )
        .count()
    )
    open_conflicts = (
        db.query(FieldConflict)
        .filter(FieldConflict.user_id == user.id, FieldConflict.status == "OPEN")
        .count()
    )

    apps = db.query(Application).filter(Application.user_id == user.id).all()
    active_apps = sum(
        1 for a in apps if a.status not in ("COMPLETED", "ABANDONED", "SUBMITTED")
    )

    # Count missing requirements across active applications vs user's documents
    existing_categories = {d.category for d in docs if d.status != "FAILED"}
    missing_req_count = 0
    for app in apps:
        if app.status in ("COMPLETED", "ABANDONED"):
            continue
        reqs = (
            db.query(ApplicationRequirement)
            .filter(ApplicationRequirement.application_id == app.id)
            .all()
        )
        for req in reqs:
            if req.required and req.expected_category not in existing_categories:
                missing_req_count += 1

    return {
        "user": {
            "id": user.id,
            "email": user.email,
            "fullName": user.full_name,
            "phoneNumber": user.phone_number,
            "isVerified": user.is_verified,
            "createdAt": iso_utc(user.created_at),
        },
        "profileSummary": {
            "completenessPercent": completeness_pct,
            "filledFields": filled_count,
            "verifiedFields": verified_count,
            "totalGeneralFields": len(GENERAL_PROFILE_CANONICAL_KEYS),
        },
        "counts": {
            "documentsTotal": len(docs),
            "documentsProcessing": docs_processing,
            "documentsPendingReview": docs_pending,
            "documentsFailed": docs_failed,
            "pendingReviewItems": pending_candidates,
            "openConflicts": open_conflicts,
            "activeApplications": active_apps,
            "totalApplications": len(apps),
            "missingDocumentReminders": missing_req_count,
        },
        "limits": {
            "maxFileSizeMb": settings.MAX_FILE_SIZE_MB or DEFAULT_MAX_FILE_SIZE_MB,
            "maxPdfPages": settings.MAX_PDF_PAGES or DEFAULT_MAX_PDF_PAGES,
            "allowedFormats": ["PDF", "JPG", "JPEG", "PNG", "WEBP", "DOCX", "XLSX", "TXT"],
            "allowedMimeTypes": list(ALLOWED_MIME_TYPES),
        },
    }


def _serialize_profile_field(pf: ProfileFieldValue) -> dict[str, Any]:
    meta = CANONICAL_FIELD_MAP.get(pf.canonical_key, {})
    return {
        "id": pf.id,
        "canonicalKey": pf.canonical_key,
        "group": meta.get("group", "Document-specific"),
        "label": meta.get("label", pf.canonical_key.replace("_", " ").title()),
        "value": pf.value_json,
        "displayValue": pf.display_value if pf.display_value is not None else (str(pf.value_json) if pf.value_json is not None else None),
        "verificationStatus": pf.verification_status,
        "sourceType": pf.source_type,
        "sourceDocumentId": pf.source_document_id,
        "sourceLabel": pf.source_label or ("Entered manually" if pf.source_type == "USER_ENTERED" else "From uploaded document"),
        "aliases": pf.aliases_json or list(meta.get("aliases", [])),
        "updatedAt": iso_utc(pf.updated_at),
    }


def get_profile_payload(db: Session, user: User) -> dict[str, Any]:
    profile = db.query(UserProfile).filter(UserProfile.user_id == user.id).first()
    if not profile:
        profile = UserProfile(user_id=user.id, full_name=user.full_name, email=user.email)
        db.add(profile)
        db.commit()
        db.refresh(profile)

    fields = (
        db.query(ProfileFieldValue)
        .filter(ProfileFieldValue.user_id == user.id)
        .order_by(ProfileFieldValue.canonical_key.asc())
        .all()
    )
    by_key = {f.canonical_key: f for f in fields}

    # Derived suggestions (e.g., first/last name from full_name) are never treated as verified facts automatically.
    derived_suggestions = []
    full_name_val = None
    if "full_name" in by_key and by_key["full_name"].value_json:
        full_name_val = str(by_key["full_name"].value_json).strip()
    elif profile.full_name:
        full_name_val = profile.full_name.strip()

    if full_name_val:
        parts = [p for p in full_name_val.split() if p]
        if len(parts) >= 2:
            if "first_name" not in by_key or not by_key["first_name"].value_json:
                derived_suggestions.append(
                    {
                        "canonicalKey": "first_name",
                        "suggestedValue": parts[0],
                        "derivedFrom": "full_name",
                        "reason": "Inferred from your Full Name. Confirm before saving so name splitting stays accurate.",
                    }
                )
            if "last_name" not in by_key or not by_key["last_name"].value_json:
                derived_suggestions.append(
                    {
                        "canonicalKey": "last_name",
                        "suggestedValue": parts[-1],
                        "derivedFrom": "full_name",
                        "reason": "Inferred from your Full Name. Confirm before saving so name splitting stays accurate.",
                    }
                )

    # Document-specific facts remain scoped to their documents (Section 4.5 CORE DATA RULE).
    doc_specific_rows = (
        db.query(DocumentFieldValue, Document.title)
        .join(Document, Document.id == DocumentFieldValue.document_id)
        .filter(
            DocumentFieldValue.user_id == user.id,
            DocumentFieldValue.scope == "DOCUMENT_SPECIFIC",
            DocumentFieldValue.review_status.in_(["APPROVED", "DOCUMENT_ONLY", "EDITED"]),
        )
        .order_by(DocumentFieldValue.updated_at.desc())
        .all()
    )

    open_conflicts_count = (
        db.query(FieldConflict)
        .filter(FieldConflict.user_id == user.id, FieldConflict.status == "OPEN")
        .count()
    )

    completeness_pct, filled_count, verified_count = _compute_completeness(fields)

    return {
        "generalProfile": {
            "id": profile.id,
            "userId": profile.user_id,
            "fullName": profile.full_name,
            "firstName": profile.first_name,
            "middleName": profile.middle_name,
            "lastName": profile.last_name,
            "email": profile.email,
            "phone": profile.phone,
            "addressLine1": profile.address_line_1,
            "addressLine2": profile.address_line_2,
            "locality": profile.locality,
            "city": profile.city,
            "district": profile.district,
            "state": profile.state,
            "postalCode": profile.postal_code,
            "country": profile.country,
            "preferredLanguage": profile.preferred_language,
            "updatedAt": iso_utc(profile.updated_at),
        },
        "completeness": {
            "percent": completeness_pct,
            "filledFields": filled_count,
            "verifiedFields": verified_count,
            "totalGeneralFields": len(GENERAL_PROFILE_CANONICAL_KEYS),
        },
        "fields": [_serialize_profile_field(f) for f in fields],
        "canonicalCatalog": CANONICAL_FIELDS,
        "derivedSuggestions": derived_suggestions,
        "documentSpecificFacts": [
            {
                "id": df.id,
                "documentId": df.document_id,
                "documentTitle": doc_title,
                "canonicalKey": df.canonical_key,
                "rawLabel": df.raw_label,
                "value": df.normalized_value if df.normalized_value is not None else df.raw_value,
                "reviewStatus": df.review_status,
                "scope": df.scope,
                "updatedAt": iso_utc(df.updated_at),
            }
            for df, doc_title in doc_specific_rows
        ],
        "openConflictsCount": open_conflicts_count,
    }


def patch_profile_fields(
    db: Session,
    user: User,
    *,
    fields_payload: list[dict[str, Any]],
    preferred_language: Optional[str] = None,
) -> dict[str, Any]:
    profile = db.query(UserProfile).filter(UserProfile.user_id == user.id).first()
    if not profile:
        profile = UserProfile(user_id=user.id, full_name=user.full_name, email=user.email)
        db.add(profile)
        db.flush()

    if preferred_language in ("en", "hi"):
        profile.preferred_language = preferred_language

    updated_keys: list[str] = []
    for item in fields_payload:
        key = item["canonicalKey"]
        if key not in CANONICAL_FIELD_KEYS:
            raise ApiError(
                code="VALIDATION_ERROR",
                message=f"Unknown canonical field key: '{key}'.",
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            )

        raw_val = item.get("value")
        if isinstance(raw_val, str):
            raw_val = raw_val.strip() or None

        display_val = item.get("displayValue")
        if display_val is None and raw_val is not None:
            display_val = str(raw_val)

        requested_status = item.get("verificationStatus") or "USER_VERIFIED"
        if requested_status not in VERIFICATION_STATUSES:
            raise ApiError(
                code="VALIDATION_ERROR",
                message=f"Invalid verification status: '{requested_status}'.",
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            )

        existing = (
            db.query(ProfileFieldValue)
            .filter(
                ProfileFieldValue.user_id == user.id,
                ProfileFieldValue.canonical_key == key,
            )
            .first()
        )
        previous_value = existing.value_json if existing else None
        previous_status = existing.verification_status if existing else None

        if existing is None:
            existing = ProfileFieldValue(
                user_id=user.id,
                canonical_key=key,
                value_json=raw_val,
                display_value=display_val,
                verification_status=requested_status if raw_val is not None else "UNVERIFIED",
                source_type="USER_ENTERED",
                source_document_id=None,
                source_label="Entered by you in General Profile",
                aliases_json=item.get("aliases") or list(CANONICAL_FIELD_MAP[key]["aliases"]),
            )
            db.add(existing)
        else:
            existing.value_json = raw_val
            existing.display_value = display_val
            existing.verification_status = requested_status if raw_val is not None else "UNVERIFIED"
            existing.source_type = "USER_ENTERED"
            existing.source_document_id = None
            existing.source_label = "Edited by you in General Profile"
            if item.get("aliases") is not None:
                existing.aliases_json = item["aliases"]

        db.add(
            ProfileValueAudit(
                user_id=user.id,
                canonical_key=key,
                previous_value_json=previous_value,
                new_value_json=raw_val,
                previous_status=previous_status,
                new_status=existing.verification_status,
                source_type="USER_ENTERED",
                source_document_id=None,
                change_reason="User profile update",
            )
        )

        # Mirror core General Profile columns while preserving full_name intact
        if key in PROFILE_COLUMN_KEYS:
            setattr(profile, key, str(raw_val) if raw_val is not None else None)
        if key == "full_name" and raw_val:
            user.full_name = str(raw_val)
        if key == "phone":
            user.phone_number = str(raw_val) if raw_val else None

        updated_keys.append(key)

    record_audit_event(
        db,
        user_id=user.id,
        event_type="PROFILE_UPDATED",
        resource_type="user_profile",
        resource_id=profile.id,
        metadata_safe={"updatedKeysCount": len(updated_keys), "keys": ",".join(updated_keys[:8])},
        commit=False,
    )
    db.commit()
    return get_profile_payload(db, user)


def _serialize_conflict(c: FieldConflict, doc_titles: dict[str, str]) -> dict[str, Any]:
    meta = CANONICAL_FIELD_MAP.get(c.canonical_key, {})
    current_label = c.current_source_label or (
        f"From {doc_titles[c.current_source_document_id]}"
        if c.current_source_document_id and c.current_source_document_id in doc_titles
        else "General Profile"
    )
    incoming_label = c.incoming_source_label or (
        f"From {doc_titles[c.incoming_source_document_id]}"
        if c.incoming_source_document_id and c.incoming_source_document_id in doc_titles
        else "Uploaded document"
    )
    return {
        "id": c.id,
        "canonicalKey": c.canonical_key,
        "fieldLabel": meta.get("label", c.canonical_key),
        "currentValue": c.current_value,
        "currentSourceType": c.current_source_type,
        "currentSourceDocumentId": c.current_source_document_id,
        "currentSourceLabel": current_label,
        "currentVerificationStatus": c.current_verification_status,
        "incomingValue": c.incoming_value,
        "incomingSourceDocumentId": c.incoming_source_document_id,
        "incomingSourceLabel": incoming_label,
        "incomingExtractedAt": iso_utc(c.incoming_extracted_at),
        "status": c.status,
        "resolutionAction": c.resolution_action,
        "resolvedAt": iso_utc(c.resolved_at),
        "createdAt": iso_utc(c.created_at),
    }


def list_conflicts(db: Session, user: User) -> list[dict[str, Any]]:
    conflicts = (
        db.query(FieldConflict)
        .filter(FieldConflict.user_id == user.id)
        .order_by(FieldConflict.status.asc(), FieldConflict.created_at.desc())
        .all()
    )
    doc_ids = {
        did
        for c in conflicts
        for did in (c.current_source_document_id, c.incoming_source_document_id)
        if did
    }
    doc_titles: dict[str, str] = {}
    if doc_ids:
        for doc in db.query(Document).filter(Document.id.in_(doc_ids)).all():
            doc_titles[doc.id] = doc.title

    return [_serialize_conflict(c, doc_titles) for c in conflicts]


def resolve_conflict(
    db: Session,
    user: User,
    *,
    conflict_id: str,
    action: str,
) -> dict[str, Any]:
    conflict = (
        db.query(FieldConflict)
        .filter(FieldConflict.id == conflict_id, FieldConflict.user_id == user.id)
        .first()
    )
    if not conflict:
        raise ApiError(
            code="NOT_FOUND",
            message="Conflict record not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    existing_pf = (
        db.query(ProfileFieldValue)
        .filter(
            ProfileFieldValue.user_id == user.id,
            ProfileFieldValue.canonical_key == conflict.canonical_key,
        )
        .first()
    )

    if action == "KEEP_CURRENT":
        pass
    elif action == "REPLACE_WITH_NEW":
        prev_val = existing_pf.value_json if existing_pf else None
        prev_status = existing_pf.verification_status if existing_pf else None
        if existing_pf is None:
            existing_pf = ProfileFieldValue(
                user_id=user.id,
                canonical_key=conflict.canonical_key,
                value_json=conflict.incoming_value,
                display_value=conflict.incoming_value,
                verification_status="DOCUMENT_VERIFIED",
                source_type="DOCUMENT_EXTRACTED",
                source_document_id=conflict.incoming_source_document_id,
                source_label=conflict.incoming_source_label or "Resolved from document",
                aliases_json=list(CANONICAL_FIELD_MAP.get(conflict.canonical_key, {}).get("aliases", [])),
            )
            db.add(existing_pf)
        else:
            existing_pf.value_json = conflict.incoming_value
            existing_pf.display_value = conflict.incoming_value
            existing_pf.verification_status = "DOCUMENT_VERIFIED"
            existing_pf.source_type = "DOCUMENT_EXTRACTED"
            existing_pf.source_document_id = conflict.incoming_source_document_id
            existing_pf.source_label = conflict.incoming_source_label or "Resolved from document"

        db.add(
            ProfileValueAudit(
                user_id=user.id,
                canonical_key=conflict.canonical_key,
                previous_value_json=prev_val,
                new_value_json=conflict.incoming_value,
                previous_status=prev_status,
                new_status="DOCUMENT_VERIFIED",
                source_type="DOCUMENT_EXTRACTED",
                source_document_id=conflict.incoming_source_document_id,
                change_reason="Conflict resolved: REPLACE_WITH_NEW",
            )
        )
        if conflict.canonical_key in PROFILE_COLUMN_KEYS:
            profile = db.query(UserProfile).filter(UserProfile.user_id == user.id).first()
            if profile:
                setattr(profile, conflict.canonical_key, conflict.incoming_value)
    elif action == "KEEP_DOCUMENT_SPECIFIC":
        if conflict.incoming_extraction_id:
            df = (
                db.query(DocumentFieldValue)
                .filter(
                    DocumentFieldValue.extraction_id == conflict.incoming_extraction_id,
                    DocumentFieldValue.canonical_key == conflict.canonical_key,
                )
                .first()
            )
            if df:
                df.scope = "DOCUMENT_SPECIFIC"
                df.review_status = "DOCUMENT_ONLY"
    elif action == "MARK_BOTH_REVIEW":
        if existing_pf:
            prev_status = existing_pf.verification_status
            existing_pf.verification_status = "NEEDS_REVIEW"
            db.add(
                ProfileValueAudit(
                    user_id=user.id,
                    canonical_key=conflict.canonical_key,
                    previous_value_json=existing_pf.value_json,
                    new_value_json=existing_pf.value_json,
                    previous_status=prev_status,
                    new_status="NEEDS_REVIEW",
                    source_type=existing_pf.source_type,
                    source_document_id=existing_pf.source_document_id,
                    change_reason="Conflict resolution: MARK_BOTH_REVIEW",
                )
            )
    else:
        raise ApiError(
            code="VALIDATION_ERROR",
            message=f"Unsupported conflict resolution action: '{action}'.",
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        )

    conflict.status = "RESOLVED"
    conflict.resolution_action = action
    conflict.resolved_at = utcnow()

    record_audit_event(
        db,
        user_id=user.id,
        event_type="CONFLICT_RESOLVED",
        resource_type="field_conflict",
        resource_id=conflict.id,
        metadata_safe={"canonicalKey": conflict.canonical_key, "action": action},
        commit=False,
    )
    db.commit()
    db.refresh(conflict)
    return _serialize_conflict(conflict, {})
