import { type ExtractionResult, type ProfileReader } from "@formsaathi/contracts";
import type { IntelligenceConfig } from "../config.js";
import { type IntelligenceLogger } from "../logging/pii-safe-logger.js";
import { type DocumentByteFetcher } from "../parsers/document-fetcher.js";
import { type IntelligenceAiProvider } from "../providers/ai-provider.js";
export declare function runDocumentExtractionPipeline(params: {
    requestId: string;
    userId: string;
    documentId: string;
    mimeType: string;
    privateReadUrl: string;
    aiProvider: IntelligenceAiProvider;
    profileReader?: ProfileReader;
    byteFetcher?: DocumentByteFetcher;
    config: IntelligenceConfig;
    logger?: IntelligenceLogger;
}): Promise<ExtractionResult>;
//# sourceMappingURL=document-extraction-pipeline.d.ts.map