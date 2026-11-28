export type DocumentByteFetcher = (privateReadUrl: string, maxBytes: number, timeoutMs: number) => Promise<Buffer>;
/**
 * Default reader for private signed HTTPS URLs (production) or file:// URLs (local/test).
 * Never logs or exposes privateReadUrl.
 */
export declare const defaultDocumentByteFetcher: DocumentByteFetcher;
//# sourceMappingURL=document-fetcher.d.ts.map