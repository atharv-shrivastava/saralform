import { z } from 'zod';

/**
 * Shared frozen contracts for FormSaathi (PRD v1.0, Sections 4.8, 6, 7, 12).
 * Only contract definitions explicitly specified in the PRD are included here.
 */

export const API_BASE_PATH = '/api/v1' as const;

export const ENDPOINTS = {
  ME: '/api/v1/me',
  PROFILE: '/api/v1/profile',
  DOCUMENTS: '/api/v1/documents',
  INTELLIGENCE_FORM_MAP: '/api/v1/intelligence/form-map',
  APPLICATIONS: '/api/v1/applications',
  AUDIT_EVENTS: '/api/v1/audit-events',
} as const;

// Section 12.4 Shared enums
export const DocumentStatusSchema = z.enum([
  'UPLOADED',
  'PROCESSING',
  'REVIEW_REQUIRED',
  'COMPLETED',
  'PARTIALLY_EXTRACTED',
  'FAILED',
]);
export type DocumentStatus = z.infer<typeof DocumentStatusSchema>;

export const VerificationStatusSchema = z.enum([
  'UNVERIFIED',
  'USER_VERIFIED',
  'DOCUMENT_VERIFIED',
  'NEEDS_REVIEW',
]);
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

export const MappingStatusSchema = z.enum(['READY', 'REVIEW', 'SKIPPED']);
export type MappingStatus = z.infer<typeof MappingStatusSchema>;

export const ApplicationStatusSchema = z.enum([
  'NOT_STARTED',
  'IN_PROGRESS',
  'WAITING_FOR_DOCUMENT',
  'READY_FOR_REVIEW',
  'SUBMITTED',
  'COMPLETED',
  'ABANDONED',
]);
export type ApplicationStatus = z.infer<typeof ApplicationStatusSchema>;

// Section 12.5 Error codes & Section 4.8 Special rule reason codes
export const ErrorCodeSchema = z.enum([
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'FILE_TYPE_UNSUPPORTED',
  'FILE_TOO_LARGE',
  'EXTRACTION_NO_TEXT',
  'AI_PROVIDER_UNAVAILABLE',
  'INVALID_AI_OUTPUT',
  'LOW_CONFIDENCE',
  'FIELD_NOT_EMPTY',
  'OPTION_NOT_MATCHED',
  'UNSUPPORTED_PAGE_CONTEXT',
]);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const MappingReasonCodeSchema = z.enum([
  'NO_MATCHING_PROFILE_VALUE',
  'LOW_CONFIDENCE',
  'UNSUPPORTED_CONTROL',
  'FIELD_NOT_EMPTY',
  'INVALID_FORMAT',
  'OPTION_NOT_MATCHED',
  'PAGE_CONTEXT_UNSUPPORTED',
  'UNSUPPORTED_PAGE_CONTEXT',
  'API_UNAVAILABLE',
  'AMBIGUOUS_NAME_SPLIT',
]);
export type MappingReasonCode = z.infer<typeof MappingReasonCodeSchema>;

// Section 7.6 Canonical field keys for MVP
export const CANONICAL_FIELD_KEYS_BY_GROUP = {
  identity: [
    'full_name',
    'first_name',
    'middle_name',
    'last_name',
    'date_of_birth',
    'gender',
  ],
  contact: ['email', 'phone', 'alternate_phone'],
  address: [
    'address_line_1',
    'address_line_2',
    'locality',
    'city',
    'district',
    'state',
    'postal_code',
    'country',
  ],
  family: ['father_name', 'mother_name', 'spouse_name', 'guardian_name'],
  education: [
    'institution_name',
    'qualification',
    'board_or_university',
    'passing_year',
    'roll_number',
    'registration_number',
    'marks_or_percentage',
  ],
  documentSpecific: [
    'certificate_number',
    'document_number',
    'issue_date',
    'expiry_date',
    'issuing_authority',
    'application_reference',
  ],
  financial: [
    'annual_income',
    'income_certificate_number',
    'bank_account_holder_name',
  ],
} as const;

export const CANONICAL_FIELD_KEYS = [
  ...CANONICAL_FIELD_KEYS_BY_GROUP.identity,
  ...CANONICAL_FIELD_KEYS_BY_GROUP.contact,
  ...CANONICAL_FIELD_KEYS_BY_GROUP.address,
  ...CANONICAL_FIELD_KEYS_BY_GROUP.family,
  ...CANONICAL_FIELD_KEYS_BY_GROUP.education,
  ...CANONICAL_FIELD_KEYS_BY_GROUP.documentSpecific,
  ...CANONICAL_FIELD_KEYS_BY_GROUP.financial,
] as const;

export const CanonicalFieldKeySchema = z.enum(CANONICAL_FIELD_KEYS);
export type CanonicalFieldKey = z.infer<typeof CanonicalFieldKeySchema>;

// Section 7.5 Field candidate schema (strict bounds, no password/file/hidden/submit/radio/checkbox)
export const AllowedInputTypeSchema = z.enum([
  'text',
  'email',
  'tel',
  'date',
  'number',
  'select-one',
  'textarea',
]);
export type AllowedInputType = z.infer<typeof AllowedInputTypeSchema>;

export const SelectOptionSchema = z.object({
  label: z.string().max(160),
  value: z.string().max(160),
});
export type SelectOption = z.infer<typeof SelectOptionSchema>;

export const FormFieldCandidateSchema = z.object({
  candidateId: z.string().min(1).max(64),
  label: z.string().max(200).nullable(),
  name: z.string().max(120).nullable(),
  id: z.string().max(120).nullable(),
  placeholder: z.string().max(200).nullable(),
  inputType: AllowedInputTypeSchema,
  autocomplete: z.string().max(80).nullable(),
  required: z.boolean(),
  associatedLabel: z.string().max(200).nullable(),
  sectionHeading: z.string().max(200).nullable(),
  options: z.array(SelectOptionSchema).max(50),
});
export type FormFieldCandidate = z.infer<typeof FormFieldCandidateSchema>;

// Section 7.3 Form mapping request
export const FormMapPageSchema = z.object({
  origin: z.string().min(1).max(512),
  title: z.string().max(256),
});
export type FormMapPage = z.infer<typeof FormMapPageSchema>;

export const FormMapRequestSchema = z.object({
  page: FormMapPageSchema,
  fields: z.array(FormFieldCandidateSchema).max(200),
});
export type FormMapRequest = z.infer<typeof FormMapRequestSchema>;

// Section 7.4 Form mapping response
export const FormFieldMappingSchema = z
  .object({
    candidateId: z.string().min(1).max(64),
    canonicalKey: z.string().min(1).max(80).nullable(),
    sourceFieldKey: z.string().min(1).max(80).nullable(),
    value: z.string().max(1000).nullable(),
    confidence: z.number().min(0).max(1),
    status: MappingStatusSchema,
    reasonCode: z.string().max(80).nullable(),
    reason: z.string().max(400),
  })
  .superRefine((item, ctx) => {
    // PRD 7.4: If no safe match exists, use value: null, status: SKIPPED
    if (item.status === 'SKIPPED' && item.value !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'SKIPPED mappings must have value: null',
        path: ['value'],
      });
    }
    if ((item.status === 'READY' || item.status === 'REVIEW') && (item.value === null || item.value === '')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${item.status} mappings must include a non-empty value`,
        path: ['value'],
      });
    }
  });
export type FormFieldMapping = z.infer<typeof FormFieldMappingSchema>;

export const FormMapResponseDataSchema = z.object({
  mappings: z.array(FormFieldMappingSchema),
});
export type FormMapResponseData = z.infer<typeof FormMapResponseDataSchema>;

// Section 7.1 Envelopes
export const ApiErrorBodySchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  details: z.array(z.unknown()).default([]),
});

export const ApiErrorEnvelopeSchema = z.object({
  error: ApiErrorBodySchema,
  requestId: z.string().min(1),
});
export type ApiErrorEnvelope = z.infer<typeof ApiErrorEnvelopeSchema>;

export function createSuccessEnvelopeSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.object({
    data: dataSchema,
    requestId: z.string().min(1),
  });
}

export const FormMapResponseSchema = createSuccessEnvelopeSchema(FormMapResponseDataSchema);
export type FormMapResponse = z.infer<typeof FormMapResponseSchema>;

export type FormMappingResult = FormMapResponseData;

// Section 7.2 Core endpoints consumed by Extension
export const MeResponseDataSchema = z.object({
  user: z.object({
    id: z.string().min(1),
    email: z.string().email().nullable().optional(),
    displayName: z.string().nullable().optional(),
  }),
  profileSummary: z
    .object({
      approvedFieldCount: z.number().int().nonnegative().optional(),
      hasConfirmedNameComponents: z.boolean().optional(),
    })
    .optional(),
});
export type MeResponseData = z.infer<typeof MeResponseDataSchema>;
export const MeResponseSchema = createSuccessEnvelopeSchema(MeResponseDataSchema);
export type MeResponse = z.infer<typeof MeResponseSchema>;

// Section 6.1 & 7.2 Audit event payload (never stores raw personal values)
export const AuditEventRequestSchema = z.object({
  eventType: z.enum(['EXTENSION_SCAN', 'EXTENSION_FILL_SAFE', 'EXTENSION_FILL_REVIEW']),
  resourceType: z.literal('FORM_PAGE'),
  resourceId: z.string().max(256),
  metadataSafe: z.object({
    pageOrigin: z.string().max(512),
    detectedCount: z.number().int().nonnegative(),
    readyCount: z.number().int().nonnegative(),
    reviewCount: z.number().int().nonnegative(),
    skippedCount: z.number().int().nonnegative(),
    filledCount: z.number().int().nonnegative(),
    failedCount: z.number().int().nonnegative(),
    mappingRequestId: z.string().max(128).nullable(),
  }),
});
export type AuditEventRequest = z.infer<typeof AuditEventRequestSchema>;

export const AuditEventResponseSchema = createSuccessEnvelopeSchema(
  z.object({
    recorded: z.boolean(),
  })
);
