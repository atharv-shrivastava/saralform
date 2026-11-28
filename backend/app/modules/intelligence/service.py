import json
from typing import Any, Optional
from app.modules.intelligence.contracts import (
    ExtractionResult,
    IntelligenceService,
    ProfileReader,
)
from app.modules.intelligence.extractor import extract_structured_fields_from_pages
from app.modules.intelligence.ocr_engine import (
    extract_pages_text,
    inspect_document_quality,
)


class SaralFormIntelligenceService(IntelligenceService):
    """
    Phase 5+ Modular OCR & Structured Extraction Implementation.
    - Inspects document quality (blur, low-res, blank/unreadable pages).
    - Extracts text via PyMuPDF / python-docx / openpyxl / modular OCR engine.
    - Parses structured fields with confidence calibration & source evidence.
    - Never marks extracted values as verified without explicit user review.
    """

    def __init__(self, profile_reader: ProfileReader):
        self.profile_reader = profile_reader

    def extract_document(
        self,
        *,
        user_id: str,
        document_id: str,
        mime_type: str,
        private_read_url: str,
        storage_path: Optional[str] = None,
    ) -> ExtractionResult:
        if not storage_path:
            return ExtractionResult(
                documentId=document_id,
                provider="saralform-ocr",
                model=None,
                language="en",
                status="FAILED",
                fields=[],
                errorCode="NOT_FOUND",
                errorMessage="Private file path missing for OCR processing.",
            )

        quality = inspect_document_quality(storage_path, mime_type)
        if quality.is_unreadable:
            return ExtractionResult(
                documentId=document_id,
                provider="saralform-ocr",
                model=quality.checked_engine,
                language="en",
                status="FAILED",
                fields=[],
                rawTextRef=json.dumps({"quality": quality.to_dict()}),
                errorCode="EXTRACTION_NO_TEXT",
                errorMessage=" ".join(quality.warnings) or "Document could not be decoded.",
            )

        pages, extract_warnings = extract_pages_text(storage_path, mime_type)
        all_warnings = list(dict.fromkeys(quality.warnings + extract_warnings))
        quality.warnings = all_warnings

        candidates, suggested_category, pipeline_name = extract_structured_fields_from_pages(
            pages, quality
        )

        raw_preview = "\n".join(p.text for p in pages if p.text)[:800]
        raw_meta = json.dumps(
            {
                "quality": quality.to_dict(),
                "warnings": all_warnings,
                "textPreview": raw_preview,
            }
        )

        if not pages or not any(p.text.strip() for p in pages):
            msg = (
                " ".join(all_warnings)
                if all_warnings
                else "No readable text found in document. You can add verified fields manually below."
            )
            return ExtractionResult(
                documentId=document_id,
                provider=pipeline_name if pipeline_name != "none" else "saralform-ocr",
                model=quality.checked_engine,
                language="en",
                status="REVIEW_REQUIRED",
                fields=[],
                suggestedCategory=suggested_category,
                rawTextRef=raw_meta,
                errorCode="EXTRACTION_NO_TEXT",
                errorMessage=msg,
            )

        low_conf_only = bool(candidates) and all(c.confidence < 0.7 for c in candidates)
        result_status = "PARTIALLY_EXTRACTED" if (low_conf_only or quality.is_blurry) else "REVIEW_REQUIRED"

        warn_msg = " ".join(all_warnings) if all_warnings else None
        if not candidates and not warn_msg:
            warn_msg = "Text extracted, but no structured key-value fields matched automatically. Add fields manually below."

        return ExtractionResult(
            documentId=document_id,
            provider=pipeline_name,
            model="gemini-2.5-flash" if "gemini" in pipeline_name else "deterministic-canonical-v1",
            language="en",
            status=result_status,
            fields=candidates,
            suggestedCategory=suggested_category,
            rawTextRef=raw_meta,
            errorCode="LOW_CONFIDENCE" if low_conf_only else None,
            errorMessage=warn_msg,
        )

    def map_form_fields(
        self,
        *,
        user_id: str,
        page: dict[str, str],
        fields: list[dict[str, Any]],
    ) -> dict[str, Any]:
        # Baseline verified-only matcher (expanded with full AI semantic mapping in Phase 6)
        approved = self.profile_reader.get_approved_values(user_id)
        by_key = {a.canonicalKey: a for a in approved}

        mappings = []
        for candidate in fields:
            label_text = " ".join(
                str(candidate.get(k) or "")
                for k in ("label", "associatedLabel", "name", "id", "placeholder", "autocomplete")
            ).lower()
            matched = None
            for item in approved:
                if item.canonicalKey.replace("_", " ") in label_text or any(
                    alias.lower() in label_text for alias in item.aliases
                ):
                    matched = item
                    break

            if matched and matched.value is not None:
                mappings.append(
                    {
                        "candidateId": candidate["candidateId"],
                        "canonicalKey": matched.canonicalKey,
                        "sourceFieldKey": matched.canonicalKey,
                        "value": matched.value,
                        "confidence": 0.92,
                        "status": "READY",
                        "reasonCode": None,
                        "reason": "Matched verified General Profile value via canonical alias.",
                    }
                )
            else:
                mappings.append(
                    {
                        "candidateId": candidate["candidateId"],
                        "canonicalKey": None,
                        "sourceFieldKey": None,
                        "value": None,
                        "confidence": 0.0,
                        "status": "SKIPPED",
                        "reasonCode": "LOW_CONFIDENCE" if by_key else "VALIDATION_ERROR",
                        "reason": "No verified General Profile value matched this field.",
                    }
                )
        return {"mappings": mappings}
