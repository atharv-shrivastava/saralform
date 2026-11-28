import json
from pathlib import Path
from typing import Dict, List, Literal, Tuple

_SPEC_PATH = Path(__file__).with_name("spec.json")
if not _SPEC_PATH.is_file():
    _SPEC_PATH = Path(__file__).resolve().parents[3] / "packages" / "contracts" / "spec.json"

with _SPEC_PATH.open("r", encoding="utf-8") as fh:
    CONTRACT_SPEC = json.load(fh)

CONTRACT_VERSION: str = CONTRACT_SPEC["contractVersion"]
API_BASE_PATH: str = CONTRACT_SPEC["apiBasePath"]
DEFAULT_MAX_FILE_SIZE_MB: int = int(CONTRACT_SPEC["defaults"]["maxFileSizeMb"])
DEFAULT_MAX_PDF_PAGES: int = int(CONTRACT_SPEC["defaults"]["maxPdfPages"])
CONFIDENCE_THRESHOLDS: Dict[str, float] = CONTRACT_SPEC["defaults"]["confidenceThresholds"]

ALLOWED_MIME_TYPES: Tuple[str, ...] = tuple(CONTRACT_SPEC["allowedMimeTypes"])
ALLOWED_INPUT_TYPES: Tuple[str, ...] = tuple(CONTRACT_SPEC["allowedInputTypes"])
EXCLUDED_INPUT_TYPES: Tuple[str, ...] = tuple(CONTRACT_SPEC["excludedInputTypes"])

ENUMS: Dict[str, List[str]] = CONTRACT_SPEC["enums"]
DOCUMENT_STATUSES = tuple(ENUMS["DocumentStatus"])
VERIFICATION_STATUSES = tuple(ENUMS["VerificationStatus"])
MAPPING_STATUSES = tuple(ENUMS["MappingStatus"])
APPLICATION_STATUSES = tuple(ENUMS["ApplicationStatus"])
SOURCE_TYPES = tuple(ENUMS["SourceType"])
EXTRACTION_REVIEW_STATUSES = tuple(ENUMS["ExtractionReviewStatus"])
DATA_SCOPES = tuple(ENUMS["DataScope"])
CONFLICT_STATUSES = tuple(ENUMS["ConflictStatus"])
CONFLICT_RESOLUTION_ACTIONS = tuple(ENUMS["ConflictResolutionAction"])
REQUIREMENT_STATUSES = tuple(ENUMS["RequirementStatus"])
JOB_STATUSES = tuple(ENUMS["JobStatus"])
DOCUMENT_CATEGORIES = tuple(ENUMS["DocumentCategory"])
ERROR_CODES = tuple(ENUMS["ErrorCode"])

CANONICAL_FIELDS: List[Dict] = CONTRACT_SPEC["canonicalFields"]
CANONICAL_FIELD_MAP: Dict[str, Dict] = {f["key"]: f for f in CANONICAL_FIELDS}
CANONICAL_FIELD_KEYS: Tuple[str, ...] = tuple(CANONICAL_FIELD_MAP.keys())

DocumentStatusLiteral = Literal[
    "UPLOADED", "PROCESSING", "REVIEW_REQUIRED", "COMPLETED", "PARTIALLY_EXTRACTED", "FAILED"
]
VerificationStatusLiteral = Literal[
    "UNVERIFIED", "USER_VERIFIED", "DOCUMENT_VERIFIED", "NEEDS_REVIEW"
]
MappingStatusLiteral = Literal["READY", "REVIEW", "SKIPPED"]
ApplicationStatusLiteral = Literal[
    "NOT_STARTED",
    "IN_PROGRESS",
    "WAITING_FOR_DOCUMENT",
    "READY_FOR_REVIEW",
    "SUBMITTED",
    "COMPLETED",
    "ABANDONED",
]
SourceTypeLiteral = Literal["USER_ENTERED", "DOCUMENT_EXTRACTED", "DERIVED"]
ExtractionReviewStatusLiteral = Literal[
    "PENDING_REVIEW", "APPROVED", "REJECTED", "DOCUMENT_ONLY", "EDITED"
]
DataScopeLiteral = Literal["GENERAL_PROFILE", "DOCUMENT_SPECIFIC"]
ConflictResolutionActionLiteral = Literal[
    "KEEP_CURRENT", "REPLACE_WITH_NEW", "KEEP_DOCUMENT_SPECIFIC", "MARK_BOTH_REVIEW"
]
RequirementStatusLiteral = Literal[
    "AVAILABLE", "MISSING", "NEEDS_UPDATE", "NEEDS_REVIEW"
]
DocumentCategoryLiteral = Literal[
    "identity", "address", "income", "education", "bank", "certificate", "other"
]
