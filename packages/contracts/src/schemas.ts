import { z } from "zod";
import {
  ALLOWED_INPUT_TYPES,
  APPLICATION_STATUSES,
  CONFLICT_RESOLUTION_ACTIONS,
  CONFLICT_STATUSES,
  DATA_SCOPES,
  DOCUMENT_CATEGORIES,
  DOCUMENT_STATUSES,
  ERROR_CODES,
  EXTRACTION_REVIEW_STATUSES,
  JOB_STATUSES,
  MAPPING_STATUSES,
  REQUIREMENT_STATUSES,
  SOURCE_TYPES,
  VERIFICATION_STATUSES,
} from "./enums.js";
import { CANONICAL_FIELD_KEYS } from "./canonical-fields.js";

export const ErrorEnvelopeSchema = z.object({
  error: z.object({
    code: z.enum(ERROR_CODES),
    message: z.string(),
    details: z.array(z.unknown()).default([]),
  }),
  requestId: z.string(),
});

export function makeSuccessEnvelopeSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.object({
    data: dataSchema,
    requestId: z.string(),
  });
}

export const CanonicalKeySchema = z.enum(CANONICAL_FIELD_KEYS);

export const ProfileValueRecordSchema = z.object({
  id: z.string().optional(),
  canonicalKey: CanonicalKeySchema,
  value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
  displayValue: z.string().nullable(),
  verificationStatus: z.enum(VERIFICATION_STATUSES),
  sourceType: z.enum(SOURCE_TYPES),
  sourceDocumentId: z.string().nullable(),
  sourceLabel: z.string().nullable().optional(),
  aliases: z.array(z.string()).default([]),
  updatedAt: z.string(),
});

export const ProfilePatchItemSchema = z.object({
  canonicalKey: CanonicalKeySchema,
  value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
  displayValue: z.string().nullable().optional(),
  verificationStatus: z.enum(VERIFICATION_STATUSES).optional(),
  aliases: z.array(z.string().max(120)).max(20).optional(),
});

export const ProfilePatchRequestSchema = z.object({
  fields: z.array(ProfilePatchItemSchema).min(1).max(50),
});

export const EvidenceSchema = z.object({
  page: z.number().int().positive().nullable().optional(),
  sheet: z.string().nullable().optional(),
  cell: z.string().nullable().optional(),
  snippet: z.string().max(1000).nullable().optional(),
});

export const DocumentFieldRecordSchema = z.object({
  id: z.string().optional(),
  canonicalKey: CanonicalKeySchema.nullable(),
  rawLabel: z.string().max(255),
  rawValue: z.string().nullable(),
  normalizedValue: z.string().nullable(),
  confidence: z.number().min(0).max(1),
  evidence: EvidenceSchema,
  reviewStatus: z.enum(EXTRACTION_REVIEW_STATUSES),
  scope: z.enum(DATA_SCOPES),
  promotedAt: z.string().nullable().optional(),
});

export const ExtractionReviewItemSchema = z.object({
  fieldId: z.string().min(1),
  reviewStatus: z.enum(EXTRACTION_REVIEW_STATUSES),
  correctedValue: z.string().max(2000).nullable().optional(),
  canonicalKey: CanonicalKeySchema.nullable().optional(),
  scope: z.enum(DATA_SCOPES).optional(),
  promoteToProfile: z.boolean().default(false),
});

export const ExtractionReviewPatchSchema = z.object({
  items: z.array(ExtractionReviewItemSchema).min(1).max(100),
});

export const FormFieldOptionSchema = z.object({
  label: z.string().max(200),
  value: z.string().max(200),
});

export const FormFieldCandidateSchema = z.object({
  candidateId: z.string().min(1).max(100),
  label: z.string().max(300).nullable(),
  name: z.string().max(200).nullable(),
  id: z.string().max(200).nullable(),
  placeholder: z.string().max(300).nullable(),
  inputType: z.enum(ALLOWED_INPUT_TYPES),
  autocomplete: z.string().max(100).nullable(),
  required: z.boolean(),
  associatedLabel: z.string().max(300).nullable(),
  sectionHeading: z.string().max(300).nullable(),
  options: z.array(FormFieldOptionSchema).max(200).default([]),
});

export const FormMappingRequestSchema = z.object({
  page: z.object({
    origin: z.string().url().max(500),
    title: z.string().max(300),
  }),
  fields: z.array(FormFieldCandidateSchema).min(1).max(200),
});

export const FormFieldMappingSchema = z.object({
  candidateId: z.string().min(1),
  canonicalKey: CanonicalKeySchema.nullable(),
  sourceFieldKey: CanonicalKeySchema.nullable(),
  value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
  confidence: z.number().min(0).max(1),
  status: z.enum(MAPPING_STATUSES),
  reasonCode: z.enum(ERROR_CODES).nullable(),
  reason: z.string().max(500),
});

export const FormMappingResponseDataSchema = z.object({
  mappings: z.array(FormFieldMappingSchema),
});

export const DocumentSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  originalFilename: z.string(),
  category: z.enum(DOCUMENT_CATEGORIES),
  mimeType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  pageCount: z.number().int().nullable().optional(),
  checksum: z.string(),
  status: z.enum(DOCUMENT_STATUSES),
  duplicateWarning: z.boolean().default(false),
  createdAt: z.string(),
  updatedAt: z.string(),
  latestJobStatus: z.enum(JOB_STATUSES).nullable().optional(),
  candidateCount: z.number().int().nonnegative().optional(),
  pendingReviewCount: z.number().int().nonnegative().optional(),
});

export const ConflictRecordSchema = z.object({
  id: z.string(),
  canonicalKey: CanonicalKeySchema,
  currentValue: z.string().nullable(),
  currentSourceType: z.enum(SOURCE_TYPES).nullable(),
  currentSourceDocumentId: z.string().nullable(),
  currentSourceLabel: z.string().nullable().optional(),
  currentVerificationStatus: z.enum(VERIFICATION_STATUSES).nullable(),
  incomingValue: z.string().nullable(),
  incomingSourceDocumentId: z.string().nullable(),
  incomingSourceLabel: z.string().nullable().optional(),
  incomingExtractedAt: z.string().nullable(),
  status: z.enum(CONFLICT_STATUSES),
  resolutionAction: z.enum(CONFLICT_RESOLUTION_ACTIONS).nullable(),
  resolvedAt: z.string().nullable(),
  createdAt: z.string(),
});

export const ApplicationRequirementSchema = z.object({
  id: z.string(),
  requirementKey: z.string(),
  label: z.string(),
  required: z.boolean(),
  expectedCategory: z.enum(DOCUMENT_CATEGORIES),
  status: z.enum(REQUIREMENT_STATUSES),
  userConfirmed: z.boolean(),
  linkedDocumentId: z.string().nullable().optional(),
  linkedDocumentTitle: z.string().nullable().optional(),
});

export const ApplicationRecordSchema = z.object({
  id: z.string(),
  name: z.string(),
  portalUrl: z.string().nullable(),
  status: z.enum(APPLICATION_STATUSES),
  startedDate: z.string(),
  dueDate: z.string().nullable(),
  notes: z.string().nullable(),
  templateKey: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  requirements: z.array(ApplicationRequirementSchema).default([]),
});

export const AuditEventCreateSchema = z.object({
  eventType: z.string().min(1).max(100),
  resourceType: z.string().min(1).max(100),
  resourceId: z.string().max(100).nullable().optional(),
  metadataSafe: z.record(z.union([z.string(), z.number(), z.boolean(), z.null()])).default({}),
});

export type ErrorEnvelope = z.infer<typeof ErrorEnvelopeSchema>;
export type ProfileValueRecord = z.infer<typeof ProfileValueRecordSchema>;
export type DocumentFieldRecord = z.infer<typeof DocumentFieldRecordSchema>;
export type FormFieldCandidate = z.infer<typeof FormFieldCandidateSchema>;
export type FormMappingRequest = z.infer<typeof FormMappingRequestSchema>;
export type FormFieldMapping = z.infer<typeof FormFieldMappingSchema>;
export type FormMappingResponseData = z.infer<typeof FormMappingResponseDataSchema>;
export type DocumentSummary = z.infer<typeof DocumentSummarySchema>;
export type ConflictRecord = z.infer<typeof ConflictRecordSchema>;
export type ApplicationRecord = z.infer<typeof ApplicationRecordSchema>;
export type AuditEventCreate = z.infer<typeof AuditEventCreateSchema>;
