import { z } from "zod";
export const DOCUMENT_STATUSES = [
    "UPLOADED",
    "PROCESSING",
    "REVIEW_REQUIRED",
    "COMPLETED",
    "PARTIALLY_EXTRACTED",
    "FAILED"
];
export const DocumentStatusSchema = z.enum(DOCUMENT_STATUSES);
export const VERIFICATION_STATUSES = [
    "UNVERIFIED",
    "USER_VERIFIED",
    "DOCUMENT_VERIFIED",
    "NEEDS_REVIEW"
];
export const VerificationStatusSchema = z.enum(VERIFICATION_STATUSES);
export const MAPPING_STATUSES = ["READY", "REVIEW", "SKIPPED"];
export const MappingStatusSchema = z.enum(MAPPING_STATUSES);
export const APPLICATION_STATUSES = [
    "NOT_STARTED",
    "IN_PROGRESS",
    "WAITING_FOR_DOCUMENT",
    "READY_FOR_REVIEW",
    "SUBMITTED",
    "COMPLETED",
    "ABANDONED"
];
export const ApplicationStatusSchema = z.enum(APPLICATION_STATUSES);
export const DOCUMENT_FIELD_REVIEW_STATUSES = [
    "PENDING_REVIEW",
    "APPROVED",
    "REJECTED",
    "CORRECTED"
];
export const DocumentFieldReviewStatusSchema = z.enum(DOCUMENT_FIELD_REVIEW_STATUSES);
export const FIELD_SCOPES = ["GENERAL_PROFILE", "DOCUMENT_SPECIFIC"];
export const FieldScopeSchema = z.enum(FIELD_SCOPES);
export const SOURCE_TYPES = [
    "USER_ENTERED",
    "DOCUMENT_PROMOTED",
    "DOCUMENT_EXTRACTED"
];
export const SourceTypeSchema = z.enum(SOURCE_TYPES);
export const DETECTED_LANGUAGES = ["en", "hi", "en-hi", "unknown"];
export const DetectedLanguageSchema = z.enum(DETECTED_LANGUAGES);
export const MAPPING_REASON_CODES = [
    "NO_MATCHING_PROFILE_VALUE",
    "LOW_CONFIDENCE",
    "UNSUPPORTED_CONTROL",
    "FIELD_NOT_EMPTY",
    "INVALID_FORMAT",
    "OPTION_NOT_MATCHED",
    "PAGE_CONTEXT_UNSUPPORTED",
    "API_UNAVAILABLE"
];
export const MappingReasonCodeSchema = z.enum(MAPPING_REASON_CODES);
export const ERROR_CODES = [
    "UNAUTHENTICATED",
    "FORBIDDEN",
    "FILE_TYPE_UNSUPPORTED",
    "FILE_TOO_LARGE",
    "EXTRACTION_NO_TEXT",
    "AI_PROVIDER_UNAVAILABLE",
    "INVALID_AI_OUTPUT",
    "LOW_CONFIDENCE",
    "FIELD_NOT_EMPTY",
    "OPTION_NOT_MATCHED",
    "UNSUPPORTED_PAGE_CONTEXT",
    "NO_MATCHING_PROFILE_VALUE",
    "UNSUPPORTED_CONTROL",
    "INVALID_FORMAT",
    "API_UNAVAILABLE",
    "VALIDATION_ERROR",
    "RATE_LIMITED",
    "NOT_FOUND",
    "CONFLICT",
    "PROCESSING_TIMEOUT"
];
export const ErrorCodeSchema = z.enum(ERROR_CODES);
