import { describe, expect, it, vi } from 'vitest';
import { FormSaathiApiError, reconcileMappings, requestFormMap } from '../src/shared/apiClient';
import { mockMapFormFields } from '../src/shared/mockApi';
import type { FormFieldCandidate } from '@formsaathi/contracts';

const SAMPLE_FIELD: FormFieldCandidate = {
  candidateId: 'field-001',
  label: 'Applicant Given Name',
  name: 'applicant_fname',
  id: 'applicantFirstName',
  placeholder: 'Enter given name',
  inputType: 'text',
  autocomplete: 'given-name',
  required: true,
  associatedLabel: 'Applicant Given Name',
  sectionHeading: 'Personal Details',
  options: [],
};

describe('shared/apiClient & mockApi — contract validation and error handling', () => {
  it('validates and returns valid form-map response from backend', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            mappings: [
              {
                candidateId: 'field-001',
                canonicalKey: 'first_name',
                sourceFieldKey: 'first_name',
                value: 'Example',
                confidence: 0.96,
                status: 'READY',
                reasonCode: null,
                reason: 'Matched verified profile field.',
              },
            ],
          },
          requestId: 'req_123',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await requestFormMap({
      apiBaseUrl: 'http://localhost:3000',
      accessToken: 'token-abc',
      payload: {
        page: { origin: 'https://example.gov.in', title: 'Applicant Details' },
        fields: [SAMPLE_FIELD],
      },
    });

    expect(res.requestId).toBe('req_123');
    expect(res.data.mappings[0]?.status).toBe('READY');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('rejects invalid schema AI output with INVALID_AI_OUTPUT', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            mappings: [
              {
                candidateId: 'field-001',
                canonicalKey: 'first_name',
                sourceFieldKey: 'first_name',
                value: 'Invented',
                confidence: 0.99,
                status: 'SKIPPED', // Invalid: SKIPPED must have value: null
                reasonCode: 'LOW_CONFIDENCE',
                reason: 'Invalid combination',
              },
            ],
          },
          requestId: 'req_bad',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      requestFormMap({
        apiBaseUrl: 'http://localhost:3000',
        accessToken: 'token-abc',
        payload: {
          page: { origin: 'https://example.gov.in', title: 'Applicant Details' },
          fields: [SAMPLE_FIELD],
        },
      })
    ).rejects.toMatchObject({ code: 'INVALID_AI_OUTPUT' });

    vi.unstubAllGlobals();
  });

  it('surfaces UNAUTHENTICATED and AI_PROVIDER_UNAVAILABLE error envelopes cleanly', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 'AI_PROVIDER_UNAVAILABLE',
            message: 'Provider quota reached',
            details: [],
          },
          requestId: 'req_503',
        }),
        { status: 503, headers: { 'content-type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    try {
      await requestFormMap({
        apiBaseUrl: 'http://localhost:3000',
        accessToken: 'token-abc',
        payload: {
          page: { origin: 'https://example.gov.in', title: 'Applicant Details' },
          fields: [SAMPLE_FIELD],
        },
      });
      expect.unreachable('Expected error');
    } catch (err) {
      expect(err).toBeInstanceOf(FormSaathiApiError);
      const apiErr = err as FormSaathiApiError;
      expect(apiErr.code).toBe('AI_PROVIDER_UNAVAILABLE');
      expect(apiErr.requestId).toBe('req_503');
    }

    vi.unstubAllGlobals();
  });

  it('never silently omits a sent candidateId during reconciliation', () => {
    const reconciled = reconcileMappings([SAMPLE_FIELD], []);
    expect(reconciled).toHaveLength(1);
    expect(reconciled[0]).toMatchObject({
      candidateId: 'field-001',
      status: 'SKIPPED',
      value: null,
      reasonCode: 'NO_MATCHING_PROFILE_VALUE',
    });
  });

  it('handles full_name tentative split as REVIEW and unmatched select as OPTION_NOT_MATCHED in mock API', () => {
    const certNameField: FormFieldCandidate = {
      ...SAMPLE_FIELD,
      candidateId: 'field-002',
      label: 'Name as per certificate',
      name: 'cert_name',
      autocomplete: null,
    };
    const districtSelect: FormFieldCandidate = {
      ...SAMPLE_FIELD,
      candidateId: 'field-003',
      label: 'State',
      name: 'state',
      inputType: 'select-one',
      autocomplete: null,
      options: [{ label: 'Maharashtra', value: 'Maharashtra' }],
    };

    const standard = mockMapFormFields(
      {
        page: { origin: 'https://example.gov.in', title: 'Portal' },
        fields: [SAMPLE_FIELD, certNameField, districtSelect],
      },
      'standard_verified'
    );
    expect(standard.data.mappings[0]?.status).toBe('READY');
    expect(standard.data.mappings[1]?.status).toBe('REVIEW');
    expect(standard.data.mappings[2]).toMatchObject({
      status: 'SKIPPED',
      value: null,
      reasonCode: 'OPTION_NOT_MATCHED',
    });

    const unconfirmedSplit = mockMapFormFields(
      {
        page: { origin: 'https://example.gov.in', title: 'Portal' },
        fields: [SAMPLE_FIELD],
      },
      'name_split_unconfirmed'
    );
    expect(unconfirmedSplit.data.mappings[0]).toMatchObject({
      status: 'REVIEW',
      reasonCode: 'AMBIGUOUS_NAME_SPLIT',
      sourceFieldKey: 'full_name',
    });
  });
});
