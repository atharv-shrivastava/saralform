import { sanitizeDocumentTextPreservingLines } from "../security/sanitization.js";
export function parseTxtBuffer(bytes) {
    const decoded = new TextDecoder("utf-8").decode(bytes).replace(/^\uFEFF/, "");
    const sanitized = sanitizeDocumentTextPreservingLines(decoded);
    const lines = sanitized
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
    const segments = lines.map((line, index) => ({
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
