/**
 * Sanitizes untrusted DOM text/attributes and enforces strict length bounds
 * before sending metadata to /api/v1/intelligence/form-map (PRD Section 7.5 & 10.1).
 */
export function sanitizeBoundedText(
  raw: string | null | undefined,
  maxLength = 200
): string | null {
  if (!raw) return null;
  // Strip ASCII control characters (except spaces) and collapse whitespace
  // eslint-disable-next-line no-control-regex -- control characters must be removed from untrusted page metadata.
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return null;
  return cleaned.length > maxLength ? cleaned.slice(0, maxLength).trim() : cleaned;
}

export function cssEscapeSafe(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return value.replace(/[^a-zA-Z0-9_-]/g, '\\$&');
}
