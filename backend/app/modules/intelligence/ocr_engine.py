from abc import ABC, abstractmethod
from dataclasses import dataclass, field
import io
import os
from pathlib import Path
import shutil
from typing import Optional
from app.core.config import settings


@dataclass
class OCRPageResult:
    page: int
    text: str
    confidence: float
    engine: str
    warnings: list[str] = field(default_factory=list)
    sheet_name: Optional[str] = None


@dataclass
class DocumentQualityReport:
    quality_score: float
    is_blurry: bool
    is_low_resolution: bool
    is_unreadable: bool
    is_empty: bool
    warnings: list[str] = field(default_factory=list)
    page_count: int = 1
    checked_engine: str = "opencv+fitz"

    def to_dict(self) -> dict:
        return {
            "qualityScore": round(self.quality_score, 2),
            "isBlurry": self.is_blurry,
            "isLowResolution": self.is_low_resolution,
            "isUnreadable": self.is_unreadable,
            "isEmpty": self.is_empty,
            "warnings": self.warnings,
            "pageCount": self.page_count,
            "checkedEngine": self.checked_engine,
        }


class BaseOCREngine(ABC):
    """Modular OCR engine interface so Tesseract, PaddleOCR, or cloud vision can be swapped cleanly."""

    name: str = "base"

    @abstractmethod
    def is_available(self) -> bool:
        raise NotImplementedError

    @abstractmethod
    def extract_image_bytes(self, image_bytes: bytes, page: int = 1) -> OCRPageResult:
        raise NotImplementedError


def _find_tesseract_cmd() -> Optional[str]:
    in_path = shutil.which("tesseract")
    if in_path:
        return in_path
    candidates = [
        r"C:\Program Files\Tesseract-OCR\tesseract.exe",
        r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
        "/usr/bin/tesseract",
        "/usr/local/bin/tesseract",
    ]
    for candidate in candidates:
        if os.path.isfile(candidate):
            return candidate
    return None


def preprocess_image_for_ocr(image_bytes: bytes):
    """Enhance grayscale contrast and upscale small scans using OpenCV & Pillow."""
    import cv2
    import numpy as np
    from PIL import Image

    arr = np.frombuffer(image_bytes, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        pil_img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        img = cv2.cvtColor(np.array(pil_img), cv2.COLOR_RGB2BGR)

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    height, width = gray.shape[:2]
    if width < 1000:
        scale = min(2.0, 1200.0 / max(1, width))
        gray = cv2.resize(gray, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)

    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    enhanced = clahe.apply(gray)
    return Image.fromarray(enhanced)


class TesseractOCREngine(BaseOCREngine):
    name = "tesseract"

    def __init__(self):
        self._cmd = _find_tesseract_cmd()

    def is_available(self) -> bool:
        return self._cmd is not None

    def extract_image_bytes(self, image_bytes: bytes, page: int = 1) -> OCRPageResult:
        if not self._cmd:
            return OCRPageResult(
                page=page,
                text="",
                confidence=0.0,
                engine="tesseract-unavailable",
                warnings=["Tesseract binary is not installed on the server."],
            )
        import pytesseract
        from pytesseract import Output

        pytesseract.pytesseract.tesseract_cmd = self._cmd
        processed = preprocess_image_for_ocr(image_bytes)
        data = pytesseract.image_to_data(processed, output_type=Output.DICT)
        words: list[str] = []
        confs: list[float] = []
        n_boxes = len(data.get("text", []))
        for i in range(n_boxes):
            word = (data["text"][i] or "").strip()
            conf_raw = str(data["conf"][i])
            try:
                conf_val = float(conf_raw)
            except ValueError:
                conf_val = -1.0
            if word:
                words.append(word)
                if conf_val >= 0:
                    confs.append(conf_val / 100.0)

        text_plain = pytesseract.image_to_string(processed).strip()
        final_text = text_plain if text_plain else " ".join(words).strip()
        avg_conf = (sum(confs) / len(confs)) if confs else (0.72 if final_text else 0.0)
        warnings = []
        if avg_conf < 0.7 and final_text:
            warnings.append("Low OCR word confidence detected; review extracted text carefully.")
        return OCRPageResult(
            page=page,
            text=final_text,
            confidence=round(min(0.98, max(0.0, avg_conf)), 2),
            engine=self.name,
            warnings=warnings,
        )


class PaddleOCREngine(BaseOCREngine):
    """Modular adapter for PaddleOCR when installed in the environment."""

    name = "paddleocr"

    def is_available(self) -> bool:
        try:
            import paddleocr  # noqa: F401
            return True
        except ImportError:
            return False

    def extract_image_bytes(self, image_bytes: bytes, page: int = 1) -> OCRPageResult:
        if not self.is_available():
            return OCRPageResult(
                page=page,
                text="",
                confidence=0.0,
                engine="paddleocr-unavailable",
                warnings=["PaddleOCR package is not installed in this environment."],
            )
        import numpy as np
        from PIL import Image
        from paddleocr import PaddleOCR

        ocr = PaddleOCR(use_angle_cls=True, lang="en", show_log=False)
        img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        result = ocr.ocr(np.array(img), cls=True)
        lines: list[str] = []
        confs: list[float] = []
        for block in result or []:
            for item in block or []:
                if len(item) >= 2 and isinstance(item[1], (list, tuple)):
                    lines.append(str(item[1][0]))
                    confs.append(float(item[1][1]))
        avg_conf = (sum(confs) / len(confs)) if confs else 0.0
        return OCRPageResult(
            page=page,
            text="\n".join(lines),
            confidence=round(avg_conf, 2),
            engine=self.name,
        )


class GeminiVisionOCREngine(BaseOCREngine):
    """Optional Gemini Vision OCR fallback when GEMINI_API_KEY is configured."""

    name = "gemini-vision-ocr"

    def is_available(self) -> bool:
        return bool(settings.GEMINI_API_KEY and settings.GEMINI_API_KEY.strip())

    def extract_image_bytes(self, image_bytes: bytes, page: int = 1) -> OCRPageResult:
        if not self.is_available():
            return OCRPageResult(
                page=page,
                text="",
                confidence=0.0,
                engine="gemini-unavailable",
                warnings=["GEMINI_API_KEY not configured."],
            )
        try:
            from google import genai
            from google.genai import types

            client = genai.Client(api_key=settings.GEMINI_API_KEY.strip())
            mime = "image/png"
            if image_bytes.startswith(b"\xff\xd8\xff"):
                mime = "image/jpeg"
            elif len(image_bytes) >= 12 and image_bytes[:4] == b"RIFF":
                mime = "image/webp"

            response = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=[
                    types.Part.from_bytes(data=image_bytes, mime_type=mime),
                    "Transcribe all legible key-value text lines from this document image verbatim. Output plain text lines only.",
                ],
            )
            text = (response.text or "").strip()
            return OCRPageResult(
                page=page,
                text=text,
                confidence=0.86 if text else 0.0,
                engine=self.name,
            )
        except Exception as exc:
            return OCRPageResult(
                page=page,
                text="",
                confidence=0.0,
                engine="gemini-error",
                warnings=[f"Gemini Vision OCR failed: {str(exc)[:140]}"],
            )


def get_ocr_engine(preferred: Optional[str] = None) -> Optional[BaseOCREngine]:
    engine_name = (preferred or settings.OCR_ENGINE or "tesseract").strip().lower()
    candidates: list[BaseOCREngine] = []
    if engine_name == "paddleocr":
        candidates = [PaddleOCREngine(), TesseractOCREngine(), GeminiVisionOCREngine()]
    elif engine_name == "gemini":
        candidates = [GeminiVisionOCREngine(), TesseractOCREngine()]
    else:
        candidates = [TesseractOCREngine(), PaddleOCREngine(), GeminiVisionOCREngine()]

    for engine in candidates:
        if engine.is_available():
            return engine
    return None


def _inspect_image_quality(raw_bytes: bytes) -> DocumentQualityReport:
    import cv2
    import numpy as np
    from PIL import Image

    warnings: list[str] = []
    is_blurry = False
    is_low_res = False
    is_unreadable = False

    try:
        arr = np.frombuffer(raw_bytes, dtype=np.uint8)
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if img is None:
            pil_img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
            img = cv2.cvtColor(np.array(pil_img), cv2.COLOR_RGB2BGR)

        height, width = img.shape[:2]
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        laplacian_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
        brightness = float(gray.mean())

        score = 1.0
        if min(width, height) < 300:
            is_low_res = True
            score -= 0.25
            warnings.append(
                f"Low resolution image ({width}x{height}px). Upload a higher resolution scan for better accuracy."
            )

        if laplacian_var < 60.0:
            is_blurry = True
            score -= 0.35
            warnings.append(
                "Document image appears blurry or low-contrast; extracted values may need manual verification."
            )

        if brightness < 35.0:
            score -= 0.2
            warnings.append("Image is very dark / underexposed.")
        elif brightness > 248.0:
            score -= 0.2
            warnings.append("Image appears washed out / nearly blank.")

        return DocumentQualityReport(
            quality_score=max(0.1, min(1.0, score)),
            is_blurry=is_blurry,
            is_low_resolution=is_low_res,
            is_unreadable=is_unreadable,
            is_empty=brightness > 252.0,
            warnings=warnings,
            page_count=1,
            checked_engine="opencv+pillow",
        )
    except Exception as exc:
        return DocumentQualityReport(
            quality_score=0.0,
            is_blurry=False,
            is_low_resolution=False,
            is_unreadable=True,
            is_empty=True,
            warnings=[f"Could not decode image: {str(exc)[:120]}"],
            page_count=1,
            checked_engine="opencv+pillow",
        )


def inspect_document_quality(storage_path: str, mime_type: str) -> DocumentQualityReport:
    """Analyze readability, resolution, sharpness, and missing/blank pages."""
    path = Path(storage_path)
    if not path.is_file():
        return DocumentQualityReport(
            quality_score=0.0,
            is_blurry=False,
            is_low_resolution=False,
            is_unreadable=True,
            is_empty=True,
            warnings=["Stored file could not be opened."],
            page_count=0,
        )

    raw_bytes = path.read_bytes()
    if mime_type.startswith("image/"):
        return _inspect_image_quality(raw_bytes)

    if mime_type == "application/pdf":
        try:
            import fitz

            with fitz.open(stream=raw_bytes, filetype="pdf") as pdf_doc:
                page_count = len(pdf_doc)
                if page_count == 0:
                    return DocumentQualityReport(
                        quality_score=0.0,
                        is_blurry=False,
                        is_low_resolution=False,
                        is_unreadable=True,
                        is_empty=True,
                        warnings=["PDF contains zero pages."],
                        page_count=0,
                        checked_engine="pymupdf",
                    )

                warnings: list[str] = []
                text_pages = 0
                blank_pages = 0
                for idx, page in enumerate(pdf_doc, start=1):
                    txt = (page.get_text("text") or "").strip()
                    imgs = page.get_images(full=False)
                    if len(txt) >= 15:
                        text_pages += 1
                    elif not imgs:
                        blank_pages += 1
                        warnings.append(f"Page {idx} appears blank or has minimal content.")

                if text_pages == 0 and blank_pages == page_count:
                    return DocumentQualityReport(
                        quality_score=0.2,
                        is_blurry=False,
                        is_low_resolution=False,
                        is_unreadable=False,
                        is_empty=True,
                        warnings=warnings or ["PDF contains no readable text or images."],
                        page_count=page_count,
                        checked_engine="pymupdf",
                    )

                score = 0.96 if text_pages > 0 else 0.75
                if text_pages == 0:
                    warnings.append(
                        "Scanned/image-only PDF detected (no embedded text layer); OCR required."
                    )
                if blank_pages > 0:
                    score -= 0.15

                return DocumentQualityReport(
                    quality_score=max(0.2, score),
                    is_blurry=False,
                    is_low_resolution=False,
                    is_unreadable=False,
                    is_empty=False,
                    warnings=warnings,
                    page_count=page_count,
                    checked_engine="pymupdf",
                )
        except Exception:
            return DocumentQualityReport(
                quality_score=0.65,
                is_blurry=False,
                is_low_resolution=False,
                is_unreadable=False,
                is_empty=False,
                warnings=["Could not inspect full PDF structure; attempting fallback parser."],
                page_count=1,
                checked_engine="pypdf-fallback",
            )

    return DocumentQualityReport(
        quality_score=0.95 if raw_bytes else 0.0,
        is_blurry=False,
        is_low_resolution=False,
        is_unreadable=False,
        is_empty=len(raw_bytes) == 0,
        warnings=[],
        page_count=1,
        checked_engine="native-parser",
    )


def extract_pages_text(
    storage_path: str,
    mime_type: str,
    *,
    ocr_engine_name: Optional[str] = None,
) -> tuple[list[OCRPageResult], list[str]]:
    """Extract cleaned text per page/sheet across PDF, images, DOCX, XLSX, and TXT."""
    path = Path(storage_path)
    raw_bytes = path.read_bytes()
    warnings: list[str] = []
    pages: list[OCRPageResult] = []
    ocr_engine = get_ocr_engine(ocr_engine_name)

    if mime_type == "text/plain":
        try:
            decoded = raw_bytes.decode("utf-8")
        except UnicodeDecodeError:
            decoded = raw_bytes.decode("cp1252", errors="replace")
        pages.append(
            OCRPageResult(page=1, text=decoded.strip(), confidence=0.98, engine="plain-text")
        )
        return pages, warnings

    if mime_type == "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
        from docx import Document as DocxDocument

        doc = DocxDocument(io.BytesIO(raw_bytes))
        lines: list[str] = [p.text.strip() for p in doc.paragraphs if p.text and p.text.strip()]
        for table in doc.tables:
            for row in table.rows:
                cells = [c.text.strip() for c in row.cells if c.text and c.text.strip()]
                if len(cells) >= 2:
                    lines.append(f"{cells[0]}: {' '.join(cells[1:])}")
                elif cells:
                    lines.append(cells[0])
        pages.append(
            OCRPageResult(page=1, text="\n".join(lines), confidence=0.97, engine="python-docx")
        )
        return pages, warnings

    if mime_type == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
        import openpyxl

        wb = openpyxl.load_workbook(io.BytesIO(raw_bytes), data_only=True, read_only=True)
        for sheet_idx, sheet_name in enumerate(wb.sheetnames, start=1):
            ws = wb[sheet_name]
            lines = []
            for row in ws.iter_rows(values_only=True):
                non_empty = [str(cell).strip() for cell in row if cell is not None and str(cell).strip()]
                if len(non_empty) >= 2:
                    lines.append(f"{non_empty[0]}: {' '.join(non_empty[1:])}")
                elif non_empty:
                    lines.append(non_empty[0])
            pages.append(
                OCRPageResult(
                    page=sheet_idx,
                    text="\n".join(lines),
                    confidence=0.96,
                    engine="openpyxl",
                    sheet_name=sheet_name,
                )
            )
        return pages, warnings

    if mime_type.startswith("image/"):
        if ocr_engine is None:
            warnings.append(
                "No OCR binary (Tesseract/PaddleOCR) or Gemini Vision key configured on host for image text extraction."
            )
            return pages, warnings
        res = ocr_engine.extract_image_bytes(raw_bytes, page=1)
        warnings.extend(res.warnings)
        if res.text:
            pages.append(res)
        return pages, warnings

    if mime_type == "application/pdf":
        extracted_via_fitz = False
        try:
            import fitz

            with fitz.open(stream=raw_bytes, filetype="pdf") as pdf_doc:
                extracted_via_fitz = True
                for idx, page in enumerate(pdf_doc, start=1):
                    text = (page.get_text("text") or "").strip()
                    if len(text) >= 15:
                        pages.append(
                            OCRPageResult(page=idx, text=text, confidence=0.96, engine="pymupdf")
                        )
                    else:
                        if ocr_engine is not None:
                            pix = page.get_pixmap(dpi=200)
                            ocr_res = ocr_engine.extract_image_bytes(pix.tobytes("png"), page=idx)
                            warnings.extend(ocr_res.warnings)
                            if ocr_res.text:
                                pages.append(ocr_res)
                        else:
                            warnings.append(
                                f"Page {idx} is scanned/image-only and no local OCR binary or Gemini key is configured."
                            )
        except Exception:
            extracted_via_fitz = False

        if not extracted_via_fitz:
            try:
                from pypdf import PdfReader

                reader = PdfReader(io.BytesIO(raw_bytes))
                for idx, page in enumerate(reader.pages, start=1):
                    txt = (page.extract_text() or "").strip()
                    if txt:
                        pages.append(
                            OCRPageResult(page=idx, text=txt, confidence=0.94, engine="pypdf")
                        )
            except Exception as exc:
                warnings.append(f"PDF extraction fallback error: {str(exc)[:120]}")

        return pages, warnings

    warnings.append(f"Unsupported MIME type for text extraction: {mime_type}")
    return pages, warnings
