import { z } from "zod";
import { type ErrorCode } from "./enums.js";
export declare const API_BASE_PATH: "/api/v1";
export declare const SUPPORTED_DOCUMENT_MIME_TYPES: readonly ["application/pdf", "image/jpeg", "image/png", "image/webp", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "text/plain"];
export type SupportedDocumentMimeType = (typeof SUPPORTED_DOCUMENT_MIME_TYPES)[number];
export declare const ApiErrorBodySchema: z.ZodObject<{
    code: z.ZodEnum<{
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
    message: z.ZodString;
    details: z.ZodDefault<z.ZodArray<z.ZodUnknown>>;
}, z.core.$strip>;
export declare const ApiErrorEnvelopeSchema: z.ZodObject<{
    error: z.ZodObject<{
        code: z.ZodEnum<{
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
        message: z.ZodString;
        details: z.ZodDefault<z.ZodArray<z.ZodUnknown>>;
    }, z.core.$strip>;
    requestId: z.ZodString;
}, z.core.$strip>;
export type ApiErrorBody = z.infer<typeof ApiErrorBodySchema>;
export type ApiErrorEnvelope = z.infer<typeof ApiErrorEnvelopeSchema>;
export interface ApiSuccessEnvelope<T> {
    data: T;
    requestId: string;
}
export declare function createSuccessEnvelope<T>(data: T, requestId: string): ApiSuccessEnvelope<T>;
export declare function createErrorEnvelope(params: {
    code: ErrorCode;
    message: string;
    details?: unknown[];
}, requestId: string): ApiErrorEnvelope;
//# sourceMappingURL=api-envelope.d.ts.map