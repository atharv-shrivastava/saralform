import type { IntelligenceConfig } from "../config.js";
import { type IntelligenceLogger } from "../logging/pii-safe-logger.js";
import { type ExtractWithAiInput, type ExtractWithAiResponse, type IntelligenceAiProvider, type MapWithAiInput, type MapWithAiResponse, type ProviderHealthStatus } from "./ai-provider.js";
export declare class GeminiProviderAdapter implements IntelligenceAiProvider {
    readonly providerName = "gemini";
    private readonly config;
    private readonly logger;
    private client;
    constructor(config: IntelligenceConfig, logger?: IntelligenceLogger);
    isConfigured(): boolean;
    private getClient;
    private runWithRetries;
    extractDocumentFields(input: ExtractWithAiInput): Promise<ExtractWithAiResponse>;
    mapFormFields(input: MapWithAiInput): Promise<MapWithAiResponse>;
    healthCheck(): Promise<ProviderHealthStatus>;
}
//# sourceMappingURL=gemini-provider.d.ts.map