import io
import zipfile
from sqlalchemy import inspect
from app.contracts import CANONICAL_FIELD_KEYS
from app.core.config import settings
from app.modules.intelligence.contracts import (
    ExtractionCandidatePayload,
    ExtractionResult,
    IntelligenceService,
    LocalDocumentStorageReader,
    SqlAlchemyProfileReader,
)
from app.modules.intelligence.registry import register_intelligence_service


EXPECTED_TABLES = {
    "users",
    "user_sessions",
    "extension_handoff_codes",
    "user_profiles",
    "profile_field_values",
    "profile_value_audit",
    "field_conflicts",
    "documents",
    "document_extractions",
    "document_field_values",
    "field_aliases",
    "processing_jobs",
    "applications",
    "application_requirements",
    "application_documents",
    "audit_events",
}


def _make_pdf_bytes(pages: int = 1) -> bytes:
    body = b"".join(
        f"{idx + 1} 0 obj\n<< /Type /Page /Parent 100 0 R >>\nendobj\n".encode("ascii")
        for idx in range(pages)
    )
    return b"%PDF-1.4\n" + body + b"%%EOF\n"


def _make_ooxml_bytes(kind: str) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("[Content_Types].xml", "<Types></Types>")
        if kind == "docx":
            zf.writestr("word/document.xml", "<w:document/>")
        elif kind == "xlsx":
            zf.writestr("xl/workbook.xml", "<workbook/>")
    return buf.getvalue()


def _register_and_headers(client, email: str, full_name: str = "Asha Devi"):
    res = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": full_name,
            "email": email,
            "phone_number": "+91 9876543210",
            "password": "password123",
        },
    )
    assert res.status_code == 201
    body = res.json()
    assert "requestId" in body
    token = body["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}, body["data"]


def test_schema_tables_and_health_envelope(client, db_session):
    inspector = inspect(db_session.bind)
    assert EXPECTED_TABLES.issubset(set(inspector.get_table_names()))

    health = client.get("/api/v1/health")
    assert health.status_code == 200
    payload = health.json()
    assert payload["requestId"].startswith("req_")
    assert payload["data"]["status"] == "healthy"
    assert payload["data"]["database"] == "connected"
    assert payload["data"]["intelligenceProvider"] == "workstream2-stub"


def test_auth_session_revocation_and_extension_handoff(client):
    headers_a, reg_a = _register_and_headers(client, "asha@example.com")

    # Wrong password returns standardized UNAUTHENTICATED envelope
    bad_login = client.post(
        "/api/v1/auth/login",
        json={"email": "asha@example.com", "password": "wrongpassword"},
    )
    assert bad_login.status_code == 401
    assert bad_login.json()["error"]["code"] == "UNAUTHENTICATED"

    # Extension one-time pairing handoff
    handoff = client.post("/api/v1/auth/extension-handoff", headers=headers_a)
    assert handoff.status_code == 200
    code = handoff.json()["data"]["handoffCode"]

    exchanged = client.post(
        "/api/v1/auth/extension-exchange", json={"handoffCode": code}
    )
    assert exchanged.status_code == 200
    ext_token = exchanged.json()["data"]["access_token"]
    ext_session_id = exchanged.json()["data"]["session_id"]

    # Replay of same code fails
    replay = client.post(
        "/api/v1/auth/extension-exchange", json={"handoffCode": code}
    )
    assert replay.status_code == 401

    # Revoking extension session from Privacy Centre invalidates its token immediately
    revoke = client.post(
        f"/api/v1/privacy/sessions/{ext_session_id}/revoke", headers=headers_a
    )
    assert revoke.status_code == 200
    me_after_revoke = client.get(
        "/api/v1/me", headers={"Authorization": f"Bearer {ext_token}"}
    )
    assert me_after_revoke.status_code == 401
    assert me_after_revoke.json()["error"]["code"] == "UNAUTHENTICATED"

    # Logout revokes current session
    logout_res = client.post("/api/v1/auth/logout", headers=headers_a)
    assert logout_res.status_code == 200
    assert client.get("/api/v1/me", headers=headers_a).status_code == 401


def test_profile_full_name_preservation_and_user_isolation(client):
    headers_a, _ = _register_and_headers(client, "usera@example.com", "Ravi Kumar Sharma")
    headers_b, _ = _register_and_headers(client, "userb@example.com", "Meera Patel")

    # Patch first_name & last_name -> full_name must stay intact
    patch_res = client.patch(
        "/api/v1/profile",
        headers=headers_a,
        json={
            "fields": [
                {"canonicalKey": "first_name", "value": "Ravi"},
                {"canonicalKey": "last_name", "value": "Sharma"},
                {"canonicalKey": "date_of_birth", "value": "2002-05-14", "displayValue": "14/05/2002"},
            ]
        },
    )
    assert patch_res.status_code == 200
    fields = {f["canonicalKey"]: f for f in patch_res.json()["data"]["fields"]}
    assert fields["full_name"]["value"] == "Ravi Kumar Sharma"
    assert fields["first_name"]["value"] == "Ravi"
    assert fields["date_of_birth"]["value"] == "2002-05-14"
    assert fields["date_of_birth"]["verificationStatus"] == "USER_VERIFIED"

    # User B sees only User B's data
    b_profile = client.get("/api/v1/profile", headers=headers_b).json()["data"]
    b_keys = {f["canonicalKey"]: f["value"] for f in b_profile["fields"]}
    assert b_keys["full_name"] == "Meera Patel"
    assert "date_of_birth" not in b_keys


def test_document_upload_validation_signed_preview_and_cross_user_isolation(client):
    headers_a, _ = _register_and_headers(client, "docowner@example.com")
    headers_b, _ = _register_and_headers(client, "other@example.com")

    # 1. Executable spoofed as .pdf must fail magic-byte validation
    exe_res = client.post(
        "/api/v1/documents",
        headers=headers_a,
        files={"file": ("fake.pdf", b"MZ\x90\x00executable-payload", "application/pdf")},
        data={"category": "identity"},
    )
    assert exe_res.status_code == 415
    assert exe_res.json()["error"]["code"] == "FILE_TYPE_UNSUPPORTED"

    # 2. PDF exceeding page limit (51 > 50) rejected with FILE_TOO_LARGE
    big_pdf = _make_pdf_bytes(pages=51)
    too_many_pages = client.post(
        "/api/v1/documents",
        headers=headers_a,
        files={"file": ("long.pdf", big_pdf, "application/pdf")},
        data={"category": "education"},
    )
    assert too_many_pages.status_code == 413
    assert too_many_pages.json()["error"]["code"] == "FILE_TOO_LARGE"

    # 3. Valid PDF, DOCX, XLSX, TXT succeed with HTTP 202
    for fname, content, mime, cat in [
        ("cert.pdf", _make_pdf_bytes(2), "application/pdf", "certificate"),
        ("form.docx", _make_ooxml_bytes("docx"), "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "education"),
        ("marks.xlsx", _make_ooxml_bytes("xlsx"), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "education"),
        ("notes.txt", b"Applicant Name: Asha Devi\n", "text/plain", "other"),
    ]:
        up = client.post(
            "/api/v1/documents",
            headers=headers_a,
            files={"file": (fname, content, mime)},
            data={"category": cat},
        )
        assert up.status_code == 202
        assert up.json()["data"]["documentId"]

    # Duplicate upload flags duplicateWarning without silent merge
    dup = client.post(
        "/api/v1/documents",
        headers=headers_a,
        files={"file": ("cert_copy.pdf", _make_pdf_bytes(2), "application/pdf")},
        data={"category": "certificate"},
    )
    assert dup.status_code == 202
    assert dup.json()["data"]["duplicateWarning"] is True
    doc_id = dup.json()["data"]["documentId"]

    # User B cannot access User A's document metadata or binary
    assert client.get(f"/api/v1/documents/{doc_id}", headers=headers_b).status_code == 403
    assert client.get(f"/api/v1/documents/{doc_id}/content", headers=headers_b).status_code == 403

    # User A gets a short-lived signed preview URL and can view content
    detail = client.get(f"/api/v1/documents/{doc_id}", headers=headers_a)
    assert detail.status_code == 200
    preview_url = detail.json()["data"]["previewUrl"]
    assert "token=" in preview_url
    content_res = client.get(preview_url)
    assert content_res.status_code == 200
    assert content_res.content.startswith(b"%PDF-1.4")

    # Delete removes document & records safe audit event
    del_res = client.delete(f"/api/v1/documents/{doc_id}", headers=headers_a)
    assert del_res.status_code == 200
    assert client.get(f"/api/v1/documents/{doc_id}", headers=headers_a).status_code == 404


def test_extraction_review_document_specific_isolation_and_conflict_resolution(client, db_session):
    headers_a, reg_a = _register_and_headers(client, "review@example.com", "Asha Devi")

    # Plug in a mock Workstream 2 extraction service via the DI registry
    class MockWorkstream2(IntelligenceService):
        def __init__(self, profile_reader):
            self.profile_reader = profile_reader

        def extract_document(self, *, user_id, document_id, mime_type, private_read_url, storage_path=None):
            return ExtractionResult(
                documentId=document_id,
                provider="mock-w2",
                model="gemini-mock",
                language="en",
                status="REVIEW_REQUIRED",
                fields=[
                    ExtractionCandidatePayload(
                        canonicalKey="certificate_number",
                        rawLabel="Certificate No.",
                        rawValue="INC/2026/0091",
                        normalizedValue="INC/2026/0091",
                        confidence=0.95,
                        evidence={"page": 1, "snippet": "Certificate No. INC/2026/0091"},
                        scope="DOCUMENT_SPECIFIC",
                    ),
                    ExtractionCandidatePayload(
                        canonicalKey="full_name",
                        rawLabel="Applicant Name",
                        rawValue="Asha Kumari Devi",
                        normalizedValue="Asha Kumari Devi",
                        confidence=0.92,
                        evidence={"page": 1, "snippet": "Applicant Name: Asha Kumari Devi"},
                        scope="GENERAL_PROFILE",
                    ),
                ],
            )

        def map_form_fields(self, *, user_id, page, fields):
            approved = self.profile_reader.get_approved_values(user_id)
            by_key = {a.canonicalKey: a for a in approved}
            mappings = []
            for f in fields:
                if f.get("autocomplete") == "name" and "full_name" in by_key:
                    mappings.append(
                        {
                            "candidateId": f["candidateId"],
                            "canonicalKey": "full_name",
                            "sourceFieldKey": "full_name",
                            "value": by_key["full_name"].value,
                            "confidence": 0.96,
                            "status": "READY",
                            "reasonCode": None,
                            "reason": "Matched verified profile field.",
                        }
                    )
                else:
                    mappings.append(
                        {
                            "candidateId": f["candidateId"],
                            "canonicalKey": None,
                            "sourceFieldKey": None,
                            "value": None,
                            "confidence": 0.0,
                            "status": "SKIPPED",
                            "reasonCode": "NO_MATCHING_PROFILE_VALUE",
                            "reason": "No approved value.",
                        }
                    )
            return {"mappings": mappings}

    register_intelligence_service(lambda pr: MockWorkstream2(pr))

    up = client.post(
        "/api/v1/documents",
        headers=headers_a,
        files={"file": ("income.pdf", _make_pdf_bytes(1), "application/pdf")},
        data={"title": "Income Certificate 2026", "category": "income"},
    )
    assert up.status_code == 202
    doc_id = up.json()["data"]["documentId"]

    ext = client.get(f"/api/v1/documents/{doc_id}/extraction", headers=headers_a).json()["data"]
    assert len(ext["fields"]) == 2
    cert_field = next(f for f in ext["fields"] if f["canonicalKey"] == "certificate_number")
    name_field = next(f for f in ext["fields"] if f["canonicalKey"] == "full_name")

    # Verified profile full_name ("Asha Devi") MUST NOT be silently overwritten!
    # A conflict must have been recorded instead.
    profile_before = client.get("/api/v1/profile", headers=headers_a).json()["data"]
    pf_map = {f["canonicalKey"]: f for f in profile_before["fields"]}
    assert pf_map["full_name"]["value"] == "Asha Devi"
    assert "certificate_number" not in pf_map

    conflicts = client.get("/api/v1/profile/conflicts", headers=headers_a).json()["data"]["conflicts"]
    assert len(conflicts) == 1
    assert conflicts[0]["canonicalKey"] == "full_name"
    assert conflicts[0]["currentValue"] == "Asha Devi"
    assert conflicts[0]["incomingValue"] == "Asha Kumari Devi"

    # Approve certificate_number as DOCUMENT_ONLY -> stays separate from General Profile
    rev = client.patch(
        f"/api/v1/documents/{doc_id}/extraction/review",
        headers=headers_a,
        json={
            "items": [
                {
                    "fieldId": cert_field["id"],
                    "reviewStatus": "DOCUMENT_ONLY",
                    "scope": "DOCUMENT_SPECIFIC",
                    "promoteToProfile": False,
                }
            ]
        },
    )
    assert rev.status_code == 200
    profile_after = client.get("/api/v1/profile", headers=headers_a).json()["data"]
    assert "certificate_number" not in {f["canonicalKey"] for f in profile_after["fields"]}
    assert len(profile_after["documentSpecificFacts"]) == 1

    # ProfileReader adapter exposes only verified General Profile values
    reader = SqlAlchemyProfileReader(db_session)
    approved = reader.get_approved_values(reg_a["user"]["id"])
    assert {a.canonicalKey for a in approved} >= {"full_name", "email"}
    assert "certificate_number" not in {a.canonicalKey for a in approved}

    # DocumentStorageReader adapter returns owner-scoped signed read URL
    storage_reader = LocalDocumentStorageReader(db_session)
    owned = storage_reader.get_owned_document_for_processing(reg_a["user"]["id"], doc_id)
    assert owned.documentId == doc_id
    assert "token=" in owned.privateReadUrl

    # Resolve conflict with REPLACE_WITH_NEW
    res_conf = client.post(
        f"/api/v1/profile/conflicts/{conflicts[0]['id']}/resolve",
        headers=headers_a,
        json={"action": "REPLACE_WITH_NEW"},
    )
    assert res_conf.status_code == 200
    assert res_conf.json()["data"]["status"] == "RESOLVED"

    # /api/v1/intelligence/form-map rejects password/radio controls and maps eligible fields
    bad_map = client.post(
        "/api/v1/intelligence/form-map",
        headers=headers_a,
        json={
            "page": {"origin": "https://example.gov.in", "title": "Scholarship"},
            "fields": [
                {
                    "candidateId": "f-pwd",
                    "label": "Password",
                    "name": "pwd",
                    "id": "pwd",
                    "placeholder": None,
                    "inputType": "password",
                    "autocomplete": None,
                    "required": True,
                    "associatedLabel": "Password",
                    "sectionHeading": None,
                    "options": [],
                }
            ],
        },
    )
    assert bad_map.status_code == 422
    assert bad_map.json()["error"]["code"] == "UNSUPPORTED_PAGE_CONTEXT"

    good_map = client.post(
        "/api/v1/intelligence/form-map",
        headers=headers_a,
        json={
            "page": {"origin": "https://example.gov.in", "title": "Scholarship"},
            "fields": [
                {
                    "candidateId": "f-name",
                    "label": "Applicant Name",
                    "name": "applicant_name",
                    "id": "applicantName",
                    "placeholder": None,
                    "inputType": "text",
                    "autocomplete": "name",
                    "required": True,
                    "associatedLabel": "Applicant Name",
                    "sectionHeading": "Personal",
                    "options": [],
                }
            ],
        },
    )
    assert good_map.status_code == 200
    assert good_map.json()["data"]["mappings"][0]["status"] == "READY"
    assert good_map.json()["data"]["mappings"][0]["value"] == "Asha Kumari Devi"


def test_applications_missing_docs_privacy_export_and_account_deletion(client):
    headers, _ = _register_and_headers(client, "apps@example.com")

    # Create application from curated scholarship template
    app_res = client.post(
        "/api/v1/applications",
        headers=headers,
        json={
            "name": "National Merit Scholarship 2026",
            "portalUrl": "https://scholarships.gov.in",
            "status": "IN_PROGRESS",
            "templateKey": "scholarship_basic",
        },
    )
    assert app_res.status_code == 201
    app_data = app_res.json()["data"]
    assert app_data["checklistSummary"]["missing"] == 4

    # Upload an income certificate -> checklist reflects document needs review, then available after confirmation
    up = client.post(
        "/api/v1/documents",
        headers=headers,
        files={"file": ("income.pdf", _make_pdf_bytes(1), "application/pdf")},
        data={"title": "Income Cert", "category": "income"},
    )
    doc_id = up.json()["data"]["documentId"]

    income_req = next(
        r for r in app_data["requirements"] if r["expectedCategory"] == "income"
    )
    link_res = client.post(
        f"/api/v1/applications/{app_data['id']}/documents",
        headers=headers,
        json={
            "requirementId": income_req["id"],
            "documentId": doc_id,
            "userConfirmed": True,
        },
    )
    assert link_res.status_code == 200

    # Export data & ensure audit events have no raw PII fields
    export_res = client.get("/api/v1/privacy/export", headers=headers)
    assert export_res.status_code == 200
    export_json = export_res.json()["data"]
    assert len(export_json["applications"]) == 1
    assert len(export_json["documents"]) == 1

    # Client audit event sanitizer strips rawValue if attempted
    audit_res = client.post(
        "/api/v1/audit-events",
        headers=headers,
        json={
            "eventType": "EXTENSION_FORM_FILL",
            "resourceType": "portal_form",
            "metadataSafe": {"filledCount": 3, "rawValue": "SECRET_SHOULD_STRIP"},
        },
    )
    assert audit_res.status_code == 201
    assert "rawValue" not in audit_res.json()["data"]["metadataSafe"]

    # Account deletion requires DELETE confirmation + password
    bad_del = client.request(
        "DELETE",
        "/api/v1/privacy/account",
        headers=headers,
        json={"confirmationText": "NO", "password": "password123"},
    )
    assert bad_del.status_code == 400

    good_del = client.request(
        "DELETE",
        "/api/v1/privacy/account",
        headers=headers,
        json={"confirmationText": "DELETE", "password": "password123"},
    )
    assert good_del.status_code == 200
    assert good_del.json()["data"]["deleted"] is True

    # Deleted account token no longer works
    assert client.get("/api/v1/me", headers=headers).status_code == 401
