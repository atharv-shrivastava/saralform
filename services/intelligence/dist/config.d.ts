export interface IntelligenceConfig {
    geminiApiKey?: string;
    geminiModel: string;
    geminiTimeoutMs: number;
    geminiMaxRetries: number;
    readyConfidenceThreshold: number;
    reviewConfidenceThreshold: number;
    maxFileSizeBytes: number;
    maxPdfPages: number;
    maxXlsxSheets: number;
    maxXlsxCellsPerSheet: number;
    processingTimeoutMs: number;
    rateLimitWindowMs: number;
    rateLimitMaxRequests: number;
}
export declare function loadIntelligenceConfig(overrides?: Partial<IntelligenceConfig>, env?: Record<string, string | undefined>): IntelligenceConfig;
//# sourceMappingURL=config.d.ts.map