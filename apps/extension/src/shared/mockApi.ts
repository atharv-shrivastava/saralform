import {
  FormMapResponseSchema,
  MeResponseSchema,
  type FormFieldCandidate,
  type FormFieldMapping,
  type FormMapRequest,
  type FormMapResponse,
  type MeResponse,
} from '@formsaathi/contracts';
import type { MockScenarioId } from './types';

export interface MockApiError {
  status: number;
  code: string;
  message: string;
  requestId: string;
}

const SYNTHETIC_PROFILE: Record<string, string> = {
  full_name: 'Asha Verma',
  first_name: 'Asha',
  last_name: 'Verma',
  date_of_birth: '1998-05-14',
  gender: 'Female',
  email: 'asha.verma@example.invalid',
  phone: '9876500000',
  address_line_1: '14 Lotus Enclave, Sector 4',
  city: 'Jaipur',
  state: 'Rajasthan',
  postal_code: '302001',
  country: 'India',
  father_name: 'Ramesh Verma',
  institution_name: 'State Polytechnic Institute',
  certificate_number: 'CERT/2024/0042',
};

function makeRequestId(): string {
  return `req_mock_${Date.now().toString(36)}`;
}

export function mockGetMe(scenario: MockScenarioId): MeResponse {
  if (scenario === 'expired_auth') {
    throw {
      status: 401,
      code: 'UNAUTHENTICATED',
      message: 'Session expired. Please sign in again via FormSaathi.',
      requestId: makeRequestId(),
    } satisfies MockApiError;
  }

  return MeResponseSchema.parse({
    data: {
      user: {
        id: 'mock-user-001',
        email: 'asha.verma@example.invalid',
        displayName: 'Asha Verma (Mock Profile)',
      },
      profileSummary: {
        approvedFieldCount:
          scenario === 'name_split_unconfirmed' ? 9 : Object.keys(SYNTHETIC_PROFILE).length,
        hasConfirmedNameComponents: scenario !== 'name_split_unconfirmed',
      },
    },
    requestId: makeRequestId(),
  });
}

function buildSearchText(field: FormFieldCandidate): string {
  return [
    field.label,
    field.associatedLabel,
    field.name,
    field.id,
    field.placeholder,
    field.autocomplete,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

function matchSelectOption(
  field: FormFieldCandidate,
  rawValue: string
): { matchedValue: string | null } {
  const normalizedTarget = rawValue.trim().toLowerCase();
  for (const option of field.options) {
    if (
      option.value.trim().toLowerCase() === normalizedTarget ||
      option.label.trim().toLowerCase() === normalizedTarget
    ) {
      return { matchedValue: option.value };
    }
  }
  return { matchedValue: null };
}

function mapSingleField(
  field: FormFieldCandidate,
  scenario: MockScenarioId
): FormFieldMapping {
  const text = buildSearchText(field);
  const autocomplete = (field.autocomplete ?? '').toLowerCase();

  // Ambiguous certificate name rule (PRD 15.2)
  if (/\bname as per certificate\b/i.test(text)) {
    return {
      candidateId: field.candidateId,
      canonicalKey: 'full_name',
      sourceFieldKey: 'full_name',
      value: SYNTHETIC_PROFILE.full_name ?? null,
      confidence: 0.82,
      status: 'REVIEW',
      reasonCode: null,
      reason:
        'Certificate name scope may differ from general profile name; please review before filling.',
    };
  }

  // Name component rules (PRD 4.8 & 15.2)
  if (
    autocomplete === 'given-name' ||
    /\b(first.?name|given.?name|fname|applicant.?fname)\b/i.test(text)
  ) {
    if (scenario === 'name_split_unconfirmed') {
      const tokens = (SYNTHETIC_PROFILE.full_name ?? '').trim().split(/\s+/);
      if (tokens.length === 2 && tokens[0]) {
        return {
          candidateId: field.candidateId,
          canonicalKey: 'first_name',
          sourceFieldKey: 'full_name',
          value: tokens[0],
          confidence: 0.78,
          status: 'REVIEW',
          reasonCode: 'AMBIGUOUS_NAME_SPLIT',
          reason:
            'Tentatively split from Full Name; confirm before inserting since First Name is not separately verified.',
        };
      }
      return {
        candidateId: field.candidateId,
        canonicalKey: 'first_name',
        sourceFieldKey: 'full_name',
        value: null,
        confidence: 0.4,
        status: 'SKIPPED',
        reasonCode: 'AMBIGUOUS_NAME_SPLIT',
        reason: 'Multi-token full name cannot be safely split without user confirmation.',
      };
    }

    return {
      candidateId: field.candidateId,
      canonicalKey: 'first_name',
      sourceFieldKey: 'first_name',
      value: SYNTHETIC_PROFILE.first_name ?? null,
      confidence: 0.97,
      status: 'READY',
      reasonCode: null,
      reason: 'Matched verified First Name.',
    };
  }

  if (
    autocomplete === 'family-name' ||
    /\b(last.?name|surname|family.?name|lname)\b/i.test(text)
  ) {
    if (scenario === 'name_split_unconfirmed') {
      const tokens = (SYNTHETIC_PROFILE.full_name ?? '').trim().split(/\s+/);
      if (tokens.length === 2 && tokens[1]) {
        return {
          candidateId: field.candidateId,
          canonicalKey: 'last_name',
          sourceFieldKey: 'full_name',
          value: tokens[1],
          confidence: 0.78,
          status: 'REVIEW',
          reasonCode: 'AMBIGUOUS_NAME_SPLIT',
          reason:
            'Tentatively split from Full Name; confirm before inserting since Last Name is not separately verified.',
        };
      }
      return {
        candidateId: field.candidateId,
        canonicalKey: 'last_name',
        sourceFieldKey: 'full_name',
        value: null,
        confidence: 0.4,
        status: 'SKIPPED',
        reasonCode: 'AMBIGUOUS_NAME_SPLIT',
        reason: 'Multi-token full name cannot be safely split without user confirmation.',
      };
    }

    return {
      candidateId: field.candidateId,
      canonicalKey: 'last_name',
      sourceFieldKey: 'last_name',
      value: SYNTHETIC_PROFILE.last_name ?? null,
      confidence: 0.97,
      status: 'READY',
      reasonCode: null,
      reason: 'Matched verified Last Name.',
    };
  }

  const rules: Array<{
    key: string;
    pattern: RegExp;
    confidence: number;
    reason: string;
  }> = [
    {
      key: 'father_name',
      pattern: /\b(father|father's|pita).*(name)?\b/i,
      confidence: 0.95,
      reason: "Matched verified Father's Name.",
    },
    {
      key: 'full_name',
      pattern: /\b(full.?name|applicant.?name|candidate.?name)\b/i,
      confidence: 0.96,
      reason: 'Matched verified Full Name.',
    },
    {
      key: 'email',
      pattern: /\b(e-?mail|email.?address)\b/i,
      confidence: 0.98,
      reason: 'Matched verified Email.',
    },
    {
      key: 'phone',
      pattern: /\b(phone|mobile|contact.?number|telephone|tel)\b/i,
      confidence: 0.95,
      reason: 'Matched verified Phone Number.',
    },
    {
      key: 'date_of_birth',
      pattern: /\b(date.?of.?birth|dob|birth.?date|bday)\b/i,
      confidence: 0.96,
      reason: 'Matched verified Date of Birth.',
    },
    {
      key: 'gender',
      pattern: /\b(gender|sex)\b/i,
      confidence: 0.94,
      reason: 'Matched verified Gender.',
    },
    {
      key: 'postal_code',
      pattern: /\b(pin.?code|postal.?code|zip.?code|pincode)\b/i,
      confidence: 0.95,
      reason: 'Matched verified Postal Code.',
    },
    {
      key: 'state',
      pattern: /\b(state|province)\b/i,
      confidence: 0.94,
      reason: 'Matched verified State.',
    },
    {
      key: 'city',
      pattern: /\b(city|town)\b/i,
      confidence: 0.94,
      reason: 'Matched verified City.',
    },
    {
      key: 'country',
      pattern: /\b(country|nationality)\b/i,
      confidence: 0.92,
      reason: 'Matched verified Country.',
    },
    {
      key: 'address_line_1',
      pattern: /\b(address|street|residential.?address|mailing.?address|correspondence)\b/i,
      confidence: 0.93,
      reason: 'Matched verified Address Line 1.',
    },
    {
      key: 'institution_name',
      pattern: /\b(institution|school|college|university)\b/i,
      confidence: 0.84,
      reason: 'Matched education institution; please review against this portal section.',
    },
    {
      key: 'certificate_number',
      pattern: /\b(certificate.?no|certificate.?number|cert.?no)\b/i,
      confidence: 0.81,
      reason: 'Document-specific certificate number; review before inserting.',
    },
  ];

  for (const rule of rules) {
    if (!rule.pattern.test(text)) continue;
    const rawValue = SYNTHETIC_PROFILE[rule.key];
    if (!rawValue) break;

    if (field.inputType === 'select-one') {
      const { matchedValue } = matchSelectOption(field, rawValue);
      if (!matchedValue) {
        return {
          candidateId: field.candidateId,
          canonicalKey: rule.key,
          sourceFieldKey: rule.key,
          value: null,
          confidence: rule.confidence,
          status: 'SKIPPED',
          reasonCode: 'OPTION_NOT_MATCHED',
          reason: `Verified value "${rawValue}" does not match any dropdown option.`,
        };
      }
      return {
        candidateId: field.candidateId,
        canonicalKey: rule.key,
        sourceFieldKey: rule.key,
        value: matchedValue,
        confidence: rule.confidence,
        status: rule.confidence >= 0.9 ? 'READY' : 'REVIEW',
        reasonCode: null,
        reason: rule.reason,
      };
    }

    return {
      candidateId: field.candidateId,
      canonicalKey: rule.key,
      sourceFieldKey: rule.key,
      value: rawValue,
      confidence: rule.confidence,
      status: rule.confidence >= 0.9 ? 'READY' : 'REVIEW',
      reasonCode: null,
      reason: rule.reason,
    };
  }

  return {
    candidateId: field.candidateId,
    canonicalKey: null,
    sourceFieldKey: null,
    value: null,
    confidence: 0.15,
    status: 'SKIPPED',
    reasonCode: 'NO_MATCHING_PROFILE_VALUE',
    reason: 'No verified value in the profile matches this field.',
  };
}

export function mockMapFormFields(
  request: FormMapRequest,
  scenario: MockScenarioId
): FormMapResponse {
  if (scenario === 'expired_auth') {
    throw {
      status: 401,
      code: 'UNAUTHENTICATED',
      message: 'Session expired. Please sign in again.',
      requestId: makeRequestId(),
    } satisfies MockApiError;
  }

  if (scenario === 'ai_unavailable') {
    throw {
      status: 503,
      code: 'AI_PROVIDER_UNAVAILABLE',
      message: 'Mapping provider is temporarily unavailable. Retry safely or fill manually.',
      requestId: makeRequestId(),
    } satisfies MockApiError;
  }

  const mappings = request.fields.map((field) => mapSingleField(field, scenario));

  return FormMapResponseSchema.parse({
    data: { mappings },
    requestId: makeRequestId(),
  });
}
