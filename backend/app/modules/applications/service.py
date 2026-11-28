from typing import Any, Optional
import datetime as dt
from fastapi import status
from sqlalchemy.orm import Session
from app.contracts import APPLICATION_STATUSES, DOCUMENT_CATEGORIES
from app.core.envelope import ApiError
from app.core.security import iso_utc
from app.models.application import Application, ApplicationDocument, ApplicationRequirement
from app.models.document import Document
from app.models.user import User
from app.modules.privacy.service import record_audit_event

CURATED_CHECKLIST_TEMPLATES: dict[str, dict[str, Any]] = {
    "scholarship_basic": {
        "key": "scholarship_basic",
        "name": "Scholarship Application (Reference Checklist)",
        "sourceNote": "Curated reference template. Always confirm exact official eligibility & documents on the scholarship portal.",
        "requirements": [
            {"requirementKey": "gov_photo_id", "label": "Government Photo ID (Aadhaar / Voter ID)", "required": True, "expectedCategory": "identity"},
            {"requirementKey": "income_cert", "label": "Valid Family Income Certificate", "required": True, "expectedCategory": "income"},
            {"requirementKey": "latest_marksheet", "label": "Previous Academic Marksheet / Transcript", "required": True, "expectedCategory": "education"},
            {"requirementKey": "bank_passbook", "label": "Bank Account Details / Passbook Front Page", "required": True, "expectedCategory": "bank"},
        ],
    },
    "college_admission": {
        "key": "college_admission",
        "name": "University / College Admission (Reference Checklist)",
        "sourceNote": "Curated reference template. Verify institution-specific certificates before submission.",
        "requirements": [
            {"requirementKey": "identity_proof", "label": "Identity Proof", "required": True, "expectedCategory": "identity"},
            {"requirementKey": "marksheet_10_12", "label": "Qualifying Examination Marksheet", "required": True, "expectedCategory": "education"},
            {"requirementKey": "address_proof", "label": "Permanent Address Proof", "required": True, "expectedCategory": "address"},
            {"requirementKey": "category_or_transfer_cert", "label": "Transfer / Category Certificate (if applicable)", "required": False, "expectedCategory": "certificate"},
        ],
    },
    "passport_or_id_service": {
        "key": "passport_or_id_service",
        "name": "Identity / Citizen Service Application (Reference Checklist)",
        "sourceNote": "Curated reference template. Confirm official rules on the issuing authority portal.",
        "requirements": [
            {"requirementKey": "dob_identity", "label": "Date of Birth & Identity Proof", "required": True, "expectedCategory": "identity"},
            {"requirementKey": "current_address", "label": "Current Residential Address Proof", "required": True, "expectedCategory": "address"},
        ],
    },
}


def _evaluate_requirement_status(
    req: ApplicationRequirement,
    links: list[ApplicationDocument],
    docs_by_id: dict[str, Document],
    docs_by_category: dict[str, list[Document]],
) -> tuple[str, Optional[Document], bool]:
    # Prefer explicitly linked document for this requirement
    req_link = next((l for l in links if l.requirement_id == req.id), None)
    if req_link and req_link.document_id in docs_by_id:
        linked_doc = docs_by_id[req_link.document_id]
        if linked_doc.status == "FAILED":
            return "NEEDS_UPDATE", linked_doc, req_link.user_confirmed
        if linked_doc.status in ("UPLOADED", "PROCESSING", "REVIEW_REQUIRED", "PARTIALLY_EXTRACTED"):
            return "NEEDS_REVIEW", linked_doc, req_link.user_confirmed
        return "AVAILABLE", linked_doc, req_link.user_confirmed

    # Otherwise compare expected_category against vault
    matching_docs = docs_by_category.get(req.expected_category, [])
    if not matching_docs:
        return "MISSING", None, False

    best_doc = matching_docs[0]
    if best_doc.status == "COMPLETED":
        return "AVAILABLE" if req.user_confirmed else "NEEDS_REVIEW", best_doc, req.user_confirmed
    if best_doc.status == "FAILED":
        return "NEEDS_UPDATE", best_doc, req.user_confirmed
    return "NEEDS_REVIEW", best_doc, req.user_confirmed


def _serialize_application(
    db: Session,
    app: Application,
    docs_by_id: dict[str, Document],
    docs_by_category: dict[str, list[Document]],
) -> dict[str, Any]:
    reqs = (
        db.query(ApplicationRequirement)
        .filter(ApplicationRequirement.application_id == app.id)
        .all()
    )
    links = (
        db.query(ApplicationDocument)
        .filter(ApplicationDocument.application_id == app.id)
        .all()
    )

    serialized_reqs = []
    available_count = 0
    missing_count = 0
    for req in reqs:
        computed_status, matched_doc, confirmed = _evaluate_requirement_status(
            req, links, docs_by_id, docs_by_category
        )
        if computed_status == "AVAILABLE":
            available_count += 1
        elif computed_status == "MISSING":
            missing_count += 1
        serialized_reqs.append(
            {
                "id": req.id,
                "requirementKey": req.requirement_key,
                "label": req.label,
                "required": req.required,
                "expectedCategory": req.expected_category,
                "status": computed_status,
                "userConfirmed": confirmed,
                "linkedDocumentId": matched_doc.id if matched_doc else None,
                "linkedDocumentTitle": matched_doc.title if matched_doc else None,
            }
        )

    template_meta = CURATED_CHECKLIST_TEMPLATES.get(app.template_key or "")
    return {
        "id": app.id,
        "name": app.name,
        "portalUrl": app.portal_url,
        "status": app.status,
        "startedDate": app.started_date.isoformat(),
        "dueDate": app.due_date.isoformat() if app.due_date else None,
        "notes": app.notes,
        "templateKey": app.template_key,
        "templateDisclaimer": template_meta["sourceNote"] if template_meta else "User-managed checklist. Confirm official portal rules directly.",
        "createdAt": iso_utc(app.created_at),
        "updatedAt": iso_utc(app.updated_at),
        "requirements": serialized_reqs,
        "checklistSummary": {
            "total": len(serialized_reqs),
            "available": available_count,
            "missing": missing_count,
        },
    }


def _load_user_docs_index(db: Session, user_id: str) -> tuple[dict[str, Document], dict[str, list[Document]]]:
    docs = (
        db.query(Document)
        .filter(Document.user_id == user_id)
        .order_by(Document.created_at.desc())
        .all()
    )
    by_id = {d.id: d for d in docs}
    by_cat: dict[str, list[Document]] = {}
    for d in docs:
        by_cat.setdefault(d.category, []).append(d)
    return by_id, by_cat


def list_applications(db: Session, user: User) -> list[dict[str, Any]]:
    apps = (
        db.query(Application)
        .filter(Application.user_id == user.id)
        .order_by(Application.created_at.desc())
        .all()
    )
    by_id, by_cat = _load_user_docs_index(db, user.id)
    return [_serialize_application(db, app, by_id, by_cat) for app in apps]


def create_application(
    db: Session,
    user: User,
    *,
    name: str,
    portal_url: Optional[str],
    status_value: str,
    started_date: Optional[dt.date],
    due_date: Optional[dt.date],
    notes: Optional[str],
    template_key: Optional[str],
    requirements: Optional[list[dict[str, Any]]],
) -> dict[str, Any]:
    if status_value not in APPLICATION_STATUSES:
        raise ApiError(
            code="VALIDATION_ERROR",
            message=f"Invalid application status: '{status_value}'.",
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        )

    app = Application(
        user_id=user.id,
        name=name.strip(),
        portal_url=portal_url.strip() if portal_url and portal_url.strip() else None,
        status=status_value,
        started_date=started_date or dt.date.today(),
        due_date=due_date,
        notes=notes.strip() if notes and notes.strip() else None,
        template_key=template_key if template_key in CURATED_CHECKLIST_TEMPLATES else None,
    )
    db.add(app)
    db.flush()

    req_items = requirements
    if req_items is None and template_key and template_key in CURATED_CHECKLIST_TEMPLATES:
        req_items = CURATED_CHECKLIST_TEMPLATES[template_key]["requirements"]

    if req_items:
        for req in req_items:
            cat = req.get("expectedCategory", "other")
            db.add(
                ApplicationRequirement(
                    application_id=app.id,
                    requirement_key=req["requirementKey"],
                    label=req["label"],
                    required=bool(req.get("required", True)),
                    expected_category=cat if cat in DOCUMENT_CATEGORIES else "other",
                    status="MISSING",
                    user_confirmed=False,
                )
            )

    record_audit_event(
        db,
        user_id=user.id,
        event_type="APPLICATION_CREATED",
        resource_type="application",
        resource_id=app.id,
        metadata_safe={"status": app.status, "templateKey": app.template_key or "custom"},
        commit=False,
    )
    db.commit()
    db.refresh(app)
    by_id, by_cat = _load_user_docs_index(db, user.id)
    return _serialize_application(db, app, by_id, by_cat)


def _get_owned_application(db: Session, user_id: str, app_id: str) -> Application:
    app = db.query(Application).filter(Application.id == app_id).first()
    if not app:
        raise ApiError(
            code="NOT_FOUND",
            message="Application record not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    if app.user_id != user_id:
        raise ApiError(
            code="FORBIDDEN",
            message="You do not have permission to access this application.",
            status_code=status.HTTP_403_FORBIDDEN,
        )
    return app


def get_application_detail(db: Session, user: User, app_id: str) -> dict[str, Any]:
    app = _get_owned_application(db, user.id, app_id)
    by_id, by_cat = _load_user_docs_index(db, user.id)
    return _serialize_application(db, app, by_id, by_cat)


def update_application(
    db: Session,
    user: User,
    app_id: str,
    *,
    name: Optional[str],
    portal_url: Optional[str],
    status_value: Optional[str],
    due_date: Optional[dt.date],
    notes: Optional[str],
) -> dict[str, Any]:
    app = _get_owned_application(db, user.id, app_id)
    if name is not None and name.strip():
        app.name = name.strip()
    if portal_url is not None:
        app.portal_url = portal_url.strip() or None
    if status_value is not None:
        if status_value not in APPLICATION_STATUSES:
            raise ApiError(
                code="VALIDATION_ERROR",
                message=f"Invalid application status: '{status_value}'.",
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            )
        app.status = status_value
    if due_date is not None:
        app.due_date = due_date
    if notes is not None:
        app.notes = notes.strip() or None

    record_audit_event(
        db,
        user_id=user.id,
        event_type="APPLICATION_UPDATED",
        resource_type="application",
        resource_id=app.id,
        metadata_safe={"status": app.status},
        commit=False,
    )
    db.commit()
    db.refresh(app)
    by_id, by_cat = _load_user_docs_index(db, user.id)
    return _serialize_application(db, app, by_id, by_cat)


def link_document_to_requirement(
    db: Session,
    user: User,
    app_id: str,
    *,
    requirement_id: str,
    document_id: str,
    user_confirmed: bool,
) -> dict[str, Any]:
    app = _get_owned_application(db, user.id, app_id)
    req = (
        db.query(ApplicationRequirement)
        .filter(
            ApplicationRequirement.id == requirement_id,
            ApplicationRequirement.application_id == app.id,
        )
        .first()
    )
    if not req:
        raise ApiError(
            code="NOT_FOUND",
            message="Checklist requirement not found.",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    doc = db.query(Document).filter(Document.id == document_id, Document.user_id == user.id).first()
    if not doc:
        raise ApiError(
            code="FORBIDDEN",
            message="Document not found or does not belong to you.",
            status_code=status.HTTP_403_FORBIDDEN,
        )

    db.query(ApplicationDocument).filter(
        ApplicationDocument.application_id == app.id,
        ApplicationDocument.requirement_id == req.id,
    ).delete(synchronize_session=False)

    db.add(
        ApplicationDocument(
            application_id=app.id,
            document_id=doc.id,
            requirement_id=req.id,
            user_confirmed=user_confirmed,
        )
    )
    req.user_confirmed = user_confirmed
    db.commit()

    by_id, by_cat = _load_user_docs_index(db, user.id)
    return _serialize_application(db, app, by_id, by_cat)


def add_requirement_to_application(
    db: Session,
    user: User,
    app_id: str,
    *,
    requirement_key: str,
    label: str,
    expected_category: str,
    required: bool,
) -> dict[str, Any]:
    app = _get_owned_application(db, user.id, app_id)
    cat = expected_category if expected_category in DOCUMENT_CATEGORIES else "other"
    db.add(
        ApplicationRequirement(
            application_id=app.id,
            requirement_key=requirement_key.strip()[:100],
            label=label.strip()[:255],
            expected_category=cat,
            required=required,
            status="MISSING",
            user_confirmed=False,
        )
    )
    db.commit()
    by_id, by_cat = _load_user_docs_index(db, user.id)
    return _serialize_application(db, app, by_id, by_cat)


def delete_application(db: Session, user: User, app_id: str) -> dict[str, Any]:
    app = _get_owned_application(db, user.id, app_id)
    db.delete(app)
    record_audit_event(
        db,
        user_id=user.id,
        event_type="APPLICATION_DELETED",
        resource_type="application",
        resource_id=app_id,
        metadata_safe={},
        commit=False,
    )
    db.commit()
    return {"deleted": True, "applicationId": app_id}
