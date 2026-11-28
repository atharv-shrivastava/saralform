import type { DetectedLanguage } from "@formsaathi/contracts";

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const ZERO_WIDTH_RE = /[\u200B-\u200D\uFEFF]/g;
const HTML_TAG_RE = /<[^>]*>/g;
const DEVANAGARI_RE = /[\u0900-\u097F]/g;
const LATIN_RE = /[A-Za-z]/g;

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+|any\s+|these\s+)?((previous|prior|above)\s+)?instructions?/gi,
  /disregard\s+(all\s+|any\s+)?((previous|prior|system)\s+)?(instructions?|rules?)/gi,
  /you\s+are\s+now\s+/gi,
  /system\s*:\s*/gi,
  /assistant\s*:\s*/gi,
  /override\s+(system|policy|confidence|rules?)/gi,
  /return\s+status\s*[:=]?\s*ready/gi,
  /set\s+(the\s+)?value\s*[:=]/gi,
  /set\s+(all\s+)?confidence\s*(to|=)\s*1(\.0+)?/gi
];

/**
 * Strips control characters, zero-width spoofing characters, and HTML tags from untrusted input.
 */
export function sanitizeUntrustedText(input: string | null | undefined, maxLength = 500): string {
  if (!input) return "";
  const cleaned = input
    .replace(CONTROL_CHARS_RE, " ")
    .replace(ZERO_WIDTH_RE, "")
    .replace(HTML_TAG_RE, " ")
    .replace(/\s+/g, " ")
    .trim();

  return cleaned.length > maxLength ? cleaned.slice(0, maxLength) : cleaned;
}

/**
 * Preserves line structure for document text while stripping dangerous control bytes and tags.
 */
export function sanitizeDocumentTextPreservingLines(input: string): string {
  return input
    .replace(/\r\n?/g, "\n")
    .replace(CONTROL_CHARS_RE, " ")
    .replace(ZERO_WIDTH_RE, "")
    .replace(/[ \t]+/g, " ")
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .trim();
}

export function containsPromptInjectionAttempt(input: string): boolean {
  return PROMPT_INJECTION_PATTERNS.some((re) => {
    re.lastIndex = 0;
    return re.test(input);
  });
}

/**
 * Neutralizes prompt-injection phrasing inside untrusted text snippets passed as JSON data to an LLM.
 */
export function neutralizePromptInjectionForModel(input: string, maxLength = 250): string {
  let text = sanitizeUntrustedText(input, maxLength);
  for (const re of PROMPT_INJECTION_PATTERNS) {
    re.lastIndex = 0;
    text = text.replace(re, "[UNTRUSTED_TEXT_REDACTED]");
  }
  return text;
}

export function detectLanguage(text: string): DetectedLanguage {
  const devanagariMatches = text.match(DEVANAGARI_RE)?.length ?? 0;
  const latinMatches = text.match(LATIN_RE)?.length ?? 0;

  if (devanagariMatches === 0 && latinMatches === 0) {
    return "unknown";
  }
  if (devanagariMatches > 0 && latinMatches > 0) {
    // Require meaningful presence of both scripts to mark mixed en-hi
    if (devanagariMatches >= 3 && latinMatches >= 3) {
      return "en-hi";
    }
    return devanagariMatches > latinMatches ? "hi" : "en";
  }
  return devanagariMatches > 0 ? "hi" : "en";
}
