import { z } from "zod";
import {
  CanonicalFieldKeySchema,
  DetectedLanguageSchema,
  type CanonicalFieldKey,
  type DetectedLanguage,
  type FormFieldCandidate
} from "@formsaathi/contracts";
import type { RetrievedMappingHint } from "../rag/curated-examples.js";

export const AiExtractedCandidateSchema = z.object({
  canonicalKey: CanonicalFieldKeySchema.nullable(),
  rawLabel: z.string().min(1).max(200),
  rawValue: z.string().max(1000).nullable(),
  normalizedValue: z.string().max(1000).nullable(),
  confidence: z.number().min(0).max(1),
  page: z.number().int().positive().nullable().optional(),
  sheet: z.string().max(120).nullable().optional(),
  cell: z.string().max(40).nullable().optional(),
  location: z.string().max(200).nullable().optional(),
  evidenceSnippet: z.string().max(500),
  explanation: z.string().max(400).nullable().optional()
});

export const AiDocumentExtractionOutputSchema = z.object({
  detectedLanguage: DetectedLanguageSchema,
  suggestedDocumentType: z.string().max(120).nullable(),
  ocrText: z.string().max(50000).nullable().optional(),
  fields: z.array(AiExtractedCandidateSchema).max(200),
  warnings: z.array(z.string().max(300)).default([])
});

export type AiDocumentExtractionOutput = z.infer<typeof AiDocumentExtractionOutputSchema>;

export const AiFormFieldMappingItemSchema = z.object({
  candidateId: z.string().min(1),
  canonicalKey: CanonicalFieldKeySchema.nullable(),
  confidence: z.number().min(0).max(1),
  proposedOptionValue: z.string().max(200).nullable().optional(),
  requiresReview: z.boolean().optional(),
  reason: z.string().min(1).max(300)
});

export const AiFormMappingOutputSchema = z.object({
  mappings: z.array(AiFormFieldMappingItemSchema)
});

export type AiFormMappingOutput = z.infer<typeof AiFormMappingOutputSchema>;

export interface ExtractWithAiInput {
  requestId: string;
  documentId: string;
  mimeType: string;
  mode: "text" | "ocr_multimodal";
  textSegments?: Array<{
    location: string;
    page?: number;
    sheet?: string;
    cell?: string;
    text: string;
  }>;
  inlineBytes?: Buffer;
}

export interface ExtractWithAiResponse {
  provider: string;
  model: string;
  tokenCount?: number;
  output: AiDocumentExtractionOutput;
}

export interface AvailableProfileKeySummary {
  canonicalKey: CanonicalFieldKey;
  valueType: "string" | "number" | "boolean";
  hasConflict: boolean;
  /** Safe masked/shape hint (e.g. "date:YYYY-MM-DD", "digits:10", "option-count") without leaking raw PII when unneeded */
  valueShape: string;
}

export interface AmbiguousFieldBatchItem {
  candidate: FormFieldCandidate;
  ragHints: RetrievedMappingHint[];
}

export interface MapWithAiInput {
  requestId: string;
  pageOrigin: string;
  pageTitle?: string | null;
  availableKeys: AvailableProfileKeySummary[];
  fields: AmbiguousFieldBatchItem[];
}

export interface MapWithAiResponse {
  provider: string;
  model: string;
  tokenCount?: number;
  output: AiFormMappingOutput;
}

export interface ProviderHealthStatus {
  configured: boolean;
  provider: string;
  model: string | null;
  status: "ready" | "unconfigured" | "degraded";
  message: string;
}

/**
 * Abstraction for server-side LLM / OCR extraction and semantic form mapping (Section 8.4).
 */
export interface IntelligenceAiProvider {
  readonly providerName: string;
  isConfigured(): boolean;
  extractDocumentFields(input: ExtractWithAiInput): Promise<ExtractWithAiResponse>;
  mapFormFields(input: MapWithAiInput): Promise<MapWithAiResponse>;
  healthCheck(): Promise<ProviderHealthStatus>;
}

export function inferDetectedLanguage(text: string): DetectedLanguage {
  const hasHi = /[\u0900-\u097F]/.test(text);
  const hasEn = /[A-Za-z]/.test(text);
  if (hasHi && hasEn) return "en-hi";
  if (hasHi) return "hi";
  if (hasEn) return "en";
  return "unknown";
}
