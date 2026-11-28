import hashlib
import io
import re
import zipfile
from dataclasses import dataclass
from pathlib import Path
from typing import Optional
from fastapi import status
from app.contracts import ALLOWED_MIME_TYPES
from app.core.config import settings
from app.core.envelope import ApiError


@dataclass
class ValidatedFile:
    sanitized_filename: str
    mime_type: str
    size_bytes: int
    page_count: Optional[int]
    checksum: str


def sanitize_filename(filename: Optional[str]) -> str:
    base = Path(filename or "document").name
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "_", base).strip("._")
    if not cleaned:
        cleaned = "document"
    return cleaned[:160]


def _detect_executable_or_forbidden(data: bytes) -> bool:
    if data.startswith(b"MZ") or data.startswith(b"\x7fELF"):
        return True
    if data[:4] in (b"\xfe\xed\xfa\xce", b"\xfe\xed\xfa\xcf", b"\xca\xfe\xba\xbe", b"\xcf\xfa\xed\xfe"):
        return True
    if data.lstrip().startswith((b"#!/", b"<script", b"<!DOCTYPE html", b"<html")):
        return True
    return False


def _inspect_pdf(data: bytes) -> int:
    if b"obj" not in data or b"endobj" not in data:
        raise ApiError(
            code="FILE_TYPE_UNSUPPORTED",
            message="The uploaded PDF appears corrupt or incomplete.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    page_matches = re.findall(rb"/Type\s*/Page(?![a-zA-Z])", data)
    if page_matches:
        return len(page_matches)

    count_matches = re.findall(rb"/Count\s+(\d+)", data)
    if count_matches:
        return max(int(c) for c in count_matches)
    return 1


def _detect_ooxml_mime(data: bytes) -> str:
    try:
        with zipfile.ZipFile(io.BytesIO(data), "r") as zf:
            names = set(zf.namelist())
            if "[Content_Types].xml" not in names:
                raise ApiError(
                    code="FILE_TYPE_UNSUPPORTED",
                    message="Unsupported archive format. Only DOCX and XLSX documents are accepted.",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            if any(name.startswith("word/") for name in names):
                return "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            if any(name.startswith("xl/") for name in names):
                return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    except zipfile.BadZipFile:
        raise ApiError(
            code="FILE_TYPE_UNSUPPORTED",
            message="Corrupt DOCX/XLSX archive could not be read.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    raise ApiError(
        code="FILE_TYPE_UNSUPPORTED",
        message="Unsupported OOXML archive. Accepted formats: PDF, JPG, PNG, WEBP, DOCX, XLSX, TXT.",
        status_code=status.HTTP_400_BAD_REQUEST,
    )


def _is_valid_plain_text(data: bytes) -> bool:
    if b"\x00" in data:
        return False
    try:
        data.decode("utf-8")
        return True
    except UnicodeDecodeError:
        # Allow valid ISO-8859-1 / Windows-1252 printable text only if mostly printable
        printable = sum(1 for b in data[:4096] if b in (9, 10, 13) or 32 <= b <= 126 or b >= 160)
        return (printable / max(1, min(len(data), 4096))) > 0.90


def validate_uploaded_file(
    *,
    filename: Optional[str],
    declared_content_type: Optional[str],
    data: bytes,
) -> ValidatedFile:
    if not data:
        raise ApiError(
            code="VALIDATION_ERROR",
            message="Uploaded file is empty.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    max_bytes = settings.MAX_FILE_SIZE_MB * 1024 * 1024
    if len(data) > max_bytes:
        raise ApiError(
            code="FILE_TOO_LARGE",
            message=f"File exceeds the {settings.MAX_FILE_SIZE_MB} MB size limit.",
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
        )

    if _detect_executable_or_forbidden(data):
        raise ApiError(
            code="FILE_TYPE_UNSUPPORTED",
            message="Executable or script files are strictly rejected. Supported formats: PDF, JPG/JPEG, PNG, WEBP, DOCX, XLSX, TXT.",
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
        )

    safe_name = sanitize_filename(filename)
    ext = Path(safe_name).suffix.lower()
    page_count: Optional[int] = None
    detected_mime: Optional[str] = None

    if data.startswith(b"%PDF-"):
        detected_mime = "application/pdf"
        page_count = _inspect_pdf(data)
        if page_count > settings.MAX_PDF_PAGES:
            raise ApiError(
                code="FILE_TOO_LARGE",
                message=f"PDF has {page_count} pages, exceeding the {settings.MAX_PDF_PAGES}-page limit.",
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            )
    elif data.startswith(b"\xff\xd8\xff"):
        detected_mime = "image/jpeg"
        page_count = 1
    elif data.startswith(b"\x89PNG\r\n\x1a\n"):
        detected_mime = "image/png"
        page_count = 1
    elif len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        detected_mime = "image/webp"
        page_count = 1
    elif data.startswith(b"PK\x03\x04"):
        detected_mime = _detect_ooxml_mime(data)
    elif (ext == ".txt" or (declared_content_type or "").startswith("text/plain")) and _is_valid_plain_text(data):
        detected_mime = "text/plain"
        page_count = 1

    if not detected_mime or detected_mime not in ALLOWED_MIME_TYPES:
        raise ApiError(
            code="FILE_TYPE_UNSUPPORTED",
            message="Unsupported or unreadable file signature. Accepted formats: PDF, JPG/JPEG, PNG, WEBP, DOCX, XLSX, TXT.",
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
        )

    checksum = hashlib.sha256(data).hexdigest()
    return ValidatedFile(
        sanitized_filename=safe_name,
        mime_type=detected_mime,
        size_bytes=len(data),
        page_count=page_count,
        checksum=checksum,
    )
