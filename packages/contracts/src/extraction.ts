import { z } from "zod";
import { CanonicalFieldKeySchema } from "./canonical-keys.js";
import {
  DetectedLanguageSchema,
  DocumentFieldReviewStatusSchema,
  DocumentStatusSchema,
  ErrorCodeSchema,
  FieldScopeSchema,
  VerificationStatusSchema
} from "./enums.js";

export const DocumentFieldEvidenceSchema = z.object({
  page: z.number().int().positive().nullable().optional(),
  sheet: z.string().max(120).nullable().optional(),
  cell: z.string().max(40).nullable().optional(),
  location: z.string().max(200).nullable().optional(),
  snippet: z.string().max(500)
});

export type DocumentFieldEvidence = z.infer<typeof DocumentFieldEvidenceSchema>;

export const ProfileConflictHintSchema = z.object({
  existingValue: z.union([z.string(), z.number(), z.boolean(), z.null()]),
  sourceLabel: z.string().max(200).nullable().optional(),
  verificationStatus: VerificationStatusSchema.optional()
});

export type ProfileConflictHint = z.infer<typeof ProfileConflictHintSchema>;

export const DocumentFieldRecordSchema = z.object({
  id: z.string().optional(),
  canonicalKey: CanonicalFieldKeySchema.nullable(),
  customFieldKey: z.string().max(100).nullable().optional(),
  rawLabel: z.string().min(1).max(200),
  rawValue: z.string().max(1000).nullable(),
  normalizedValue: z.string().max(1000).nullable(),
  confidence: z.number().min(0).max(1),
  evidence: DocumentFieldEvidenceSchema,
  reviewStatus: DocumentFieldReviewStatusSchema,
  scope: FieldScopeSchema,
  explanation: z.string().max(400).nullable().optional(),
  conflictWithProfile: ProfileConflictHintSchema.nullable().optional()
});

export type DocumentFieldRecord = z.infer<typeof DocumentFieldRecordSchema>;

export const ExtractionTerminalStatusSchema = DocumentStatusSchema.extract([
  "COMPLETED",
  "PARTIALLY_EXTRACTED",
  "REVIEW_REQUIRED",
  "FAILED"
]);

export type ExtractionTerminalStatus = z.infer<typeof ExtractionTerminalStatusSchema>;

export const ExtractionResultSchema = z.object({
  extractionId: z.string().optional(),
  documentId: z.string().min(1),
  status: ExtractionTerminalStatusSchema,
  provider: z.string().min(1),
  model: z.string().nullable(),
  detectedLanguage: DetectedLanguageSchema,
  suggestedDocumentType: z.string().max(120).nullable(),
  rawTextRef: z.string().max(255).nullable(),
  checksumSha256: z.string().length(64).nullable().optional(),
  extractedAt: z.string().datetime({ offset: true }),
  errorCode: ErrorCodeSchema.nullable(),
  warnings: z.array(z.string().max(300)).default([]),
  fields: z.array(DocumentFieldRecordSchema)
});

export type ExtractionResult = z.infer<typeof ExtractionResultSchema>;

export const DocumentExtractionResponseSchema = z.object({
  documentId: z.string().min(1),
  documentStatus: DocumentStatusSchema,
  latestExtraction: ExtractionResultSchema.nullable()
});

export type DocumentExtractionResponse = z.infer<typeof DocumentExtractionResponseSchema>;

export const ExtractionFieldReviewUpdateSchema = z.object({
  fieldId: z.string().min(1).optional(),
  rawLabel: z.string().min(1).max(200).optional(),
  canonicalKey: CanonicalFieldKeySchema.nullable().optional(),
  action: z.enum(["APPROVE", "CORRECT", "REJECT", "MARK_DOCUMENT_SPECIFIC"]),
  correctedValue: z.string().max(1000).nullable().optional(),
  targetScope: FieldScopeSchema.optional(),
  promoteToGeneralProfile: z.boolean().default(false)
});

export type ExtractionFieldReviewUpdate = z.infer<typeof ExtractionFieldReviewUpdateSchema>;

export const ExtractionReviewPatchSchema = z.object({
  extractionId: z.string().min(1).optional(),
  updates: z.array(ExtractionFieldReviewUpdateSchema).min(1).max(200)
});

export type ExtractionReviewPatch = z.infer<typeof ExtractionReviewPatchSchema>;

export const ExtractionReviewResultSchema = z.object({
  documentId: z.string().min(1),
  documentStatus: DocumentStatusSchema,
  updatedFields: z.array(DocumentFieldRecordSchema),
  promotedKeys: z.array(CanonicalFieldKeySchema).default([]),
  conflictsDetected: z
    .array(
      z.object({
        canonicalKey: CanonicalFieldKeySchema,
        existingValue: z.union([z.string(), z.number(), z.boolean(), z.null()]),
        candidateValue: z.string().nullable()
      })
    )
    .default([])
});

export type ExtractionReviewResult = z.infer<typeof ExtractionReviewResultSchema>;
