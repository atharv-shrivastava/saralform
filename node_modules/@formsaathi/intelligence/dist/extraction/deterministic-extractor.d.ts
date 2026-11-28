import { type DocumentFieldRecord } from "@formsaathi/contracts";
import type { ParsedDocumentContent } from "../parsers/txt-parser.js";
/**
 * Deterministic extractor for structured text lines, DOCX tables, and XLSX cells.
 * Acts as primary parser for clean key-value text and resilient fallback if AI provider fails.
 */
export declare function extractDeterministicFields(parsed: ParsedDocumentContent): DocumentFieldRecord[];
//# sourceMappingURL=deterministic-extractor.d.ts.map