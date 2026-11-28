export interface IntelligenceConfig {
  geminiApiKey?: string;
  geminiModel: string;
  geminiTimeoutMs: number;
  geminiMaxRetries: number;
  readyConfidenceThreshold: number;
  reviewConfidenceThreshold: number;
  maxFileSizeBytes: number;
  maxPdfPages: number;
  maxXlsxSheets: number;
  maxXlsxCellsPerSheet: number;
  processingTimeoutMs: number;
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseThreshold(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1 ? parsed : fallback;
}

export function loadIntelligenceConfig(
  overrides: Partial<IntelligenceConfig> = {},
  env: Record<string, string | undefined> = process.env
): IntelligenceConfig {
  const reviewThreshold =
    overrides.reviewConfidenceThreshold ??
    parseThreshold(env.INTELLIGENCE_REVIEW_CONFIDENCE_THRESHOLD, 0.7);
  const readyThreshold =
    overrides.readyConfidenceThreshold ??
    parseThreshold(env.INTELLIGENCE_READY_CONFIDENCE_THRESHOLD, 0.9);

  return {
    geminiApiKey: overrides.geminiApiKey ?? env.GEMINI_API_KEY,
    geminiModel: overrides.geminiModel ?? (env.GEMINI_MODEL || "gemini-4-hydrogen"),
    geminiTimeoutMs:
      overrides.geminiTimeoutMs ?? parsePositiveInt(env.GEMINI_TIMEOUT_MS, 20_000),
    geminiMaxRetries:
      overrides.geminiMaxRetries ??
      Math.max(0, Number.parseInt(env.GEMINI_MAX_RETRIES ?? "2", 10) || 2),
    readyConfidenceThreshold: Math.max(readyThreshold, reviewThreshold),
    reviewConfidenceThreshold: reviewThreshold,
    maxFileSizeBytes:
      overrides.maxFileSizeBytes ??
      parsePositiveInt(env.INTELLIGENCE_MAX_FILE_SIZE_BYTES, 10 * 1024 * 1024),
    maxPdfPages:
      overrides.maxPdfPages ?? parsePositiveInt(env.INTELLIGENCE_MAX_PDF_PAGES, 25),
    maxXlsxSheets:
      overrides.maxXlsxSheets ?? parsePositiveInt(env.INTELLIGENCE_MAX_XLSX_SHEETS, 10),
    maxXlsxCellsPerSheet:
      overrides.maxXlsxCellsPerSheet ??
      parsePositiveInt(env.INTELLIGENCE_MAX_XLSX_CELLS_PER_SHEET, 5000),
    processingTimeoutMs:
      overrides.processingTimeoutMs ??
      parsePositiveInt(env.INTELLIGENCE_PROCESSING_TIMEOUT_MS, 30_000),
    rateLimitWindowMs:
      overrides.rateLimitWindowMs ??
      parsePositiveInt(env.INTELLIGENCE_RATE_LIMIT_WINDOW_MS, 60_000),
    rateLimitMaxRequests:
      overrides.rateLimitMaxRequests ??
      parsePositiveInt(env.INTELLIGENCE_RATE_LIMIT_MAX_REQUESTS, 30)
  };
}
