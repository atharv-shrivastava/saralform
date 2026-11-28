from pathlib import Path
from app.core.config import settings

VALID_PNG_BYTES = (
    b"\x89PNG\r\n\x1a\n"
    b"\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde"
    b"\x00\x00\x00\x0cIDATx\x9cc`\x00\x00\x00\x02\x00\x01H\xaf\xa4q\x00\x00\x00\x00IEND\xaeB`\x82"
)
VALID_PDF_BYTES = (
    b"%PDF-1.4\n"
    b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n"
    b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n"
    b"3 0 obj << /Type /Page >> endobj\n"
    b"%%EOF"
)


def _register_and_headers(client, email: str, full_name: str = "Vault User"):
    res = client.post(
        "/api/v1/auth/register",
        json={"full_name": full_name, "email": email, "password": "password123"},
    )
    assert res.status_code == 201
    data = res.json()["data"]
    return {"Authorization": f"Bearer {data['access_token']}"}, data["user"]["id"]


def test_document_upload_list_preview_update_and_delete(client):
    headers, user_id = _register_and_headers(client, "vault1@example.com")

    # 1. Upload valid PNG via /documents/upload
    upload_res = client.post(
        "/api/v1/documents/upload",
        headers=headers,
        files={"file": ("aadhaar_front.png", VALID_PNG_BYTES, "image/png")},
        data={"category": "identity", "title": "Aadhaar Front"},
    )
    assert upload_res.status_code == 202
    payload = upload_res.json()["data"]
    doc = payload["document"]
    assert doc["title"] == "Aadhaar Front"
    assert doc["originalFilename"] == "aadhaar_front.png"
    assert doc["category"] == "identity"
    assert doc["mimeType"] == "image/png"
    assert doc["status"] == "UPLOADED"
    assert payload["duplicateWarning"] is False
    doc_id = doc["id"]

    # Stored file exists strictly inside user's isolated upload directory
    stored_file = Path(settings.UPLOAD_DIR) / user_id / doc_id / "aadhaar_front.png"
    assert stored_file.is_file()

    # 2. Duplicate upload via POST /documents flags duplicateWarning=True
    dup_res = client.post(
        "/api/v1/documents",
        headers=headers,
        files={"file": ("aadhaar_copy.png", VALID_PNG_BYTES, "image/png")},
        data={"category": "identity"},
    )
    assert dup_res.status_code == 202
    assert dup_res.json()["data"]["duplicateWarning"] is True

    # 3. Upload valid PDF
    pdf_res = client.post(
        "/api/v1/documents",
        headers=headers,
        files={"file": ("marksheet.pdf", VALID_PDF_BYTES, "application/pdf")},
        data={"category": "education"},
    )
    assert pdf_res.status_code == 202
    assert pdf_res.json()["data"]["document"]["pageCount"] == 1

    # 4. List + search + category filter
    list_all = client.get("/api/v1/documents", headers=headers)
    assert list_all.status_code == 200
    assert len(list_all.json()["data"]["documents"]) == 3

    filtered = client.get(
        "/api/v1/documents",
        params={"category": "education", "search": "marksheet"},
        headers=headers,
    )
    assert filtered.status_code == 200
    assert len(filtered.json()["data"]["documents"]) == 1
    assert filtered.json()["data"]["documents"][0]["category"] == "education"

    # 5. Detail + signed preview URL + private content streaming (inline & download)
    detail_res = client.get(f"/api/v1/documents/{doc_id}", headers=headers)
    assert detail_res.status_code == 200
    detail = detail_res.json()["data"]
    assert "/content?token=" in detail["previewUrl"]

    stream_bearer = client.get(f"/api/v1/documents/{doc_id}/content", headers=headers)
    assert stream_bearer.status_code == 200
    assert stream_bearer.content == VALID_PNG_BYTES
    assert stream_bearer.headers["cache-control"] == "no-store"
    assert "inline" in stream_bearer.headers["content-disposition"]

    stream_download = client.get(
        f"/api/v1/documents/{doc_id}/content?download=true", headers=headers
    )
    assert stream_download.status_code == 200
    assert "attachment" in stream_download.headers["content-disposition"]

    stream_signed = client.get(detail["previewUrl"])
    assert stream_signed.status_code == 200
    assert stream_signed.content == VALID_PNG_BYTES

    bad_stream = client.get(f"/api/v1/documents/{doc_id}/content?token=12345.deadbeef")
    assert bad_stream.status_code == 401

    # 6. Update title & category
    patch_res = client.patch(
        f"/api/v1/documents/{doc_id}",
        headers=headers,
        json={"title": "Aadhaar Card (Updated)", "category": "address"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["data"]["title"] == "Aadhaar Card (Updated)"
    assert patch_res.json()["data"]["category"] == "address"

    # 7. Delete removes DB record and file from disk
    del_res = client.delete(f"/api/v1/documents/{doc_id}", headers=headers)
    assert del_res.status_code == 200
    assert del_res.json()["data"]["deleted"] is True
    assert not stored_file.exists()
    assert client.get(f"/api/v1/documents/{doc_id}", headers=headers).status_code == 404


def test_document_upload_validation_and_size_limits(client, monkeypatch):
    headers, _ = _register_and_headers(client, "vault_val@example.com")

    # Executable rejected
    bad_ext = client.post(
        "/api/v1/documents",
        headers=headers,
        files={"file": ("malware.exe", b"MZ\x90\x00", "application/x-msdownload")},
        data={"category": "other"},
    )
    assert bad_ext.status_code == 415
    assert bad_ext.json()["error"]["code"] == "FILE_TYPE_UNSUPPORTED"

    # Spoofed PDF header rejected
    spoof_pdf = client.post(
        "/api/v1/documents",
        headers=headers,
        files={"file": ("fake.pdf", b"not actually a pdf", "application/pdf")},
        data={"category": "identity"},
    )
    assert spoof_pdf.status_code == 415

    # Empty file rejected
    empty_file = client.post(
        "/api/v1/documents",
        headers=headers,
        files={"file": ("empty.png", b"", "image/png")},
        data={"category": "identity"},
    )
    assert empty_file.status_code == 400

    # Oversized file check (simulate 1 MB limit)
    monkeypatch.setattr(settings, "MAX_FILE_SIZE_MB", 1)
    big_bytes = b"%PDF-1.4\n" + (b"0" * (1024 * 1024 + 50))
    too_big = client.post(
        "/api/v1/documents",
        headers=headers,
        files={"file": ("huge.pdf", big_bytes, "application/pdf")},
        data={"category": "other"},
    )
    assert too_big.status_code == 413
    assert too_big.json()["error"]["code"] == "FILE_TOO_LARGE"


def test_document_cross_user_isolation(client):
    headers_a, _ = _register_and_headers(client, "owner_a@example.com")
    headers_b, _ = _register_and_headers(client, "intruder_b@example.com")

    up_res = client.post(
        "/api/v1/documents",
        headers=headers_a,
        files={"file": ("secret_pan.png", VALID_PNG_BYTES, "image/png")},
        data={"category": "identity"},
    )
    doc_id = up_res.json()["data"]["documentId"]

    # User B sees empty vault and is blocked from User A's document metadata, content, edit, or delete
    assert client.get("/api/v1/documents", headers=headers_b).json()["data"]["documents"] == []
    assert client.get(f"/api/v1/documents/{doc_id}", headers=headers_b).status_code == 403
    assert client.get(f"/api/v1/documents/{doc_id}/content", headers=headers_b).status_code == 403
    assert (
        client.patch(
            f"/api/v1/documents/{doc_id}",
            headers=headers_b,
            json={"title": "Hacked"},
        ).status_code
        == 403
    )
    assert client.delete(f"/api/v1/documents/{doc_id}", headers=headers_b).status_code == 403
