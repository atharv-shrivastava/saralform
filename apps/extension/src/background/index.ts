import { FormSaathiApiError, fetchMe, postSafeAuditEvent, requestFormMap } from '../shared/apiClient';
import { mockGetMe, mockMapFormFields, type MockApiError } from '../shared/mockApi';
import {
  clearSession,
  consumePendingAuthState,
  getConfig,
  getMockScenario,
  getSession,
  setConfig,
  setMockScenario,
  setPendingAuthState,
  setSession,
} from '../shared/storage';
import type { BackgroundRequest, ExtensionSession } from '../shared/types';

function toErrorPayload(err: unknown): { code: string; message: string; requestId: string } {
  if (err instanceof FormSaathiApiError) {
    return { code: err.code, message: err.message, requestId: err.requestId };
  }
  if (err && typeof err === 'object' && 'code' in err && 'message' in err) {
    const m = err as MockApiError;
    return {
      code: String(m.code),
      message: String(m.message),
      requestId: m.requestId ?? 'req_mock_err',
    };
  }
  return {
    code: 'API_UNAVAILABLE',
    message: err instanceof Error ? err.message : 'Unexpected extension error.',
    requestId: `req_ext_${Date.now().toString(36)}`,
  };
}

async function handleVerifyAndStoreToken(
  accessToken: string,
  expiresAt?: string
): Promise<{ ok: true; session: ExtensionSession } | { ok: false; error: ReturnType<typeof toErrorPayload> }> {
  const config = await getConfig();
  try {
    const me = await fetchMe({
      apiBaseUrl: config.apiBaseUrl,
      accessToken: accessToken.trim(),
    });
    const session: ExtensionSession = {
      accessToken: accessToken.trim(),
      expiresAt:
        expiresAt ?? new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      user: me.data.user,
      profileSummary: me.data.profileSummary,
    };
    await setSession(session);
    return { ok: true, session };
  } catch (err) {
    return { ok: false, error: toErrorPayload(err) };
  }
}

chrome.runtime.onMessage.addListener(
  (
    message: BackgroundRequest,
    _sender,
    sendResponse: (response: unknown) => void
  ) => {
    if (!message || typeof message.type !== 'string' || !message.type.startsWith('BG_')) {
      return false;
    }

    void (async () => {
      switch (message.type) {
        case 'BG_GET_STATE': {
          const [config, session, mockScenario] = await Promise.all([
            getConfig(),
            getSession(),
            getMockScenario(),
          ]);
          sendResponse({ ok: true, config, session, mockScenario });
          return;
        }

        case 'BG_SET_CONFIG': {
          const config = await setConfig(message.patch);
          sendResponse({ ok: true, config });
          return;
        }

        case 'BG_SET_MOCK_SCENARIO': {
          await setMockScenario(message.scenario);
          if (message.scenario === 'expired_auth') {
            await clearSession();
          }
          sendResponse({ ok: true, mockScenario: message.scenario });
          return;
        }

        case 'BG_START_AUTH_HANDOFF': {
          const config = await getConfig();
          if (config.apiMode === 'mock') {
            const scenario = await getMockScenario();
            try {
              const me = mockGetMe(scenario === 'expired_auth' ? 'standard_verified' : scenario);
              if (scenario === 'expired_auth') {
                await setMockScenario('standard_verified');
              }
              const session: ExtensionSession = {
                accessToken: 'mock-session-token',
                expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
                user: me.data.user,
                profileSummary: me.data.profileSummary,
              };
              await setSession(session);
              sendResponse({ ok: true, mode: 'mock', session });
            } catch (err) {
              sendResponse({ ok: false, error: toErrorPayload(err) });
            }
            return;
          }

          const extensionPage = new URL('/extension', config.webAppUrl);
          await chrome.tabs.create({ url: extensionPage.toString() });
          sendResponse({ ok: true, mode: 'live', handoffOpened: true });
          return;
        }

        case 'BG_EXCHANGE_HANDOFF_CODE': {
          const config = await getConfig();
          try {
            const response = await fetch(config.apiBaseUrl + '/api/v1/auth/extension-exchange', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
              body: JSON.stringify({ handoffCode: message.handoffCode.trim() }),
            });
            const body = (await response.json().catch(() => ({}))) as {
              data?: { access_token?: string };
              error?: { code?: string; message?: string };
              requestId?: string;
            };
            if (!response.ok || !body.data?.access_token) {
              throw new FormSaathiApiError({
                code: body.error?.code ?? (response.status === 401 ? 'UNAUTHENTICATED' : 'API_UNAVAILABLE'),
                message: body.error?.message ?? 'Could not exchange the pairing code. Generate a new code and try again.',
                requestId: body.requestId ?? 'req_pair_' + Date.now().toString(36),
                status: response.status,
              });
            }
            const result = await handleVerifyAndStoreToken(body.data.access_token);
            sendResponse(result);
          } catch (err) {
            sendResponse({ ok: false, error: toErrorPayload(err) });
          }
          return;
        }

        case 'BG_SIGN_OUT': {
          await clearSession();
          sendResponse({ ok: true });
          return;
        }

        case 'BG_MAP_FIELDS': {
          const config = await getConfig();
          const session = await getSession();

          if (!session) {
            sendResponse({
              ok: false,
              error: {
                code: 'UNAUTHENTICATED',
                message: 'Sign in with FormSaathi before mapping form fields.',
                requestId: `req_auth_${Date.now().toString(36)}`,
              },
            });
            return;
          }

          if (config.apiMode === 'mock') {
            const scenario = await getMockScenario();
            try {
              const res = mockMapFormFields(
                {
                  page: { origin: message.page.origin, title: message.page.title },
                  fields: message.fields,
                },
                scenario
              );
              if (scenario === 'expired_auth') {
                await clearSession();
              }
              sendResponse({
                ok: true,
                result: {
                  requestId: res.requestId,
                  mappings: res.data.mappings,
                  fromMock: true,
                },
              });
            } catch (err) {
              const errorPayload = toErrorPayload(err);
              if (errorPayload.code === 'UNAUTHENTICATED') {
                await clearSession();
              }
              sendResponse({ ok: false, error: errorPayload });
            }
            return;
          }

          try {
            const res = await requestFormMap({
              apiBaseUrl: config.apiBaseUrl,
              accessToken: session.accessToken,
              payload: {
                page: { origin: message.page.origin, title: message.page.title },
                fields: message.fields,
              },
            });
            sendResponse({
              ok: true,
              result: {
                requestId: res.requestId,
                mappings: res.data.mappings,
                fromMock: false,
              },
            });
          } catch (err) {
            const errorPayload = toErrorPayload(err);
            if (errorPayload.code === 'UNAUTHENTICATED') {
              await clearSession();
            }
            sendResponse({ ok: false, error: errorPayload });
          }
          return;
        }

        case 'BG_RECORD_AUDIT': {
          const config = await getConfig();
          const session = await getSession();
          if (!session || config.apiMode !== 'live') {
            sendResponse({ ok: true, skipped: true });
            return;
          }
          await postSafeAuditEvent({
            apiBaseUrl: config.apiBaseUrl,
            accessToken: session.accessToken,
            event: {
              eventType: message.eventType,
              resourceType: 'FORM_PAGE',
              resourceId: message.pageOrigin,
              metadataSafe: {
                pageOrigin: message.pageOrigin,
                detectedCount: message.detectedCount,
                readyCount: message.readyCount,
                reviewCount: message.reviewCount,
                skippedCount: message.skippedCount,
                filledCount: message.filledCount,
                failedCount: message.failedCount,
                mappingRequestId: message.mappingRequestId,
              },
            },
          });
          sendResponse({ ok: true });
          return;
        }
      }
    })();

    return true;
  }
);

chrome.runtime.onMessageExternal.addListener(
  (message: unknown, sender, sendResponse: (response: unknown) => void) => {
    void (async () => {
      if (!message || typeof message !== 'object') {
        sendResponse({ ok: false, error: 'INVALID_MESSAGE' });
        return;
      }

      const payload = message as {
        type?: string;
        accessToken?: string;
        state?: string;
        expiresAt?: string;
      };

      if (payload.type !== 'FORMSAATHI_AUTH_HANDOFF' || !payload.accessToken || !payload.state) {
        sendResponse({ ok: false, error: 'INVALID_HANDOFF_PAYLOAD' });
        return;
      }

      const config = await getConfig();
      const senderOrigin = sender.origin ?? '';
      if (senderOrigin !== config.webAppUrl) {
        sendResponse({ ok: false, error: 'UNTRUSTED_ORIGIN' });
        return;
      }

      const stateValid = await consumePendingAuthState(payload.state);
      if (!stateValid) {
        sendResponse({ ok: false, error: 'INVALID_OR_EXPIRED_STATE' });
        return;
      }

      const result = await handleVerifyAndStoreToken(
        payload.accessToken,
        payload.expiresAt
      );
      sendResponse(result);
    })();

    return true;
  }
);
