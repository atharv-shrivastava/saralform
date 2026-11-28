import { z } from "zod";

export const DOCUMENT_STATUSES = [
  "UPLOADED",
  "PROCESSING",
  "REVIEW_REQUIRED",
  "COMPLETED",
  "PARTIALLY_EXTRACTED",
  "FAILED"
] as const;

export const DocumentStatusSchema = z.enum(DOCUMENT_STATUSES);
export type DocumentStatus = z.infer<typeof DocumentStatusSchema>;

export const VERIFICATION_STATUSES = [
  "UNVERIFIED",
  "USER_VERIFIED",
  "DOCUMENT_VERIFIED",
  "NEEDS_REVIEW"
] as const;

export const VerificationStatusSchema = z.enum(VERIFICATION_STATUSES);
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

export const MAPPING_STATUSES = ["READY", "REVIEW", "SKIPPED"] as const;
export const MappingStatusSchema = z.enum(MAPPING_STATUSES);
export type MappingStatus = z.infer<typeof MappingStatusSchema>;

export const APPLICATION_STATUSES = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "WAITING_FOR_DOCUMENT",
  "READY_FOR_REVIEW",
  "SUBMITTED",
  "COMPLETED",
  "ABANDONED"
] as const;

export const ApplicationStatusSchema = z.enum(APPLICATION_STATUSES);
export type ApplicationStatus = z.infer<typeof ApplicationStatusSchema>;

export const DOCUMENT_FIELD_REVIEW_STATUSES = [
  "PENDING_REVIEW",
  "APPROVED",
  "REJECTED",
  "CORRECTED",
  "DOCUMENT_ONLY",
  "EDITED"
] as const;

export const DocumentFieldReviewStatusSchema = z.enum(DOCUMENT_FIELD_REVIEW_STATUSES);
export type DocumentFieldReviewStatus = z.infer<typeof DocumentFieldReviewStatusSchema>;

export const FIELD_SCOPES = ["GENERAL_PROFILE", "DOCUMENT_SPECIFIC"] as const;
export const FieldScopeSchema = z.enum(FIELD_SCOPES);
export type FieldScope = z.infer<typeof FieldScopeSchema>;

export const SOURCE_TYPES = [
  "USER_ENTERED",
  "DOCUMENT_PROMOTED",
  "DOCUMENT_EXTRACTED",
  "DERIVED"
] as const;

export const SourceTypeSchema = z.enum(SOURCE_TYPES);
export type SourceType = z.infer<typeof SourceTypeSchema>;

export const DETECTED_LANGUAGES = ["en", "hi", "en-hi", "unknown"] as const;
export const DetectedLanguageSchema = z.enum(DETECTED_LANGUAGES);
export type DetectedLanguage = z.infer<typeof DetectedLanguageSchema>;

export const MAPPING_REASON_CODES = [
  "NO_MATCHING_PROFILE_VALUE",
  "LOW_CONFIDENCE",
  "UNSUPPORTED_CONTROL",
  "FIELD_NOT_EMPTY",
  "INVALID_FORMAT",
  "OPTION_NOT_MATCHED",
  "PAGE_CONTEXT_UNSUPPORTED",
  "API_UNAVAILABLE",
  "VALIDATION_ERROR"
] as const;

export const MappingReasonCodeSchema = z.enum(MAPPING_REASON_CODES);
export type MappingReasonCode = z.infer<typeof MappingReasonCodeSchema>;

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
  "PROCESSING_TIMEOUT",
  "INTERNAL_ERROR"
] as const;

export const ErrorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;
