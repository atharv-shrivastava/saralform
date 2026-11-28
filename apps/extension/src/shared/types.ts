import type {
  AllowedInputType,
  FormFieldCandidate,
  FormFieldMapping,
  MeResponseData,
} from '@formsaathi/contracts';

export type ApiMode = 'live' | 'mock';

export interface ExtensionConfig {
  apiBaseUrl: string;
  webAppUrl: string;
  apiMode: ApiMode;
  onboardingAcknowledged: boolean;
}

export interface ExtensionSession {
  accessToken: string;
  expiresAt: string; // ISO 8601 UTC
  user: MeResponseData['user'];
  profileSummary?: MeResponseData['profileSummary'];
}

export interface PendingAuthState {
  state: string;
  createdAt: number;
}

export interface LocalSkippedField {
  candidateId: string;
  label: string;
  inputType: AllowedInputType;
  status: 'SKIPPED';
  reasonCode: 'FIELD_NOT_EMPTY';
  reason: string;
}

export interface UnsupportedContextNotice {
  contextId: string;
  label: string;
  reasonCode: 'UNSUPPORTED_PAGE_CONTEXT';
  reason: string;
}

export interface ScanResult {
  scanId: string;
  scannedAt: string;
  page: {
    origin: string;
    title: string;
    urlChanged?: boolean;
  };
  fields: FormFieldCandidate[];
  localSkipped: LocalSkippedField[];
  unsupportedContexts: UnsupportedContextNotice[];
  excludedControlCount: number;
  stale: boolean;
}

export interface FillInstruction {
  candidateId: string;
  value: string;
  expectedInputType: AllowedInputType;
  allowOverwrite?: boolean;
}

export interface FieldFillOutcome {
  candidateId: string;
  ok: boolean;
  verifiedValue?: string;
  reasonCode: string | null;
  reason: string;
}

export interface FillBatchSummary {
  attemptedCount: number;
  filledCount: number;
  failedCount: number;
  outcomes: FieldFillOutcome[];
  /** Always false by PRD design: FormSaathi never submits host forms. */
  formSubmitted: false;
}

export type MappingListResult = {
  requestId: string;
  mappings: FormFieldMapping[];
  fromMock: boolean;
};

export type ContentScriptRequest =
  | { type: 'FORMSAATHI_SCAN_PAGE' }
  | { type: 'FORMSAATHI_FILL_FIELDS'; instructions: FillInstruction[] }
  | { type: 'FORMSAATHI_GET_SCAN_STATE' };

export type BackgroundRequest =
  | { type: 'BG_GET_STATE' }
  | { type: 'BG_SET_CONFIG'; patch: Partial<ExtensionConfig> }
  | { type: 'BG_START_AUTH_HANDOFF' }
  | { type: 'BG_COMPLETE_AUTH_TOKEN'; accessToken: string; expiresAt?: string }
  | { type: 'BG_SIGN_OUT' }
  | { type: 'BG_MAP_FIELDS'; page: ScanResult['page']; fields: FormFieldCandidate[] }
  | {
      type: 'BG_RECORD_AUDIT';
      eventType: 'EXTENSION_SCAN' | 'EXTENSION_FILL_SAFE' | 'EXTENSION_FILL_REVIEW';
      pageOrigin: string;
      detectedCount: number;
      readyCount: number;
      reviewCount: number;
      skippedCount: number;
      filledCount: number;
      failedCount: number;
      mappingRequestId: string | null;
    }
  | { type: 'BG_SET_MOCK_SCENARIO'; scenario: MockScenarioId };

export type MockScenarioId =
  | 'standard_verified'
  | 'name_split_unconfirmed'
  | 'expired_auth'
  | 'ai_unavailable';
