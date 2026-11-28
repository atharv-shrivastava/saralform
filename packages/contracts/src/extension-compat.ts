import { z } from "zod";
import { MappingStatusSchema } from "./enums.js";
import { FormFieldCandidateSchema } from "./form-mapping.js";

/**
 * Compatibility surface consumed by Workstream 3 (browser extension).
 * The canonical workstream contracts remain the source of truth; these names
 * preserve the extension's API vocabulary without duplicating field definitions.
 */
export const API_BASE_PATH = "/api/v1" as const;

export const ENDPOINTS = {
  ME: "/api/v1/me",
  PROFILE: "/api/v1/profile",
  DOCUMENTS: "/api/v1/documents",
  INTELLIGENCE_FORM_MAP: "/api/v1/intelligence/form-map",
  APPLICATIONS: "/api/v1/applications",
  AUDIT_EVENTS: "/api/v1/audit-events"
} as const;

export const AllowedInputTypeSchema = z.enum([
  "text",
  "email",
  "tel",
  "date",
  "number",
  "select-one",
  "textarea"
]);
export type AllowedInputType = z.infer<typeof AllowedInputTypeSchema>;

export const FormMapPageSchema = z.object({
  origin: z.string().min(1).max(512),
  title: z.string().max(300)
});
export type FormMapPage = z.infer<typeof FormMapPageSchema>;

export const FormMapRequestSchema = z.object({
  page: FormMapPageSchema,
  fields: z.array(FormFieldCandidateSchema).max(200)
});
export type FormMapRequest = z.infer<typeof FormMapRequestSchema>;

export const FormFieldMappingSchema = z.object({
  candidateId: z.string().min(1).max(100),
  canonicalKey: z.string().nullable(),
  sourceFieldKey: z.string().nullable(),
  value: z.string().max(1000).nullable(),
  confidence: z.number().min(0).max(1),
  status: MappingStatusSchema,
  // Reason codes include extension-only states such as AMBIGUOUS_NAME_SPLIT.
  reasonCode: z.string().nullable(),
  reason: z.string().max(500)
});
export type FormFieldMapping = z.infer<typeof FormFieldMappingSchema>;

export const FormMapResponseDataSchema = z.object({
  mappings: z.array(FormFieldMappingSchema)
});
export type FormMapResponseData = z.infer<typeof FormMapResponseDataSchema>;

export const FormMapResponseSchema = z.object({
  data: FormMapResponseDataSchema,
  requestId: z.string().min(1)
});
export type FormMapResponse = z.infer<typeof FormMapResponseSchema>;

export const MeResponseDataSchema = z.object({
  user: z.object({
    id: z.string().min(1),
    email: z.string().email().nullable().optional(),
    displayName: z.string().nullable().optional()
  }),
  profileSummary: z.object({
    approvedFieldCount: z.number().int().nonnegative().optional(),
    hasConfirmedNameComponents: z.boolean().optional()
  }).optional()
});
export type MeResponseData = z.infer<typeof MeResponseDataSchema>;

export const MeResponseSchema = z.object({
  data: MeResponseDataSchema,
  requestId: z.string().min(1)
});
export type MeResponse = z.infer<typeof MeResponseSchema>;

export const AuditEventRequestSchema = z.object({
  eventType: z.enum(["EXTENSION_SCAN", "EXTENSION_FILL_SAFE", "EXTENSION_FILL_REVIEW"]),
  resourceType: z.literal("FORM_PAGE"),
  resourceId: z.string().max(256),
  metadataSafe: z.object({
    pageOrigin: z.string().max(512),
    detectedCount: z.number().int().nonnegative(),
    readyCount: z.number().int().nonnegative(),
    reviewCount: z.number().int().nonnegative(),
    skippedCount: z.number().int().nonnegative(),
    filledCount: z.number().int().nonnegative(),
    failedCount: z.number().int().nonnegative(),
    mappingRequestId: z.string().max(128).nullable()
  })
});
export type AuditEventRequest = z.infer<typeof AuditEventRequestSchema>;

export const AuditEventResponseSchema = z.object({
  data: z.object({ recorded: z.boolean() }),
  requestId: z.string().min(1)
});
