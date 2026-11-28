import crypto from "node:crypto";
import { loadIntelligenceConfig } from "./config.js";
import { runDocumentExtractionPipeline } from "./extraction/document-extraction-pipeline.js";
import { defaultPiiSafeLogger } from "./logging/pii-safe-logger.js";
import { runFormMappingPipeline } from "./mapping/form-mapping-pipeline.js";
import { GeminiProviderAdapter } from "./providers/gemini-provider.js";
export class FormSaathiIntelligenceService {
    profileReader;
    aiProvider;
    byteFetcher;
    logger;
    config;
    constructor(deps) {
        this.config = loadIntelligenceConfig(deps.config);
        this.logger = deps.logger ?? defaultPiiSafeLogger;
        this.profileReader = deps.profileReader;
        this.aiProvider = deps.aiProvider ?? new GeminiProviderAdapter(this.config, this.logger);
        this.byteFetcher = deps.byteFetcher;
    }
    async extractDocument(input, requestId = `req_${crypto.randomUUID()}`) {
        return runDocumentExtractionPipeline({
            requestId,
            userId: input.userId,
            documentId: input.documentId,
            mimeType: input.mimeType,
            privateReadUrl: input.privateReadUrl,
            aiProvider: this.aiProvider,
            profileReader: this.profileReader,
            byteFetcher: this.byteFetcher,
            config: this.config,
            logger: this.logger
        });
    }
    async mapFormFields(input, requestId = `req_${crypto.randomUUID()}`) {
        const approvedValues = await this.profileReader.getApprovedValues(input.userId);
        return runFormMappingPipeline({
            requestId,
            userId: input.userId,
            page: input.page,
            fields: input.fields,
            approvedValues,
            aiProvider: this.aiProvider,
            config: this.config,
            logger: this.logger
        });
    }
    async healthCheck() {
        return this.aiProvider.healthCheck();
    }
    getConfig() {
        return this.config;
    }
}
export function createIntelligenceService(deps) {
    return new FormSaathiIntelligenceService(deps);
}
