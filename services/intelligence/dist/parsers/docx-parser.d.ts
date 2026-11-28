import type { ParsedDocumentContent } from "./txt-parser.js";
/**
 * Extracts paragraphs and tables from a DOCX archive with location references (Section 15.1).
 */
export declare function parseDocxBuffer(bytes: Buffer): Promise<ParsedDocumentContent>;
//# sourceMappingURL=docx-parser.d.ts.map