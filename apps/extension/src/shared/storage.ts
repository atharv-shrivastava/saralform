import type {
  ExtensionConfig,
  ExtensionSession,
  MockScenarioId,
  PendingAuthState,
} from './types';

export const DEFAULT_CONFIG: ExtensionConfig = {
  apiBaseUrl: 'https://saralform-api.vercel.app',
  webAppUrl: 'https://saralform-web.vercel.app',
  apiMode: 'live',
  onboardingAcknowledged: false,
};

const SESSION_KEY = 'formsaathi_session';
const PENDING_AUTH_KEY = 'formsaathi_pending_auth';
const MOCK_SCENARIO_KEY = 'formsaathi_mock_scenario';
const CONFIG_KEY = 'formsaathi_config';

/**
 * Normalizes a base URL without trailing slash. Only http(s) URLs are allowed.
 */
export function normalizeOriginUrl(raw: string, fallback: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return fallback;
    }
    return parsed.origin;
  } catch {
    return fallback;
  }
}

/**
 * Auth tokens MUST live only in short-lived chrome.storage.session, never chrome.storage.local.
 */
export async function getSession(): Promise<ExtensionSession | null> {
  const result = await chrome.storage.session.get(SESSION_KEY);
  const raw = result[SESSION_KEY] as ExtensionSession | undefined;
  if (!raw || !raw.accessToken) return null;

  const expiresMs = Date.parse(raw.expiresAt);
  if (Number.isFinite(expiresMs) && Date.now() >= expiresMs) {
    await clearSession();
    return null;
  }
  return raw;
}

export async function setSession(session: ExtensionSession): Promise<void> {
  await chrome.storage.session.set({ [SESSION_KEY]: session });
}

export async function clearSession(): Promise<void> {
  await chrome.storage.session.remove([SESSION_KEY, PENDING_AUTH_KEY]);
}

export async function setPendingAuthState(pending: PendingAuthState): Promise<void> {
  await chrome.storage.session.set({ [PENDING_AUTH_KEY]: pending });
}

export async function consumePendingAuthState(expectedState: string): Promise<boolean> {
  const result = await chrome.storage.session.get(PENDING_AUTH_KEY);
  const pending = result[PENDING_AUTH_KEY] as PendingAuthState | undefined;
  await chrome.storage.session.remove(PENDING_AUTH_KEY);
  if (!pending) return false;
  const maxAgeMs = 10 * 60 * 1000;
  if (Date.now() - pending.createdAt > maxAgeMs) return false;
  return pending.state === expectedState;
}

export async function getMockScenario(): Promise<MockScenarioId> {
  const result = await chrome.storage.session.get(MOCK_SCENARIO_KEY);
  const value = result[MOCK_SCENARIO_KEY] as MockScenarioId | undefined;
  return value ?? 'standard_verified';
}

export async function setMockScenario(scenario: MockScenarioId): Promise<void> {
  await chrome.storage.session.set({ [MOCK_SCENARIO_KEY]: scenario });
}

/**
 * Non-PII extension configuration only (API/Web App origin, mode, onboarding flag).
 * Profile values, extracted document facts, and auth tokens are NEVER written here.
 */
export async function getConfig(): Promise<ExtensionConfig> {
  const result = await chrome.storage.local.get(CONFIG_KEY);
  const saved = result[CONFIG_KEY] as Partial<ExtensionConfig> | undefined;
  return {
    apiBaseUrl: normalizeOriginUrl(
      saved?.apiBaseUrl ?? DEFAULT_CONFIG.apiBaseUrl,
      DEFAULT_CONFIG.apiBaseUrl
    ),
    webAppUrl: normalizeOriginUrl(
      saved?.webAppUrl ?? DEFAULT_CONFIG.webAppUrl,
      DEFAULT_CONFIG.webAppUrl
    ),
    apiMode: saved?.apiMode === 'mock' ? 'mock' : 'live',
    onboardingAcknowledged: Boolean(saved?.onboardingAcknowledged),
  };
}

export async function setConfig(patch: Partial<ExtensionConfig>): Promise<ExtensionConfig> {
  const current = await getConfig();
  const next: ExtensionConfig = {
    apiBaseUrl:
      patch.apiBaseUrl !== undefined
        ? normalizeOriginUrl(patch.apiBaseUrl, current.apiBaseUrl)
        : current.apiBaseUrl,
    webAppUrl:
      patch.webAppUrl !== undefined
        ? normalizeOriginUrl(patch.webAppUrl, current.webAppUrl)
        : current.webAppUrl,
    apiMode: patch.apiMode ?? current.apiMode,
    onboardingAcknowledged:
      patch.onboardingAcknowledged ?? current.onboardingAcknowledged,
  };
  await chrome.storage.local.set({ [CONFIG_KEY]: next });
  return next;
}
