import { z } from "zod";
import { ErrorCodeSchema, type ErrorCode } from "./enums.js";

export const API_BASE_PATH = "/api/v1" as const;

export const SUPPORTED_DOCUMENT_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain"
] as const;

export type SupportedDocumentMimeType = (typeof SUPPORTED_DOCUMENT_MIME_TYPES)[number];

export const ApiErrorBodySchema = z.object({
  code: ErrorCodeSchema,
  message: z.string().min(1),
  details: z.array(z.unknown()).default([])
});

export const ApiErrorEnvelopeSchema = z.object({
  error: ApiErrorBodySchema,
  requestId: z.string().min(1)
});

export type ApiErrorBody = z.infer<typeof ApiErrorBodySchema>;
export type ApiErrorEnvelope = z.infer<typeof ApiErrorEnvelopeSchema>;

export interface ApiSuccessEnvelope<T> {
  data: T;
  requestId: string;
}

export function createSuccessEnvelope<T>(data: T, requestId: string): ApiSuccessEnvelope<T> {
  return {
    data,
    requestId
  };
}

export function createErrorEnvelope(
  params: { code: ErrorCode; message: string; details?: unknown[] },
  requestId: string
): ApiErrorEnvelope {
  return {
    error: {
      code: params.code,
      message: params.message,
      details: params.details ?? []
    },
    requestId
  };
}
