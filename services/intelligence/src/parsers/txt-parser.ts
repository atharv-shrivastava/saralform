import { sanitizeDocumentTextPreservingLines } from "../security/sanitization.js";

export interface ParsedTextSegment {
  text: string;
  page?: number;
  sheet?: string;
  cell?: string;
  location: string;
  pairs?: Array<{ rawLabel: string; rawValue: string; location: string; page?: number; sheet?: string; cell?: string }>;
}

export interface ParsedDocumentContent {
  fullText: string;
  segments: ParsedTextSegment[];
  hasSelectableText: boolean;
  pageCount?: number;
  sheetCount?: number;
  warnings: string[];
}

export function parseTxtBuffer(bytes: Buffer): ParsedDocumentContent {
  const decoded = new TextDecoder("utf-8").decode(bytes).replace(/^\uFEFF/, "");
  const sanitized = sanitizeDocumentTextPreservingLines(decoded);
  const lines = sanitized
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const segments: ParsedTextSegment[] = lines.map((line, index) => ({
    text: line,
    location: `line:${index + 1}`
  }));

  return {
    fullText: lines.join("\n"),
    segments,
    hasSelectableText: lines.length > 0,
    warnings: []
  };
}
