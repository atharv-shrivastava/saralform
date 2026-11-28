export interface ParsedTextSegment {
    text: string;
    page?: number;
    sheet?: string;
    cell?: string;
    location: string;
    pairs?: Array<{
        rawLabel: string;
        rawValue: string;
        location: string;
        page?: number;
        sheet?: string;
        cell?: string;
    }>;
}
export interface ParsedDocumentContent {
    fullText: string;
    segments: ParsedTextSegment[];
    hasSelectableText: boolean;
    pageCount?: number;
    sheetCount?: number;
    warnings: string[];
}
export declare function parseTxtBuffer(bytes: Buffer): ParsedDocumentContent;
//# sourceMappingURL=txt-parser.d.ts.map