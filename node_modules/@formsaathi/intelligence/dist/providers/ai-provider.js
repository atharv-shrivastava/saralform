import { z } from "zod";
import { CanonicalFieldKeySchema, DetectedLanguageSchema } from "@formsaathi/contracts";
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
export function inferDetectedLanguage(text) {
    const hasHi = /[\u0900-\u097F]/.test(text);
    const hasEn = /[A-Za-z]/.test(text);
    if (hasHi && hasEn)
        return "en-hi";
    if (hasHi)
        return "hi";
    if (hasEn)
        return "en";
    return "unknown";
}
