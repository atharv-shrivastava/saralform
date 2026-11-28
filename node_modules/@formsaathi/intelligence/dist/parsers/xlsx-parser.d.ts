import type { ParsedDocumentContent } from "./txt-parser.js";
export interface XlsxParseLimits {
    maxSheets: number;
    maxCellsPerSheet: number;
}
/**
 * Parses multi-sheet XLSX workbooks using zip/XML directly.
 * Preserves sheet/cell references and rejects uncached formulas as verified values (Section 15.1).
 */
export declare function parseXlsxBuffer(bytes: Buffer, limits: XlsxParseLimits): Promise<ParsedDocumentContent>;
//# sourceMappingURL=xlsx-parser.d.ts.map