from dataclasses import asdict
from typing import Any, Optional
from urllib.parse import urljoin

import httpx

from app.contracts import DATA_SCOPES
from app.core.config import settings
from app.modules.intelligence.contracts import (
    ExtractionCandidatePayload,
    ExtractionResult,
    IntelligenceService,
    ProfileReader,
)


class RemoteIntelligenceService(IntelligenceService):
    """Authenticated adapter from FastAPI core to the private Node intelligence service."""

    def __init__(self, profile_reader: ProfileReader):
        self.profile_reader = profile_reader
        self.base_url = settings.INTELLIGENCE_SERVICE_URL.rstrip("/")
        self.token = settings.INTELLIGENCE_INTERNAL_TOKEN
        self.timeout = httpx.Timeout(settings.INTELLIGENCE_SERVICE_TIMEOUT_SECONDS, connect=5.0)

    def _approved_values(self, user_id: str) -> list[dict[str, Any]]:
        return [asdict(item) for item in self.profile_reader.get_approved_values(user_id)]

    def _post(self, path: str, payload: dict[str, Any]) -> dict[str, Any]:
        try:
            response = httpx.post(
                f"{self.base_url}{path}",
                json=payload,
                headers={"Authorization": f"Bearer {self.token}"},
                timeout=self.timeout,
            )
            response.raise_for_status()
            body = response.json()
            data = body.get("data") if isinstance(body, dict) else None
            if not isinstance(data, dict):
                raise RuntimeError("Intelligence service returned an invalid response envelope.")
            return data
        except httpx.HTTPStatusError as exc:
            raise RuntimeError(
                f"Intelligence service rejected the request (HTTP {exc.response.status_code})."
            ) from exc
        except (httpx.RequestError, ValueError) as exc:
            raise RuntimeError("The private intelligence service is unavailable.") from exc

    def map_form_fields(
        self, *, user_id: str, page: dict[str, str], fields: list[dict[str, Any]]
    ) -> dict[str, Any]:
        return self._post(
            "/internal/form-map",
            {
                "userId": user_id,
                "page": page,
                "fields": fields,
                "approvedValues": self._approved_values(user_id),
            },
        )

    def extract_document(
        self,
        *,
        user_id: str,
        document_id: str,
        mime_type: str,
        private_read_url: str,
        storage_path: Optional[str] = None,
    ) -> ExtractionResult:
        absolute_private_url = urljoin(
            settings.CORE_API_INTERNAL_URL.rstrip("/") + "/",
            private_read_url.lstrip("/"),
        )
        result = self._post(
            "/internal/extract",
            {
                "userId": user_id,
                "documentId": document_id,
                "mimeType": mime_type,
                "privateReadUrl": absolute_private_url,
                "approvedValues": self._approved_values(user_id),
            },
        )

        valid_statuses = {"REVIEW_REQUIRED", "COMPLETED", "PARTIALLY_EXTRACTED", "FAILED"}
        status_value = result.get("status")
        if status_value not in valid_statuses:
            status_value = "REVIEW_REQUIRED"

        fields: list[ExtractionCandidatePayload] = []
        for item in result.get("fields") or []:
            if not isinstance(item, dict):
                continue
            canonical_key = item.get("canonicalKey")
            if not isinstance(canonical_key, str):
                canonical_key = None
            scope = item.get("scope")
            if scope not in DATA_SCOPES:
                scope = "DOCUMENT_SPECIFIC"
            evidence = item.get("evidence")
            if not isinstance(evidence, dict):
                evidence = {}
            try:
                confidence = min(1.0, max(0.0, float(item.get("confidence", 0.0))))
            except (TypeError, ValueError):
                confidence = 0.0
            fields.append(
                ExtractionCandidatePayload(
                    canonicalKey=canonical_key,
                    rawLabel=str(item.get("rawLabel") or "Extracted Field")[:255],
                    rawValue=str(item["rawValue"]) if item.get("rawValue") is not None else None,
                    normalizedValue=(
                        str(item["normalizedValue"])
                        if item.get("normalizedValue") is not None
                        else None
                    ),
                    confidence=confidence,
                    evidence=evidence,
                    reviewStatus="PENDING_REVIEW",
                    scope=scope,
                )
            )

        warnings = result.get("warnings") or []
        warning_text = " ".join(str(value) for value in warnings if value)
        return ExtractionResult(
            documentId=document_id,
            provider=str(result.get("provider") or "formsaathi-typescript-intelligence"),
            model=str(result["model"]) if result.get("model") else None,
            language=str(result.get("detectedLanguage") or "unknown"),
            status=status_value,
            fields=fields,
            suggestedCategory=(
                str(result["suggestedDocumentType"])
                if result.get("suggestedDocumentType")
                else None
            ),
            rawTextRef=str(result["rawTextRef"])[:255] if result.get("rawTextRef") else None,
            errorCode=str(result["errorCode"]) if result.get("errorCode") else None,
            errorMessage=warning_text or None,
        )
