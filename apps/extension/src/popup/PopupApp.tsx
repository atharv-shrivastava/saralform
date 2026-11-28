import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormFieldCandidate, FormFieldMapping } from '@formsaathi/contracts';
import { explainReasonCode, formatSourceProvenance } from '../shared/reasons';
import type {
  BackgroundRequest,
  ExtensionConfig,
  ExtensionSession,
  FieldFillOutcome,
  FillBatchSummary,
  FillInstruction,
  MappingListResult,
  MockScenarioId,
  ScanResult,
} from '../shared/types';

interface PopupError {
  code: string;
  message: string;
  requestId?: string;
}

async function sendBg<T>(req: BackgroundRequest): Promise<T> {
  return (await chrome.runtime.sendMessage(req)) as T;
}

async function getActiveTab(): Promise<chrome.tabs.Tab | null> {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0] ?? null;
}

function isSupportedTabUrl(url: string | undefined): boolean {
  if (!url) return false;
  return (
    url.startsWith('http://') ||
    url.startsWith('https://') ||
    url.startsWith('file://')
  );
}

export const PopupApp: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [filling, setFilling] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const [config, setConfig] = useState<ExtensionConfig | null>(null);
  const [session, setSession] = useState<ExtensionSession | null>(null);
  const [mockScenario, setMockScenario] =
    useState<MockScenarioId>('standard_verified');

  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [mappingResult, setMappingResult] = useState<MappingListResult | null>(null);
  const [fillOutcomes, setFillOutcomes] = useState<Record<string, FieldFillOutcome>>({});
  const [lastBatchSummary, setLastBatchSummary] = useState<FillBatchSummary | null>(null);
  const [userSkippedIds, setUserSkippedIds] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<PopupError | null>(null);

  // Manual handoff token input (used when user copies short-lived handoff token from web app)
  const [manualToken, setManualToken] = useState('');
  const [apiInput, setApiInput] = useState('');
  const [webInput, setWebInput] = useState('');

  const refreshBgState = useCallback(async () => {
    const res = await sendBg<{
      ok: boolean;
      config: ExtensionConfig;
      session: ExtensionSession | null;
      mockScenario: MockScenarioId;
    }>({ type: 'BG_GET_STATE' });

    setConfig(res.config);
    setSession(res.session);
    setMockScenario(res.mockScenario);
    setApiInput(res.config.apiBaseUrl);
    setWebInput(res.config.webAppUrl);
    return res;
  }, []);

  const runScanAndMap = useCallback(
    async (activeSession: ExtensionSession | null) => {
      setError(null);
      setLastBatchSummary(null);
      setFillOutcomes({});
      setUserSkippedIds({});

      if (!activeSession) {
        setScanResult(null);
        setMappingResult(null);
        return;
      }

      const tab = await getActiveTab();
      if (!tab?.id || !isSupportedTabUrl(tab.url)) {
        setScanResult(null);
        setMappingResult(null);
        setError({
          code: 'UNSUPPORTED_PAGE_CONTEXT',
          message:
            'This browser tab cannot be inspected (internal browser pages and extension galleries are excluded).',
        });
        return;
      }

      setScanning(true);
      try {
        try {
          await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            files: ['content.js'],
          });
        } catch {
          throw {
            code: 'UNSUPPORTED_PAGE_CONTEXT',
            message:
              'Cannot access this page context. For local HTML files, enable "Allow access to file URLs" in extension details.',
          };
        }

        const scanReply = (await chrome.tabs.sendMessage(tab.id, {
          type: 'FORMSAATHI_SCAN_PAGE',
        })) as { ok: boolean; scanResult: ScanResult };

        const scanned = scanReply.scanResult;
        setScanResult(scanned);

        if (scanned.fields.length === 0) {
          setMappingResult({
            requestId: 'req_no_candidates',
            mappings: [],
            fromMock: false,
          });
          return;
        }

        const mapReply = await sendBg<
          | { ok: true; result: MappingListResult }
          | { ok: false; error: PopupError }
        >({
          type: 'BG_MAP_FIELDS',
          page: scanned.page,
          fields: scanned.fields,
        });

        if (!mapReply.ok) {
          if (mapReply.error.code === 'UNAUTHENTICATED') {
            setSession(null);
          }
          setMappingResult(null);
          setError(mapReply.error);
          return;
        }

        setMappingResult(mapReply.result);

        const readyCount = mapReply.result.mappings.filter(
          (m) => m.status === 'READY'
        ).length;
        const reviewCount = mapReply.result.mappings.filter(
          (m) => m.status === 'REVIEW'
        ).length;
        const skippedCount =
          mapReply.result.mappings.filter((m) => m.status === 'SKIPPED').length +
          scanned.localSkipped.length;

        void sendBg({
          type: 'BG_RECORD_AUDIT',
          eventType: 'EXTENSION_SCAN',
          pageOrigin: scanned.page.origin,
          detectedCount: scanned.fields.length + scanned.localSkipped.length,
          readyCount,
          reviewCount,
          skippedCount,
          filledCount: 0,
          failedCount: 0,
          mappingRequestId: mapReply.result.requestId,
        });
      } catch (err) {
        if (err && typeof err === 'object' && 'code' in err && 'message' in err) {
          setError(err as PopupError);
        } else {
          setError({
            code: 'UNSUPPORTED_PAGE_CONTEXT',
            message:
              err instanceof Error
                ? err.message
                : 'Failed to scan this page safely.',
          });
        }
      } finally {
        setScanning(false);
      }
    },
    []
  );

  useEffect(() => {
    void (async () => {
      const state = await refreshBgState();
      setLoading(false);
      if (state.session) {
        await runScanAndMap(state.session);
      }
    })();

    const onRuntimeMessage = (msg: { type?: string; urlChanged?: boolean }) => {
      if (msg?.type === 'FORMSAATHI_PAGE_CHANGED') {
        setScanResult((prev) => (prev ? { ...prev, stale: true } : prev));
      }
    };
    chrome.runtime.onMessage.addListener(onRuntimeMessage);
    return () => {
      chrome.runtime.onMessage.removeListener(onRuntimeMessage);
    };
  }, [refreshBgState, runScanAndMap]);

  const fieldById = useMemo(() => {
    const map = new Map<string, FormFieldCandidate>();
    for (const f of scanResult?.fields ?? []) {
      map.set(f.candidateId, f);
    }
    return map;
  }, [scanResult]);

  const effectiveMappings = useMemo(() => {
    const all = mappingResult?.mappings ?? [];
    return all.map((m) => {
      if (m.status === 'REVIEW' && userSkippedIds[m.candidateId]) {
        return {
          ...m,
          status: 'SKIPPED' as const,
          reasonCode: 'USER_SKIPPED',
          reason: 'Skipped by user during review.',
        };
      }
      return m;
    });
  }, [mappingResult, userSkippedIds]);

  const readyMappings = useMemo(
    () => effectiveMappings.filter((m) => m.status === 'READY'),
    [effectiveMappings]
  );
  const reviewMappings = useMemo(
    () => effectiveMappings.filter((m) => m.status === 'REVIEW'),
    [effectiveMappings]
  );
  const backendSkippedMappings = useMemo(
    () => effectiveMappings.filter((m) => m.status === 'SKIPPED'),
    [effectiveMappings]
  );

  const detectedCount =
    (scanResult?.fields.length ?? 0) + (scanResult?.localSkipped.length ?? 0);
  const totalSkippedCount =
    backendSkippedMappings.length + (scanResult?.localSkipped.length ?? 0);

  const executeFill = async (
    items: FormFieldMapping[],
    auditType: 'EXTENSION_FILL_SAFE' | 'EXTENSION_FILL_REVIEW'
  ) => {
    const tab = await getActiveTab();
    if (!tab?.id || !scanResult) return;

    const instructions: FillInstruction[] = [];
    for (const item of items) {
      const candidate = fieldById.get(item.candidateId);
      if (!candidate || item.value === null) continue;
      instructions.push({
        candidateId: item.candidateId,
        value: item.value,
        expectedInputType: candidate.inputType as FillInstruction['expectedInputType'],
        allowOverwrite: false,
      });
    }

    if (instructions.length === 0) return;

    setFilling(true);
    try {
      const reply = (await chrome.tabs.sendMessage(tab.id, {
        type: 'FORMSAATHI_FILL_FIELDS',
        instructions,
      })) as { ok: boolean; summary: FillBatchSummary };

      const summary = reply.summary;
      setLastBatchSummary(summary);
      setFillOutcomes((prev) => {
        const next = { ...prev };
        for (const outcome of summary.outcomes) {
          next[outcome.candidateId] = outcome;
        }
        return next;
      });

      void sendBg({
        type: 'BG_RECORD_AUDIT',
        eventType: auditType,
        pageOrigin: scanResult.page.origin,
        detectedCount,
        readyCount: readyMappings.length,
        reviewCount: reviewMappings.length,
        skippedCount: totalSkippedCount,
        filledCount: summary.filledCount,
        failedCount: summary.failedCount,
        mappingRequestId: mappingResult?.requestId ?? null,
      });
    } catch {
      setError({
        code: 'UNSUPPORTED_PAGE_CONTEXT',
        message: 'Could not reach the page to fill fields. Click Refresh scan and try again.',
      });
    } finally {
      setFilling(false);
    }
  };

  const handleStartAuth = async () => {
    setError(null);
    const res = await sendBg<
      | { ok: true; mode: 'mock'; session: ExtensionSession }
      | { ok: true; mode: 'live'; handoffOpened: true }
      | { ok: false; error: PopupError }
    >({ type: 'BG_START_AUTH_HANDOFF' });

    if (!res.ok) {
      setError(res.error);
      return;
    }

    if (res.mode === 'mock') {
      setSession(res.session);
      await runScanAndMap(res.session);
    }
  };

  const handleExchangePairingCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualToken.trim()) return;
    setError(null);
    const res = await sendBg<
      | { ok: true; session: ExtensionSession }
      | { ok: false; error: PopupError }
    >({ type: 'BG_EXCHANGE_HANDOFF_CODE', handoffCode: manualToken.trim() });

    if (!res.ok) {
      setError(res.error);
      return;
    }
    setManualToken('');
    setSession(res.session);
    await runScanAndMap(res.session);
  };

  const handleSignOut = async () => {
    await sendBg({ type: 'BG_SIGN_OUT' });
    setSession(null);
    setScanResult(null);
    setMappingResult(null);
    setLastBatchSummary(null);
    setFillOutcomes({});
    setError(null);
  };

  const handleOpenWebApp = () => {
    if (!config) return;
    void chrome.tabs.create({ url: config.webAppUrl });
  };

  const handleAcknowledgeOnboarding = async () => {
    const res = await sendBg<{ ok: boolean; config: ExtensionConfig }>({
      type: 'BG_SET_CONFIG',
      patch: { onboardingAcknowledged: true },
    });
    setConfig(res.config);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    let apiOrigin: string;
    try {
      apiOrigin = new URL(apiInput).origin;
    } catch {
      setError({
        code: 'API_UNAVAILABLE',
        message: 'Enter a valid API URL, including https://.',
      });
      return;
    }

    const granted = await chrome.permissions.request({
      origins: [`${apiOrigin}/*`],
    });
    if (!granted) {
      setError({
        code: 'API_UNAVAILABLE',
        message: 'Permission to connect to the SaralForm API was not granted. Allow the API site in the browser prompt, then save again.',
      });
      return;
    }

    const res = await sendBg<{ ok: boolean; config: ExtensionConfig }>({
      type: 'BG_SET_CONFIG',
      patch: {
        apiBaseUrl: apiInput,
        webAppUrl: webInput,
      },
    });
    setConfig(res.config);
    setShowSettings(false);
  };

  const handleModeToggle = async (mode: 'live' | 'mock') => {
    await sendBg({ type: 'BG_SIGN_OUT' });
    const res = await sendBg<{ ok: boolean; config: ExtensionConfig }>({
      type: 'BG_SET_CONFIG',
      patch: { apiMode: mode },
    });
    setConfig(res.config);
    setSession(null);
    setScanResult(null);
    setMappingResult(null);
    setError(null);
  };

  const handleMockScenarioChange = async (scenario: MockScenarioId) => {
    await sendBg({ type: 'BG_SET_MOCK_SCENARIO', scenario });
    setMockScenario(scenario);
    if (scenario === 'expired_auth') {
      setSession(null);
      setMappingResult(null);
      setError({
        code: 'UNAUTHENTICATED',
        message: explainReasonCode('UNAUTHENTICATED'),
      });
    } else if (session) {
      await runScanAndMap(session);
    }
  };

  if (loading || !config) {
    return (
      <main className="app">
        <div className="card">Loading SaralForm…</div>
      </main>
    );
  }

  return (
    <main className="app">
      <header className="header">
        <div>
          <h1 className="brand-title">SaralForm</h1>
          <div className="brand-sub">
            {session
              ? `Signed in: ${session.user.displayName || session.user.email || session.user.id}`
              : 'Not signed in'}
          </div>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleOpenWebApp}
          >
            Open web app
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setShowSettings((v) => !v)}
          >
            {showSettings ? 'Close' : 'Settings'}
          </button>
          {session && (
            <button type="button" className="btn btn-sm" onClick={handleSignOut}>
              Sign out
            </button>
          )}
        </div>
      </header>

      {!config.onboardingAcknowledged && (
        <section className="notice notice-info" aria-label="Permissions and privacy">
          <strong>Why SaralForm asks for active-tab access:</strong>
          <div>
            When you open SaralForm on a form, it reads only visible, empty,
            supported field labels and sends them to your authenticated backend.
            Passwords, OTPs, radio buttons, checkboxes, and feedback boxes are
            excluded. Profile values are never stored in extension local storage,
            and forms are never submitted automatically.
          </div>
          <div style={{ marginTop: 6 }}>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={handleAcknowledgeOnboarding}
            >
              Got it
            </button>
          </div>
        </section>
      )}

      {showSettings && (
        <section className="card form-stack" aria-label="Extension settings">
          <div className="row-between">
            <strong>Connection mode</strong>
            <div className="header-actions">
              <button
                type="button"
                className={`btn btn-sm ${config.apiMode === 'live' ? 'btn-primary' : ''}`}
                onClick={() => handleModeToggle('live')}
              >
                Live API
              </button>
              <button
                type="button"
                className={`btn btn-sm ${config.apiMode === 'mock' ? 'btn-primary' : ''}`}
                onClick={() => handleModeToggle('mock')}
              >
                Mock API (Gate 3)
              </button>
            </div>
          </div>

          {config.apiMode === 'mock' ? (
            <label className="input-label">
              Mock API test scenario
              <select
                className="text-input"
                value={mockScenario}
                onChange={(e) =>
                  void handleMockScenarioChange(e.target.value as MockScenarioId)
                }
              >
                <option value="standard_verified">
                  Verified profile (READY + REVIEW + SKIPPED)
                </option>
                <option value="name_split_unconfirmed">
                  Only full_name stored (tentative split = REVIEW)
                </option>
                <option value="ai_unavailable">
                  Simulate AI_PROVIDER_UNAVAILABLE
                </option>
                <option value="expired_auth">
                  Simulate expired session (UNAUTHENTICATED)
                </option>
              </select>
            </label>
          ) : (
            <form className="form-stack" onSubmit={handleSaveSettings}>
              <label className="input-label">
                API Base URL (/api/v1 host)
                <input
                  className="text-input"
                  type="url"
                  value={apiInput}
                  onChange={(e) => setApiInput(e.target.value)}
                />
              </label>
              <label className="input-label">
                Web App URL (sign-in handoff)
                <input
                  className="text-input"
                  type="url"
                  value={webInput}
                  onChange={(e) => setWebInput(e.target.value)}
                />
              </label>
              <button type="submit" className="btn btn-sm btn-primary">
                Save URLs
              </button>
            </form>
          )}
          <div className="muted-tiny">
            SaralForm never asks for or stores Gemini API keys in the extension.
          </div>
        </section>
      )}

      {error && (
        <section className="notice notice-error" role="alert">
          <div>
            <strong>{error.code}:</strong> {error.message}
          </div>
          {error.requestId && (
            <div className="muted-tiny">Request ID: {error.requestId}</div>
          )}
          <div className="field-actions">
            {error.code === 'UNAUTHENTICATED' ? (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={handleStartAuth}
              >
                Sign in again
              </button>
            ) : (
              session && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void runScanAndMap(session)}
                >
                  Retry scan &amp; map
                </button>
              )
            )}
          </div>
        </section>
      )}

      {!session ? (
        <section className="card form-stack">
          <div>
            <strong>Sign in to inspect and fill this form</strong>
            <div className="muted-tiny" style={{ marginTop: 4 }}>
              Uses short-lived session handoff from the SaralForm web app
              {config.apiMode === 'mock' ? ' (Mock API Mode active)' : ''}.
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={handleStartAuth}
          >
            {config.apiMode === 'mock'
              ? 'Sign in with Mock Profile (Gate 3)'
              : 'Open Saral Form to generate pairing code'}
          </button>

          {config.apiMode === 'live' && (
            <form className="form-stack" onSubmit={handleExchangePairingCode}>
              <label className="input-label">
                Paste the one-time pairing code generated in the web app
                <input
                  className="text-input"
                  type="password"
                  placeholder="5-minute pairing code"
                  value={manualToken}
                  onChange={(e) => setManualToken(e.target.value)}
                />
              </label>
              <button type="submit" className="btn btn-sm">
                Exchange pairing code
              </button>
            </form>
          )}
        </section>
      ) : (
        <>
          {scanResult?.stale && (
            <section className="notice notice-warn">
              Form fields changed dynamically on this page. Click{' '}
              <strong>Refresh scan</strong> to re-detect and map safely.
            </section>
          )}

          {scanResult && scanResult.unsupportedContexts.length > 0 && (
            <section className="notice notice-warn">
              <strong>
                {scanResult.unsupportedContexts.length} embedded frame(s) skipped:
              </strong>{' '}
              {scanResult.unsupportedContexts[0]?.reason}
            </section>
          )}

          {lastBatchSummary && (
            <section
              className={`notice ${
                lastBatchSummary.failedCount > 0 ? 'notice-warn' : 'notice-success'
              }`}
              role="status"
            >
              <div>
                <strong>
                  Filled {lastBatchSummary.filledCount} of{' '}
                  {lastBatchSummary.attemptedCount} field(s)
                </strong>
                {lastBatchSummary.failedCount > 0
                  ? ` (${lastBatchSummary.failedCount} failed verification — check item details below).`
                  : '.'}
              </div>
              <div className="muted-tiny">
                Form was not submitted. Review values on the website before submitting.
              </div>
            </section>
          )}

          <section className="stats-grid" aria-label="Field counts">
            <div className="stat-box">
              <span className="stat-num">{detectedCount}</span>
              <span className="stat-label">Detected</span>
            </div>
            <div className="stat-box">
              <span className="stat-num">{readyMappings.length}</span>
              <span className="stat-label">Ready</span>
            </div>
            <div className="stat-box">
              <span className="stat-num">{reviewMappings.length}</span>
              <span className="stat-label">Review</span>
            </div>
            <div className="stat-box">
              <span className="stat-num">{totalSkippedCount}</span>
              <span className="stat-label">Skipped</span>
            </div>
          </section>

          <div className="toolbar">
            <button
              type="button"
              className="btn btn-primary"
              disabled={scanning || filling || readyMappings.length === 0}
              onClick={() => void executeFill(readyMappings, 'EXTENSION_FILL_SAFE')}
            >
              {filling ? 'Filling…' : `Fill all safe fields (${readyMappings.length})`}
            </button>
            <button
              type="button"
              className="btn"
              disabled={scanning || filling}
              onClick={() => void runScanAndMap(session)}
            >
              {scanning ? 'Scanning…' : 'Refresh scan'}
            </button>
          </div>

          {!scanning && scanResult && detectedCount === 0 && !error && (
            <section className="card">
              <strong>No eligible empty fields found on this page.</strong>
              <div className="muted-tiny" style={{ marginTop: 4 }}>
                Checkboxes, radio buttons, passwords, OTPs, feedback textareas,
                disabled inputs, and already-filled fields are excluded by policy
                ({scanResult.excludedControlCount} control(s) excluded).
              </div>
            </section>
          )}

          {readyMappings.length > 0 && (
            <section aria-label="Ready to fill fields">
              <h2 className="section-title">Ready to fill (safe)</h2>
              <div className="field-list">
                {readyMappings.map((item) => {
                  const field = fieldById.get(item.candidateId);
                  const outcome = fillOutcomes[item.candidateId];
                  return (
                    <div className="field-item" key={item.candidateId}>
                      <div className="field-top">
                        <span className="field-name">
                          {field?.label || field?.name || item.candidateId}
                        </span>
                        <span
                          className={`badge ${
                            outcome
                              ? outcome.ok
                                ? 'badge-ready'
                                : 'badge-error'
                              : 'badge-ready'
                          }`}
                        >
                          {outcome
                            ? outcome.ok
                              ? 'FILLED'
                              : 'FILL FAILED'
                            : 'READY'}
                        </span>
                      </div>
                      <div className="field-value">{item.value}</div>
                      <div className="field-meta">
                        {formatSourceProvenance(item.sourceFieldKey, item.canonicalKey)}
                      </div>
                      {outcome && !outcome.ok && (
                        <div className="field-meta" style={{ color: 'var(--error-text)' }}>
                          {outcome.reasonCode}: {outcome.reason}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {reviewMappings.length > 0 && (
            <section aria-label="Review required fields">
              <h2 className="section-title">Needs your review</h2>
              <div className="field-list">
                {reviewMappings.map((item) => {
                  const field = fieldById.get(item.candidateId);
                  const outcome = fillOutcomes[item.candidateId];
                  return (
                    <div className="field-item" key={item.candidateId}>
                      <div className="field-top">
                        <span className="field-name">
                          {field?.label || field?.name || item.candidateId}
                        </span>
                        <span
                          className={`badge ${
                            outcome
                              ? outcome.ok
                                ? 'badge-ready'
                                : 'badge-error'
                              : 'badge-review'
                          }`}
                        >
                          {outcome ? (outcome.ok ? 'FILLED' : 'FILL FAILED') : 'REVIEW'}
                        </span>
                      </div>
                      <div className="field-value">{item.value}</div>
                      <div className="field-meta">
                        {formatSourceProvenance(item.sourceFieldKey, item.canonicalKey)} —{' '}
                        {item.reason}
                      </div>
                      {outcome && !outcome.ok && (
                        <div className="field-meta" style={{ color: 'var(--error-text)' }}>
                          {outcome.reasonCode}: {outcome.reason}
                        </div>
                      )}
                      {!outcome?.ok && (
                        <div className="field-actions">
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            disabled={filling}
                            onClick={() =>
                              void executeFill([item], 'EXTENSION_FILL_REVIEW')
                            }
                          >
                            Approve &amp; fill
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={filling}
                            onClick={() =>
                              setUserSkippedIds((prev) => ({
                                ...prev,
                                [item.candidateId]: true,
                              }))
                            }
                          >
                            Skip
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {totalSkippedCount > 0 && (
            <section aria-label="Skipped fields">
              <h2 className="section-title">Skipped (untouched)</h2>
              <div className="field-list">
                {backendSkippedMappings.map((item) => {
                  const field = fieldById.get(item.candidateId);
                  return (
                    <div className="field-item" key={item.candidateId}>
                      <div className="field-top">
                        <span className="field-name">
                          {field?.label || field?.name || item.candidateId}
                        </span>
                        <span className="badge badge-skipped">
                          {item.reasonCode || 'SKIPPED'}
                        </span>
                      </div>
                      <div className="field-meta">
                        {explainReasonCode(item.reasonCode, item.reason)}
                      </div>
                    </div>
                  );
                })}
                {(scanResult?.localSkipped ?? []).map((item) => (
                  <div className="field-item" key={item.candidateId}>
                    <div className="field-top">
                      <span className="field-name">{item.label}</span>
                      <span className="badge badge-skipped">{item.reasonCode}</span>
                    </div>
                    <div className="field-meta">{item.reason}</div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {mappingResult && (
            <div className="muted-tiny">
              Batch ID: {mappingResult.requestId}
              {mappingResult.fromMock ? ' • Mock API (Gate 3)' : ''}
            </div>
          )}
        </>
      )}
    </main>
  );
};
