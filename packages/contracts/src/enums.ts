export const API_VERSION = "v1" as const;
export const API_BASE_PATH = "/api/v1" as const;

export const DOCUMENT_STATUSES = [
  "UPLOADED",
  "PROCESSING",
  "REVIEW_REQUIRED",
  "COMPLETED",
  "PARTIALLY_EXTRACTED",
  "FAILED",
] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export const VERIFICATION_STATUSES = [
  "UNVERIFIED",
  "USER_VERIFIED",
  "DOCUMENT_VERIFIED",
  "NEEDS_REVIEW",
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const MAPPING_STATUSES = ["READY", "REVIEW", "SKIPPED"] as const;
export type MappingStatus = (typeof MAPPING_STATUSES)[number];

export const APPLICATION_STATUSES = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "WAITING_FOR_DOCUMENT",
  "READY_FOR_REVIEW",
  "SUBMITTED",
  "COMPLETED",
  "ABANDONED",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const SOURCE_TYPES = [
  "USER_ENTERED",
  "DOCUMENT_EXTRACTED",
  "DERIVED",
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export const EXTRACTION_REVIEW_STATUSES = [
  "PENDING_REVIEW",
  "APPROVED",
  "REJECTED",
  "DOCUMENT_ONLY",
  "EDITED",
] as const;
export type ExtractionReviewStatus = (typeof EXTRACTION_REVIEW_STATUSES)[number];

export const DATA_SCOPES = [
  "GENERAL_PROFILE",
  "DOCUMENT_SPECIFIC",
] as const;
export type DataScope = (typeof DATA_SCOPES)[number];

export const CONFLICT_STATUSES = ["OPEN", "RESOLVED"] as const;
export type ConflictStatus = (typeof CONFLICT_STATUSES)[number];

export const CONFLICT_RESOLUTION_ACTIONS = [
  "KEEP_CURRENT",
  "REPLACE_WITH_NEW",
  "KEEP_DOCUMENT_SPECIFIC",
  "MARK_BOTH_REVIEW",
] as const;
export type ConflictResolutionAction = (typeof CONFLICT_RESOLUTION_ACTIONS)[number];

export const REQUIREMENT_STATUSES = [
  "AVAILABLE",
  "MISSING",
  "NEEDS_UPDATE",
  "NEEDS_REVIEW",
] as const;
export type RequirementStatus = (typeof REQUIREMENT_STATUSES)[number];

export const JOB_STATUSES = [
  "PENDING",
  "RUNNING",
  "SUCCEEDED",
  "FAILED",
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const DOCUMENT_CATEGORIES = [
  "identity",
  "address",
  "income",
  "education",
  "bank",
  "certificate",
  "other",
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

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
  "VALIDATION_ERROR",
  "NOT_FOUND",
  "CONFLICT",
  "RATE_LIMITED",
  "INTERNAL_ERROR",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export const ALLOWED_INPUT_TYPES = [
  "text",
  "email",
  "tel",
  "number",
  "date",
  "textarea",
  "select",
  "url",
  "search",
] as const;
export type AllowedInputType = (typeof ALLOWED_INPUT_TYPES)[number];

export const EXCLUDED_INPUT_TYPES = [
  "password",
  "file",
  "hidden",
  "submit",
  "button",
  "reset",
  "radio",
  "checkbox",
] as const;
export type ExcludedInputType = (typeof EXCLUDED_INPUT_TYPES)[number];

export const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
] as const;
export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];
