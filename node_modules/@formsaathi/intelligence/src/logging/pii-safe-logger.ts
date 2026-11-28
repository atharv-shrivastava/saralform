export type SafeLogPrimitive = string | number | boolean | null | undefined;

export interface SafeLogMetadata {
  requestId?: string;
  event: string;
  provider?: string;
  model?: string | null;
  status?: string;
  errorCode?: string | null;
  latencyMs?: number;
  tokenCount?: number;
  count?: number;
  [key: string]: SafeLogPrimitive;
}

const FORBIDDEN_LOG_KEYS = new Set([
  "rawvalue",
  "normalizedvalue",
  "rawtext",
  "prompt",
  "value",
  "values",
  "snippet",
  "password",
  "token",
  "apikey",
  "gemini_api_key",
  "secret",
  "authorization",
  "privatereadurl",
  "fields",
  "profile",
  "email",
  "phone",
  "full_name",
  "date_of_birth"
]);

export interface IntelligenceLogger {
  info(entry: SafeLogMetadata): void;
  warn(entry: SafeLogMetadata): void;
  error(entry: SafeLogMetadata): void;
}

export function sanitizeLogEntry(entry: SafeLogMetadata): Record<string, SafeLogPrimitive> {
  const safe: Record<string, SafeLogPrimitive> = {};
  for (const [key, val] of Object.entries(entry)) {
    if (FORBIDDEN_LOG_KEYS.has(key.toLowerCase())) {
      safe[key] = "[REDACTED]";
      continue;
    }
    if (typeof val === "string" && (val.includes("AIza") || val.startsWith("Bearer "))) {
      safe[key] = "[REDACTED]";
      continue;
    }
    safe[key] = val;
  }
  return safe;
}

export const defaultPiiSafeLogger: IntelligenceLogger = {
  info(entry) {
    console.info(JSON.stringify({ level: "info", ...sanitizeLogEntry(entry) }));
  },
  warn(entry) {
    console.warn(JSON.stringify({ level: "warn", ...sanitizeLogEntry(entry) }));
  },
  error(entry) {
    console.error(JSON.stringify({ level: "error", ...sanitizeLogEntry(entry) }));
  }
};
