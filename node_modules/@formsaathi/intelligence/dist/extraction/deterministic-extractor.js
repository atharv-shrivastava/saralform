import { CANONICAL_FIELD_DEFINITIONS } from "@formsaathi/contracts";
import { matchLabelByAlias } from "../aliases/canonical-dictionary.js";
import { containsPromptInjectionAttempt, sanitizeUntrustedText } from "../security/sanitization.js";
import { normalizeForCanonicalKey } from "../validators/format-normalizer.js";
function toCustomFieldKey(rawLabel) {
    return rawLabel
        .toLowerCase()
        .replace(/[^a-z0-9\u0900-\u097f]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 64);
}
function buildFieldRecord(params) {
    const cleanLabel = sanitizeUntrustedText(params.rawLabel, 200);
    if (!cleanLabel)
        return null;
    // Reject lines that are pure prompt injections posing as labels
    if (containsPromptInjectionAttempt(cleanLabel) || (params.rawValue && containsPromptInjectionAttempt(params.rawValue))) {
        return null;
    }
    const aliasMatch = matchLabelByAlias(cleanLabel);
    const canonicalKey = aliasMatch?.canonicalKey ?? null;
    const cleanRawVal = params.rawValue !== null ? sanitizeUntrustedText(params.rawValue, 1000) : null;
    const isMissingValue = cleanRawVal === null ||
        cleanRawVal === "" ||
        /^(n\/a|na|null|nil|none|-+|not\s+available|unreadable)$/i.test(cleanRawVal);
    const normalized = normalizeForCanonicalKey(canonicalKey, isMissingValue ? null : cleanRawVal);
    let confidence = aliasMatch ? Math.min(params.baseConfidence, aliasMatch.confidence) : 0.72;
    if (isMissingValue) {
        confidence = Math.min(confidence, 0.4);
    }
    else if (normalized.ambiguous) {
        confidence = Math.min(confidence, 0.78);
    }
    else if (canonicalKey && normalized.normalizedValue === null) {
        confidence = Math.min(confidence, 0.55);
    }
    // Rule 4.5: All extracted values remain pending review and document-scoped until user approval/promotion.
    const suggestedScope = canonicalKey
        ? CANONICAL_FIELD_DEFINITIONS[canonicalKey].defaultScope
        : "DOCUMENT_SPECIFIC";
    return {
        canonicalKey,
        customFieldKey: canonicalKey ? null : toCustomFieldKey(cleanLabel),
        rawLabel: cleanLabel,
        rawValue: isMissingValue ? null : cleanRawVal,
        normalizedValue: normalized.normalizedValue,
        confidence: Number(confidence.toFixed(2)),
        evidence: {
            page: params.page ?? null,
            sheet: params.sheet ?? null,
            cell: params.cell ?? null,
            location: params.location,
            snippet: sanitizeUntrustedText(params.snippet, 300)
        },
        reviewStatus: "PENDING_REVIEW",
        scope: suggestedScope,
        explanation: normalized.explanation ?? null
    };
}
/**
 * Deterministic extractor for structured text lines, DOCX tables, and XLSX cells.
 * Acts as primary parser for clean key-value text and resilient fallback if AI provider fails.
 */
export function extractDeterministicFields(parsed) {
    const results = [];
    const seenKeyEvidence = new Set();
    const pushUnique = (record) => {
        if (!record)
            return;
        const sig = `${record.canonicalKey ?? record.customFieldKey ?? record.rawLabel}::${record.evidence.location ?? ""}::${record.rawValue ?? ""}`;
        if (seenKeyEvidence.has(sig))
            return;
        seenKeyEvidence.add(sig);
        results.push(record);
    };
    for (const segment of parsed.segments) {
        // 1. Explicit table / sheet cell pairs extracted by DOCX/XLSX parsers
        if (segment.pairs && segment.pairs.length > 0) {
            for (const pair of segment.pairs) {
                const snippet = `${pair.rawLabel}: ${pair.rawValue}`;
                pushUnique(buildFieldRecord({
                    rawLabel: pair.rawLabel,
                    rawValue: pair.rawValue,
                    page: pair.page ?? segment.page,
                    sheet: pair.sheet ?? segment.sheet,
                    cell: pair.cell ?? segment.cell,
                    location: pair.location,
                    snippet,
                    baseConfidence: 0.92
                }));
            }
            continue;
        }
        // 2. Line-by-line key: value or key - value parsing (supports multi-pair pipe lines too)
        const parts = segment.text.includes("|") ? segment.text.split("|") : [segment.text];
        for (const part of parts) {
            const trimmed = part.trim();
            if (!trimmed || containsPromptInjectionAttempt(trimmed))
                continue;
            const kvMatch = /^([^:\n]{2,80}?)\s*[:：]\s*(.*)$/.exec(trimmed);
            if (kvMatch) {
                const rawLabel = kvMatch[1]?.trim() ?? "";
                const rawValue = kvMatch[2]?.trim() ?? "";
                // Skip URLs mistakenly split at http:/https:
                if (/^https?$/i.test(rawLabel))
                    continue;
                // Skip overly generic prose sentences
                if (rawLabel.split(/\s+/).length > 8)
                    continue;
                pushUnique(buildFieldRecord({
                    rawLabel,
                    rawValue: rawValue || null,
                    page: segment.page,
                    sheet: segment.sheet,
                    cell: segment.cell,
                    location: segment.location,
                    snippet: trimmed,
                    baseConfidence: 0.91
                }));
            }
        }
    }
    return results;
}
