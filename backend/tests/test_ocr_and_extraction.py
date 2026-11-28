import io
import fitz
import openpyxl
from docx import Document as DocxDocument
from PIL import Image, ImageFilter

from app.modules.intelligence import ocr_engine
from app.modules.intelligence.ocr_engine import OCRPageResult


def _register_and_headers(client, email: str):
    res = client.post(
        "/api/v1/auth/register",
        json={"full_name": "OCR Tester", "email": email, "password": "password123"},
    )
    assert res.status_code == 201
    token = res.json()["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _create_real_pdf_bytes(lines: list[str]) -> bytes:
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    y = 72
    for line in lines:
        page.insert_text((50, y), line, fontsize=11)
        y += 20
    return doc.tobytes()


def _create_docx_bytes(paragraphs: list[str], table_rows: list[tuple[str, str]]) -> bytes:
    doc = DocxDocument()
    for p in paragraphs:
        doc.add_paragraph(p)
    table = doc.add_table(rows=len(table_rows), cols=2)
    for idx, (k, v) in enumerate(table_rows):
        table.rows[idx].cells[0].text = k
        table.rows[idx].cells[1].text = v
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def _create_xlsx_bytes(rows: list[tuple[str, str]]) -> bytes:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "CandidateInfo"
    for r in rows:
        ws.append(list(r))
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _create_blurry_lowres_png() -> bytes:
    img = Image.new("RGB", (180, 120), color=(240, 240, 240))
    blurred = img.filter(ImageFilter.GaussianBlur(radius=4))
    buf = io.BytesIO()
    blurred.save(buf, format="PNG")
    return buf.getvalue()


def test_pdf_ocr_extraction_and_facts_approval_workflow(client):
    headers = _register_and_headers(client, "ocr_pdf@example.com")
    pdf_bytes = _create_real_pdf_bytes(
        [
            "GOVERNMENT OF RAJASTHAN - INCOME CERTIFICATE",
            "Applicant Name: Ramesh Kumar",
            "Father's Name: Suresh Kumar",
            "Date of Birth: 15/08/2003",
            "Certificate Number: INC/2026/7742",
            "Annual Income: Rs. 1,20,000",
            "PIN Code: 302001",
            "PAN: ABCDE1234F",
            "Email: ramesh.kumar@example.org",
        ]
    )

    up_res = client.post(
        "/api/v1/documents/upload",
        headers=headers,
        files={"file": ("income_cert.pdf", pdf_bytes, "application/pdf")},
        data={"title": "Income Certificate", "category": "income"},
    )
    assert up_res.status_code == 202
    doc_id = up_res.json()["data"]["documentId"]

    # Fetch extracted facts via Section 5 /facts alias
    facts_res = client.get(f"/api/v1/documents/{doc_id}/facts", headers=headers)
    assert facts_res.status_code == 200
    data = facts_res.json()["data"]
    assert data["document"]["status"] == "REVIEW_REQUIRED"
    assert "pymupdf" in data["extraction"]["provider"]
    assert data["extraction"]["quality"]["qualityScore"] >= 0.85
    assert "Ramesh Kumar" in data["extraction"]["textPreview"]

    by_key = {f["canonicalKey"]: f for f in data["fields"] if f["canonicalKey"]}
    assert by_key["full_name"]["normalizedValue"] == "Ramesh Kumar"
    assert by_key["father_name"]["normalizedValue"] == "Suresh Kumar"
    assert by_key["date_of_birth"]["normalizedValue"] == "2003-08-15"
    assert by_key["certificate_number"]["normalizedValue"] == "INC/2026/7742"
    assert by_key["annual_income"]["normalizedValue"] == "120000"
    assert by_key["postal_code"]["normalizedValue"] == "302001"
    assert by_key["email"]["normalizedValue"] == "ramesh.kumar@example.org"
    assert by_key["document_number"]["normalizedValue"] == "ABCDE1234F"

    # Low/unreviewed values must NOT be auto-promoted to General Profile
    profile_before = client.get("/api/v1/profile", headers=headers).json()["data"]
    assert "annual_income" not in {f["canonicalKey"] for f in profile_before["fields"]}

    # Edit a fact via PUT /facts/{fact_id}
    income_fact_id = by_key["annual_income"]["id"]
    put_res = client.put(
        f"/api/v1/facts/{income_fact_id}",
        headers=headers,
        json={"correctedValue": "125000"},
    )
    assert put_res.status_code == 200

    # Explicitly approve & promote via POST /facts/{fact_id}/approve
    approve_res = client.post(
        f"/api/v1/facts/{income_fact_id}/approve",
        headers=headers,
        json={"promoteToProfile": True, "scope": "GENERAL_PROFILE"},
    )
    assert approve_res.status_code == 200
    profile_after = client.get("/api/v1/profile", headers=headers).json()["data"]
    pf_map = {f["canonicalKey"]: f for f in profile_after["fields"]}
    assert pf_map["annual_income"]["value"] == "125000"
    assert pf_map["annual_income"]["verificationStatus"] == "DOCUMENT_VERIFIED"

    # Re-process via POST /documents/{id}/process preserves already-reviewed decisions cleanly
    proc_res = client.post(f"/api/v1/documents/{doc_id}/process", headers=headers)
    assert proc_res.status_code == 202


def test_docx_and_xlsx_structured_extraction(client):
    headers = _register_and_headers(client, "ocr_office@example.com")

    docx_bytes = _create_docx_bytes(
        ["College Admission Summary"],
        [("Applicant Name", "Neha Sharma"), ("Board / University", "University of Delhi"), ("Percentage", "92.4%")],
    )
    up_docx = client.post(
        "/api/v1/documents",
        headers=headers,
        files={
            "file": (
                "admission.docx",
                docx_bytes,
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
        data={"category": "education"},
    )
    assert up_docx.status_code == 202
    docx_id = up_docx.json()["data"]["documentId"]
    docx_ext = client.get(f"/api/v1/documents/{docx_id}/extraction", headers=headers).json()["data"]
    docx_keys = {f["canonicalKey"]: f["normalizedValue"] for f in docx_ext["fields"]}
    assert docx_keys["full_name"] == "Neha Sharma"
    assert docx_keys["board_or_university"] == "University of Delhi"
    assert docx_keys["marks_or_percentage"] == "92.4%"

    xlsx_bytes = _create_xlsx_bytes(
        [("Institution Name", "National Institute of Technology"), ("Passing Year", "2026")]
    )
    up_xlsx = client.post(
        "/api/v1/documents",
        headers=headers,
        files={
            "file": (
                "grades.xlsx",
                xlsx_bytes,
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
        data={"category": "education"},
    )
    assert up_xlsx.status_code == 202
    xlsx_id = up_xlsx.json()["data"]["documentId"]
    xlsx_ext = client.get(f"/api/v1/documents/{xlsx_id}/extraction", headers=headers).json()["data"]
    assert any(f["evidence"].get("sheet") == "CandidateInfo" for f in xlsx_ext["fields"])
    xlsx_keys = {f["canonicalKey"]: f["normalizedValue"] for f in xlsx_ext["fields"]}
    assert xlsx_keys["institution_name"] == "National Institute of Technology"
    assert xlsx_keys["passing_year"] == "2026"


def test_image_quality_checker_and_modular_ocr_engine(client, monkeypatch):
    headers = _register_and_headers(client, "ocr_img@example.com")
    blurry_png = _create_blurry_lowres_png()

    # 1. With no local OCR binary, blurry/low-res PNG produces clear quality report & EXTRACTION_NO_TEXT
    monkeypatch.setattr(ocr_engine, "get_ocr_engine", lambda preferred=None: None)
    up_blur = client.post(
        "/api/v1/documents",
        headers=headers,
        files={"file": ("blurry_scan.png", blurry_png, "image/png")},
        data={"category": "identity"},
    )
    assert up_blur.status_code == 202
    doc_id = up_blur.json()["data"]["documentId"]
    ext = client.get(f"/api/v1/documents/{doc_id}/extraction", headers=headers).json()["data"]
    assert ext["extraction"]["errorCode"] == "EXTRACTION_NO_TEXT"
    quality = ext["extraction"]["quality"]
    assert quality["isBlurry"] is True
    assert quality["isLowResolution"] is True
    assert quality["qualityScore"] < 0.7

    # 2. Swap in a modular OCR engine and re-run via /process -> calibrates confidence lower due to blur!
    class FakeOCREngine(ocr_engine.BaseOCREngine):
        name = "mock-tesseract"

        def is_available(self) -> bool:
            return True

        def extract_image_bytes(self, image_bytes: bytes, page: int = 1) -> OCRPageResult:
            return OCRPageResult(
                page=page,
                text="Applicant Name: Karan Joshi\nPIN: 400001",
                confidence=0.82,
                engine=self.name,
            )

    monkeypatch.setattr(ocr_engine, "get_ocr_engine", lambda preferred=None: FakeOCREngine())
    proc_res = client.post(f"/api/v1/documents/{doc_id}/process", headers=headers)
    assert proc_res.status_code == 202

    ext2 = client.get(f"/api/v1/documents/{doc_id}/extraction", headers=headers).json()["data"]
    assert "mock-tesseract" in ext2["extraction"]["provider"]
    assert ext2["document"]["status"] == "PARTIALLY_EXTRACTED"
    assert len(ext2["fields"]) >= 2
    # Quality degradation on blurry/low-res scan prevents overconfident scoring
    assert all(f["confidence"] < 0.75 for f in ext2["fields"])
