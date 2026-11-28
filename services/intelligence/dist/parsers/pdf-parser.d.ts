import type { ParsedDocumentContent } from "./txt-parser.js";
export interface PdfParseLimits {
    maxPages: number;
    minSelectableTextChars?: number;
}
/**
 * Extracts selectable native text page-by-page from a digital PDF without invoking OCR.
 * Signals `hasSelectableText: false` for scanned/image-only PDFs so OCR can run safely.
 */
export declare function parsePdfBuffer(bytes: Buffer, limits: PdfParseLimits): Promise<ParsedDocumentContent>;
//# sourceMappingURL=pdf-parser.d.ts.map