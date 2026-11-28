import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PopupApp } from '../src/popup/PopupApp';

function installChromeMock(options?: {
  signedIn?: boolean;
  fillPartialFail?: boolean;
}) {
  const sendMessageBg = vi.fn(async (msg: { type: string }) => {
    if (msg.type === 'BG_GET_STATE') {
      return {
        ok: true,
        config: {
          apiBaseUrl: 'http://localhost:3000',
          webAppUrl: 'http://localhost:5173',
          apiMode: 'live',
          onboardingAcknowledged: true,
        },
        session: options?.signedIn
          ? {
              accessToken: 'tok',
              expiresAt: new Date(Date.now() + 60000).toISOString(),
              user: { id: 'u1', email: 'asha@example.invalid', displayName: 'Asha' },
            }
          : null,
        mockScenario: 'standard_verified',
      };
    }

    if (msg.type === 'BG_MAP_FIELDS') {
      return {
        ok: true,
        result: {
          requestId: 'req_ui_1',
          fromMock: false,
          mappings: [
            {
              candidateId: 'field-001',
              canonicalKey: 'first_name',
              sourceFieldKey: 'first_name',
              value: 'Asha',
              confidence: 0.97,
              status: 'READY',
              reasonCode: null,
              reason: 'Matched verified First Name.',
            },
            {
              candidateId: 'field-002',
              canonicalKey: 'full_name',
              sourceFieldKey: 'full_name',
              value: 'Asha Verma',
              confidence: 0.82,
              status: 'REVIEW',
              reasonCode: null,
              reason: 'Confirm certificate name scope.',
            },
            {
              candidateId: 'field-003',
              canonicalKey: null,
              sourceFieldKey: null,
              value: null,
              confidence: 0.1,
              status: 'SKIPPED',
              reasonCode: 'NO_MATCHING_PROFILE_VALUE',
              reason: 'No verified value matches Blood Group.',
            },
          ],
        },
      };
    }

    return { ok: true };
  });

  const sendTabMessage = vi.fn(async (_tabId: number, msg: { type: string; instructions?: unknown[] }) => {
    if (msg.type === 'FORMSAATHI_SCAN_PAGE') {
      return {
        ok: true,
        scanResult: {
          scanId: 'scan_1',
          scannedAt: new Date().toISOString(),
          page: { origin: 'https://example.gov.in', title: 'Portal' },
          fields: [
            {
              candidateId: 'field-001',
              label: 'First Name',
              name: 'first_name',
              id: 'first_name',
              placeholder: null,
              inputType: 'text',
              autocomplete: 'given-name',
              required: true,
              associatedLabel: 'First Name',
              sectionHeading: 'Personal',
              options: [],
            },
            {
              candidateId: 'field-002',
              label: 'Name as per certificate',
              name: 'cert_name',
              id: 'cert_name',
              placeholder: null,
              inputType: 'text',
              autocomplete: null,
              required: false,
              associatedLabel: 'Name as per certificate',
              sectionHeading: 'Personal',
              options: [],
            },
            {
              candidateId: 'field-003',
              label: 'Blood Group',
              name: 'blood_group',
              id: 'blood_group',
              placeholder: null,
              inputType: 'text',
              autocomplete: null,
              required: false,
              associatedLabel: 'Blood Group',
              sectionHeading: 'Personal',
              options: [],
            },
          ],
          localSkipped: [],
          unsupportedContexts: [],
          excludedControlCount: 2,
          stale: false,
        },
      };
    }

    if (msg.type === 'FORMSAATHI_FILL_FIELDS') {
      return {
        ok: true,
        summary: options?.fillPartialFail
          ? {
              attemptedCount: 1,
              filledCount: 0,
              failedCount: 1,
              formSubmitted: false,
              outcomes: [
                {
                  candidateId: 'field-001',
                  ok: false,
                  reasonCode: 'FILL_VERIFICATION_FAILED',
                  reason: 'Page script rejected the value.',
                },
              ],
            }
          : {
              attemptedCount: 1,
              filledCount: 1,
              failedCount: 0,
              formSubmitted: false,
              outcomes: [
                {
                  candidateId: 'field-001',
                  ok: true,
                  verifiedValue: 'Asha',
                  reasonCode: null,
                  reason: 'Filled and verified.',
                },
              ],
            },
      };
    }

    return { ok: true };
  });

  vi.stubGlobal('chrome', {
    runtime: {
      sendMessage: sendMessageBg,
      onMessage: { addListener: vi.fn(), removeListener: vi.fn() },
    },
    tabs: {
      query: vi.fn(async () => [{ id: 10, url: 'https://example.gov.in/form' }]),
      sendMessage: sendTabMessage,
      create: vi.fn(),
    },
    scripting: {
      executeScript: vi.fn(async () => []),
    },
  });

  return { sendMessageBg, sendTabMessage };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('popup/PopupApp — auth, preview, Fill all safe fields, and partial failures', () => {
  it('shows sign-in handoff when signed out and never asks for a Gemini/API key', async () => {
    installChromeMock({ signedIn: false });
    render(<PopupApp />);

    await waitFor(() => {
      expect(screen.getByText(/Sign in via FormSaathi Web App/i)).toBeInTheDocument();
    });
    expect(screen.queryByPlaceholderText(/gemini/i)).not.toBeInTheDocument();
  });

  it('fills only READY fields on clicking Fill all safe fields and renders Review/Skipped separately', async () => {
    const { sendTabMessage } = installChromeMock({ signedIn: true });
    render(<PopupApp />);

    const fillBtn = await screen.findByRole('button', { name: /Fill all safe fields \(1\)/i });
    expect(screen.getByText('Ready to fill (safe)')).toBeInTheDocument();
    expect(screen.getByText('Needs your review')).toBeInTheDocument();
    expect(screen.getByText('Skipped (untouched)')).toBeInTheDocument();

    fireEvent.click(fillBtn);

    await waitFor(() => {
      expect(screen.getByText(/Filled 1 of 1 field\(s\)/i)).toBeInTheDocument();
    });

    const fillCall = sendTabMessage.mock.calls.find(
      (call) => call[1].type === 'FORMSAATHI_FILL_FIELDS'
    );
    expect(fillCall).toBeDefined();
    expect(fillCall?.[1].instructions).toEqual([
      {
        candidateId: 'field-001',
        value: 'Asha',
        expectedInputType: 'text',
        allowOverwrite: false,
      },
    ]);
  });

  it('surfaces partial fill failures visibly instead of hiding them', async () => {
    installChromeMock({ signedIn: true, fillPartialFail: true });
    render(<PopupApp />);

    const fillBtn = await screen.findByRole('button', { name: /Fill all safe fields \(1\)/i });
    fireEvent.click(fillBtn);

    await waitFor(() => {
      expect(screen.getByText(/1 failed verification/i)).toBeInTheDocument();
      expect(screen.getByText(/FILL_VERIFICATION_FAILED/i)).toBeInTheDocument();
    });
  });
});
