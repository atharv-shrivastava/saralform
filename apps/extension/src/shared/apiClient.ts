import {
  ApiErrorEnvelopeSchema,
  AuditEventRequestSchema,
  ENDPOINTS,
  FormMapRequestSchema,
  FormMapResponseSchema,
  MeResponseSchema,
  type AuditEventRequest,
  type FormFieldMapping,
  type FormMapRequest,
  type FormMapResponse,
  type MeResponse,
} from '@formsaathi/contracts';
import { explainReasonCode } from './reasons';

export class FormSaathiApiError extends Error {
  readonly code: string;
  readonly requestId: string;
  readonly status: number;

  constructor(params: { code: string; message: string; requestId: string; status: number }) {
    super(params.message);
    this.name = 'FormSaathiApiError';
    this.code = params.code;
    this.requestId = params.requestId;
    this.status = params.status;
  }
}

async function parseErrorEnvelope(response: Response): Promise<FormSaathiApiError> {
  const fallbackRequestId =
    response.headers.get('x-request-id') ?? `req_http_${response.status}`;

  try {
    const json = (await response.json()) as unknown;
    const parsed = ApiErrorEnvelopeSchema.safeParse(json);
    if (parsed.success) {
      return new FormSaathiApiError({
        code: parsed.data.error.code,
        message: parsed.data.error.message,
        requestId: parsed.data.requestId,
        status: response.status,
      });
    }
  } catch {
    // Non-JSON error body; fall through to deterministic status mapping.
  }

  const fallbackCode =
    response.status === 401
      ? 'UNAUTHENTICATED'
      : response.status === 403
        ? 'FORBIDDEN'
        : response.status >= 500
          ? 'AI_PROVIDER_UNAVAILABLE'
          : 'API_UNAVAILABLE';

  return new FormSaathiApiError({
    code: fallbackCode,
    message: explainReasonCode(fallbackCode),
    requestId: fallbackRequestId,
    status: response.status,
  });
}

export async function fetchMe(params: {
  apiBaseUrl: string;
  accessToken: string;
}): Promise<MeResponse> {
  let response: Response;
  try {
    response = await fetch(`${params.apiBaseUrl}${ENDPOINTS.ME}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        Accept: 'application/json',
      },
    });
  } catch {
    throw new FormSaathiApiError({
      code: 'API_UNAVAILABLE',
      message: explainReasonCode('API_UNAVAILABLE'),
      requestId: `req_net_${Date.now().toString(36)}`,
      status: 0,
    });
  }

  if (!response.ok) {
    throw await parseErrorEnvelope(response);
  }

  const json = (await response.json()) as unknown;
  const parsed = MeResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new FormSaathiApiError({
      code: 'INVALID_AI_OUTPUT',
      message: 'Unexpected response format from /api/v1/me.',
      requestId: response.headers.get('x-request-id') ?? 'req_invalid_me',
      status: response.status,
    });
  }
  return parsed.data;
}

/**
 * Ensures every candidate sent to /api/v1/intelligence/form-map is represented in the output
 * so no detected field is ever silently omitted (PRD Section 4.8).
 */
export function reconcileMappings(
  sentFields: FormMapRequest['fields'],
  mappings: FormFieldMapping[]
): FormFieldMapping[] {
  const byId = new Map<string, FormFieldMapping>();
  for (const mapping of mappings) {
    if (!byId.has(mapping.candidateId)) {
      byId.set(mapping.candidateId, mapping);
    }
  }

  return sentFields.map((field) => {
    const found = byId.get(field.candidateId);
    if (found) return found;
    return {
      candidateId: field.candidateId,
      canonicalKey: null,
      sourceFieldKey: null,
      value: null,
      confidence: 0,
      status: 'SKIPPED',
      reasonCode: 'NO_MATCHING_PROFILE_VALUE',
      reason: 'Backend did not return a mapping for this field; left untouched.',
    };
  });
}

export async function requestFormMap(params: {
  apiBaseUrl: string;
  accessToken: string;
  payload: FormMapRequest;
}): Promise<FormMapResponse> {
  const validatedPayload = FormMapRequestSchema.parse(params.payload);

  let response: Response;
  try {
    response = await fetch(`${params.apiBaseUrl}${ENDPOINTS.INTELLIGENCE_FORM_MAP}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(validatedPayload),
    });
  } catch {
    throw new FormSaathiApiError({
      code: 'API_UNAVAILABLE',
      message: explainReasonCode('API_UNAVAILABLE'),
      requestId: `req_net_${Date.now().toString(36)}`,
      status: 0,
    });
  }

  if (!response.ok) {
    throw await parseErrorEnvelope(response);
  }

  const json = (await response.json()) as unknown;
  const parsed = FormMapResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new FormSaathiApiError({
      code: 'INVALID_AI_OUTPUT',
      message: explainReasonCode('INVALID_AI_OUTPUT'),
      requestId: response.headers.get('x-request-id') ?? 'req_invalid_map',
      status: response.status,
    });
  }

  return {
    data: {
      mappings: reconcileMappings(validatedPayload.fields, parsed.data.data.mappings),
    },
    requestId: parsed.data.requestId,
  };
}

export async function postSafeAuditEvent(params: {
  apiBaseUrl: string;
  accessToken: string;
  event: AuditEventRequest;
}): Promise<void> {
  const validated = AuditEventRequestSchema.parse(params.event);
  try {
    await fetch(`${params.apiBaseUrl}${ENDPOINTS.AUDIT_EVENTS}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(validated),
    });
  } catch {
    // Non-fatal: audit failures must not break user autofill UX.
  }
}
