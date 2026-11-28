from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any, Literal, Optional
from fastapi import status
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.envelope import ApiError
from app.core.security import create_signed_document_token
from app.models.document import Document
from app.models.profile import ProfileFieldValue


@dataclass
class ApprovedProfileValue:
    canonicalKey: str
    value: Any
    verificationStatus: Literal["USER_VERIFIED", "DOCUMENT_VERIFIED"]
    displayValue: Optional[str] = None
    aliases: list[str] = field(default_factory=list)
    sourceDocumentId: Optional[str] = None


@dataclass
class OwnedDocumentForProcessing:
    documentId: str
    mimeType: str
    privateReadUrl: str
    storagePath: str
    originalFilename: str
    category: str


@dataclass
class ExtractionCandidatePayload:
    canonicalKey: Optional[str]
    rawLabel: str
    rawValue: Optional[str]
    normalizedValue: Optional[str]
    confidence: float
    evidence: dict[str, Any]
    reviewStatus: str = "PENDING_REVIEW"
    scope: str = "DOCUMENT_SPECIFIC"


@dataclass
class ExtractionResult:
    documentId: str
    provider: str
    model: Optional[str]
    language: Optional[str]
    status: Literal["REVIEW_REQUIRED", "COMPLETED", "PARTIALLY_EXTRACTED", "FAILED"]
    fields: list[ExtractionCandidatePayload] = field(default_factory=list)
    suggestedCategory: Optional[str] = None
    rawTextRef: Optional[str] = None
    errorCode: Optional[str] = None
    errorMessage: Optional[str] = None


class ProfileReader(ABC):
    @abstractmethod
    def get_approved_values(
        self, user_id: str, keys: Optional[list[str]] = None
    ) -> list[ApprovedProfileValue]:
        raise NotImplementedError


class DocumentStorageReader(ABC):
    @abstractmethod
    def get_owned_document_for_processing(
        self, user_id: str, document_id: str
    ) -> OwnedDocumentForProcessing:
        raise NotImplementedError


class IntelligenceService(ABC):
    @abstractmethod
    def extract_document(
        self,
        *,
        user_id: str,
        document_id: str,
        mime_type: str,
        private_read_url: str,
        storage_path: Optional[str] = None,
    ) -> ExtractionResult:
        raise NotImplementedError

    @abstractmethod
    def map_form_fields(
        self,
        *,
        user_id: str,
        page: dict[str, str],
        fields: list[dict[str, Any]],
    ) -> dict[str, Any]:
        raise NotImplementedError


class SqlAlchemyProfileReader(ProfileReader):
    """Workstream 1 adapter exposing only user-approved General Profile values to Workstream 2."""

    def __init__(self, db: Session):
        self.db = db

    def get_approved_values(
        self, user_id: str, keys: Optional[list[str]] = None
    ) -> list[ApprovedProfileValue]:
        query = self.db.query(ProfileFieldValue).filter(
            ProfileFieldValue.user_id == user_id,
            ProfileFieldValue.verification_status.in_(["USER_VERIFIED", "DOCUMENT_VERIFIED"]),
        )
        if keys:
            query = query.filter(ProfileFieldValue.canonical_key.in_(keys))

        rows = query.all()
        results: list[ApprovedProfileValue] = []
        for row in rows:
            if row.value_json is None and not row.display_value:
                continue
            status_val: Literal["USER_VERIFIED", "DOCUMENT_VERIFIED"] = (
                "USER_VERIFIED"
                if row.verification_status == "USER_VERIFIED"
                else "DOCUMENT_VERIFIED"
            )
            results.append(
                ApprovedProfileValue(
                    canonicalKey=row.canonical_key,
                    value=row.value_json,
                    displayValue=row.display_value,
                    verificationStatus=status_val,
                    aliases=list(row.aliases_json or []),
                    sourceDocumentId=row.source_document_id,
                )
            )
        return results


class LocalDocumentStorageReader(DocumentStorageReader):
    """Workstream 1 adapter providing owner-verified private read URLs to Workstream 2."""

    def __init__(self, db: Session):
        self.db = db

    def get_owned_document_for_processing(
        self, user_id: str, document_id: str
    ) -> OwnedDocumentForProcessing:
        doc = (
            self.db.query(Document)
            .filter(Document.id == document_id, Document.user_id == user_id)
            .first()
        )
        if not doc:
            raise ApiError(
                code="FORBIDDEN",
                message="Document not found or access denied.",
                status_code=status.HTTP_403_FORBIDDEN,
            )

        signed_token, _ = create_signed_document_token(user_id=user_id, document_id=doc.id)
        private_url = f"{settings.API_V1_STR}/documents/{doc.id}/content?token={signed_token}"
        return OwnedDocumentForProcessing(
            documentId=doc.id,
            mimeType=doc.mime_type,
            privateReadUrl=private_url,
            storagePath=doc.storage_path,
            originalFilename=doc.original_filename,
            category=doc.category,
        )
