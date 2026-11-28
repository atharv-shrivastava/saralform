import { z } from "zod";
export declare const DOCUMENT_STATUSES: readonly ["UPLOADED", "PROCESSING", "REVIEW_REQUIRED", "COMPLETED", "PARTIALLY_EXTRACTED", "FAILED"];
export declare const DocumentStatusSchema: z.ZodEnum<{
    UPLOADED: "UPLOADED";
    PROCESSING: "PROCESSING";
    REVIEW_REQUIRED: "REVIEW_REQUIRED";
    COMPLETED: "COMPLETED";
    PARTIALLY_EXTRACTED: "PARTIALLY_EXTRACTED";
    FAILED: "FAILED";
}>;
export type DocumentStatus = z.infer<typeof DocumentStatusSchema>;
export declare const VERIFICATION_STATUSES: readonly ["UNVERIFIED", "USER_VERIFIED", "DOCUMENT_VERIFIED", "NEEDS_REVIEW"];
export declare const VerificationStatusSchema: z.ZodEnum<{
    UNVERIFIED: "UNVERIFIED";
    USER_VERIFIED: "USER_VERIFIED";
    DOCUMENT_VERIFIED: "DOCUMENT_VERIFIED";
    NEEDS_REVIEW: "NEEDS_REVIEW";
}>;
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;
export declare const MAPPING_STATUSES: readonly ["READY", "REVIEW", "SKIPPED"];
export declare const MappingStatusSchema: z.ZodEnum<{
    READY: "READY";
    REVIEW: "REVIEW";
    SKIPPED: "SKIPPED";
}>;
export type MappingStatus = z.infer<typeof MappingStatusSchema>;
export declare const APPLICATION_STATUSES: readonly ["NOT_STARTED", "IN_PROGRESS", "WAITING_FOR_DOCUMENT", "READY_FOR_REVIEW", "SUBMITTED", "COMPLETED", "ABANDONED"];
export declare const ApplicationStatusSchema: z.ZodEnum<{
    COMPLETED: "COMPLETED";
    NOT_STARTED: "NOT_STARTED";
    IN_PROGRESS: "IN_PROGRESS";
    WAITING_FOR_DOCUMENT: "WAITING_FOR_DOCUMENT";
    READY_FOR_REVIEW: "READY_FOR_REVIEW";
    SUBMITTED: "SUBMITTED";
    ABANDONED: "ABANDONED";
}>;
export type ApplicationStatus = z.infer<typeof ApplicationStatusSchema>;
export declare const DOCUMENT_FIELD_REVIEW_STATUSES: readonly ["PENDING_REVIEW", "APPROVED", "REJECTED", "CORRECTED"];
export declare const DocumentFieldReviewStatusSchema: z.ZodEnum<{
    PENDING_REVIEW: "PENDING_REVIEW";
    APPROVED: "APPROVED";
    REJECTED: "REJECTED";
    CORRECTED: "CORRECTED";
}>;
export type DocumentFieldReviewStatus = z.infer<typeof DocumentFieldReviewStatusSchema>;
export declare const FIELD_SCOPES: readonly ["GENERAL_PROFILE", "DOCUMENT_SPECIFIC"];
export declare const FieldScopeSchema: z.ZodEnum<{
    GENERAL_PROFILE: "GENERAL_PROFILE";
    DOCUMENT_SPECIFIC: "DOCUMENT_SPECIFIC";
}>;
export type FieldScope = z.infer<typeof FieldScopeSchema>;
export declare const SOURCE_TYPES: readonly ["USER_ENTERED", "DOCUMENT_PROMOTED", "DOCUMENT_EXTRACTED"];
export declare const SourceTypeSchema: z.ZodEnum<{
    USER_ENTERED: "USER_ENTERED";
    DOCUMENT_PROMOTED: "DOCUMENT_PROMOTED";
    DOCUMENT_EXTRACTED: "DOCUMENT_EXTRACTED";
}>;
export type SourceType = z.infer<typeof SourceTypeSchema>;
export declare const DETECTED_LANGUAGES: readonly ["en", "hi", "en-hi", "unknown"];
export declare const DetectedLanguageSchema: z.ZodEnum<{
    en: "en";
    hi: "hi";
    "en-hi": "en-hi";
    unknown: "unknown";
}>;
export type DetectedLanguage = z.infer<typeof DetectedLanguageSchema>;
export declare const MAPPING_REASON_CODES: readonly ["NO_MATCHING_PROFILE_VALUE", "LOW_CONFIDENCE", "UNSUPPORTED_CONTROL", "FIELD_NOT_EMPTY", "INVALID_FORMAT", "OPTION_NOT_MATCHED", "PAGE_CONTEXT_UNSUPPORTED", "API_UNAVAILABLE"];
export declare const MappingReasonCodeSchema: z.ZodEnum<{
    NO_MATCHING_PROFILE_VALUE: "NO_MATCHING_PROFILE_VALUE";
    LOW_CONFIDENCE: "LOW_CONFIDENCE";
    UNSUPPORTED_CONTROL: "UNSUPPORTED_CONTROL";
    FIELD_NOT_EMPTY: "FIELD_NOT_EMPTY";
    INVALID_FORMAT: "INVALID_FORMAT";
    OPTION_NOT_MATCHED: "OPTION_NOT_MATCHED";
    PAGE_CONTEXT_UNSUPPORTED: "PAGE_CONTEXT_UNSUPPORTED";
    API_UNAVAILABLE: "API_UNAVAILABLE";
}>;
export type MappingReasonCode = z.infer<typeof MappingReasonCodeSchema>;
export declare const ERROR_CODES: readonly ["UNAUTHENTICATED", "FORBIDDEN", "FILE_TYPE_UNSUPPORTED", "FILE_TOO_LARGE", "EXTRACTION_NO_TEXT", "AI_PROVIDER_UNAVAILABLE", "INVALID_AI_OUTPUT", "LOW_CONFIDENCE", "FIELD_NOT_EMPTY", "OPTION_NOT_MATCHED", "UNSUPPORTED_PAGE_CONTEXT", "NO_MATCHING_PROFILE_VALUE", "UNSUPPORTED_CONTROL", "INVALID_FORMAT", "API_UNAVAILABLE", "VALIDATION_ERROR", "RATE_LIMITED", "NOT_FOUND", "CONFLICT", "PROCESSING_TIMEOUT"];
export declare const ErrorCodeSchema: z.ZodEnum<{
    NO_MATCHING_PROFILE_VALUE: "NO_MATCHING_PROFILE_VALUE";
    LOW_CONFIDENCE: "LOW_CONFIDENCE";
    UNSUPPORTED_CONTROL: "UNSUPPORTED_CONTROL";
    FIELD_NOT_EMPTY: "FIELD_NOT_EMPTY";
    INVALID_FORMAT: "INVALID_FORMAT";
    OPTION_NOT_MATCHED: "OPTION_NOT_MATCHED";
    API_UNAVAILABLE: "API_UNAVAILABLE";
    UNAUTHENTICATED: "UNAUTHENTICATED";
    FORBIDDEN: "FORBIDDEN";
    FILE_TYPE_UNSUPPORTED: "FILE_TYPE_UNSUPPORTED";
    FILE_TOO_LARGE: "FILE_TOO_LARGE";
    EXTRACTION_NO_TEXT: "EXTRACTION_NO_TEXT";
    AI_PROVIDER_UNAVAILABLE: "AI_PROVIDER_UNAVAILABLE";
    INVALID_AI_OUTPUT: "INVALID_AI_OUTPUT";
    UNSUPPORTED_PAGE_CONTEXT: "UNSUPPORTED_PAGE_CONTEXT";
    VALIDATION_ERROR: "VALIDATION_ERROR";
    RATE_LIMITED: "RATE_LIMITED";
    NOT_FOUND: "NOT_FOUND";
    CONFLICT: "CONFLICT";
    PROCESSING_TIMEOUT: "PROCESSING_TIMEOUT";
}>;
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;
//# sourceMappingURL=enums.d.ts.map