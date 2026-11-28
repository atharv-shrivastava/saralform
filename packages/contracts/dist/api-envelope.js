import { z } from "zod";
import { ErrorCodeSchema } from "./enums.js";
export const API_BASE_PATH = "/api/v1";
export const SUPPORTED_DOCUMENT_MIME_TYPES = [
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "text/plain"
];
export const ApiErrorBodySchema = z.object({
    code: ErrorCodeSchema,
    message: z.string().min(1),
    details: z.array(z.unknown()).default([])
});
export const ApiErrorEnvelopeSchema = z.object({
    error: ApiErrorBodySchema,
    requestId: z.string().min(1)
});
export function createSuccessEnvelope(data, requestId) {
    return {
        data,
        requestId
    };
}
export function createErrorEnvelope(params, requestId) {
    return {
        error: {
            code: params.code,
            message: params.message,
            details: params.details ?? []
        },
        requestId
    };
}
