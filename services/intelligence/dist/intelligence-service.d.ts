import type { DocumentStorageReader, ExtractDocumentInput, ExtractionResult, FormMappingResult, IntelligenceService, MapFormFieldsInput, ProfileReader } from "@formsaathi/contracts";
import { type IntelligenceConfig } from "./config.js";
import { type IntelligenceLogger } from "./logging/pii-safe-logger.js";
import type { DocumentByteFetcher } from "./parsers/document-fetcher.js";
import type { IntelligenceAiProvider, ProviderHealthStatus } from "./providers/ai-provider.js";
export interface CreateIntelligenceServiceDeps {
    profileReader: ProfileReader;
    documentStorageReader?: DocumentStorageReader;
    aiProvider?: IntelligenceAiProvider;
    byteFetcher?: DocumentByteFetcher;
    logger?: IntelligenceLogger;
    config?: Partial<IntelligenceConfig>;
}
export declare class FormSaathiIntelligenceService implements IntelligenceService {
    private readonly profileReader;
    private readonly aiProvider;
    private readonly byteFetcher?;
    private readonly logger;
    private readonly config;
    constructor(deps: CreateIntelligenceServiceDeps);
    extractDocument(input: ExtractDocumentInput, requestId?: string): Promise<ExtractionResult>;
    mapFormFields(input: MapFormFieldsInput, requestId?: string): Promise<FormMappingResult>;
    healthCheck(): Promise<ProviderHealthStatus>;
    getConfig(): Readonly<IntelligenceConfig>;
}
export declare function createIntelligenceService(deps: CreateIntelligenceServiceDeps): FormSaathiIntelligenceService;
//# sourceMappingURL=intelligence-service.d.ts.map