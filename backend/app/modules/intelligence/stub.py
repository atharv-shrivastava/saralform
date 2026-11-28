from typing import Any, Optional
from app.modules.intelligence.contracts import (
    ExtractionResult,
    IntelligenceService,
    ProfileReader,
)


class Workstream2StubIntelligenceService(IntelligenceService):
    """
    Workstream 1 integration placeholder for Workstream 2.
    Implements the exact IntelligenceService contract without OCR or Gemini logic.
    Never fabricates extracted values or form mappings.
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
        return ExtractionResult(
            documentId=document_id,
            provider="workstream2-stub",
            model=None,
            language=None,
            status="REVIEW_REQUIRED",
            fields=[],
            suggestedCategory=None,
            rawTextRef=None,
            errorCode="EXTRACTION_NO_TEXT",
            errorMessage=(
                "Document stored safely. Workstream 2 OCR/AI extraction engine is not connected yet; "
                "you can add verified fields manually in Document Review or reprocess once Workstream 2 is mounted."
            ),
        )

    def map_form_fields(
        self,
        *,
        user_id: str,
        page: dict[str, str],
        fields: list[dict[str, Any]],
    ) -> dict[str, Any]:
        approved_values = self.profile_reader.get_approved_values(user_id)
        has_approved = len(approved_values) > 0

        mappings = []
        for candidate in fields:
            mappings.append(
                {
                    "candidateId": candidate["candidateId"],
                    "canonicalKey": None,
                    "sourceFieldKey": None,
                    "value": None,
                    "confidence": 0.0,
                    "status": "SKIPPED",
                    "reasonCode": "AI_PROVIDER_UNAVAILABLE",
                    "reason": (
                        "Workstream 2 Intelligence mapping engine is stubbed in Workstream 1"
                        + (" (verified profile values ready)." if has_approved else " (no approved profile values yet).")
                    ),
                }
            )
        return {"mappings": mappings}
