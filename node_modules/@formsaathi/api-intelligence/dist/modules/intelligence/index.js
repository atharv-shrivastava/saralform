import { createIntelligenceService } from "@formsaathi/intelligence";
import { createDocumentExtractionRouter } from "./extraction.routes.js";
import { createIntelligenceRouter } from "./intelligence.routes.js";
/**
 * Workstream 2 module entrypoint for mounting onto Workstream 1's core Express API.
 */
export function createIntelligenceModule(options) {
    const intelligenceService = createIntelligenceService({
        profileReader: options.profileReader,
        documentStorageReader: options.documentStorageReader,
        ...options.serviceOverrides
    });
    const intelligenceRouter = createIntelligenceRouter({
        intelligenceService,
        resolveAuthenticatedUser: options.resolveAuthenticatedUser,
        auditRecorder: options.auditRecorder
    });
    const documentExtractionRouter = options.extractionRepository
        ? createDocumentExtractionRouter({
            extractionRepository: options.extractionRepository,
            resolveAuthenticatedUser: options.resolveAuthenticatedUser,
            auditRecorder: options.auditRecorder
        })
        : undefined;
    return {
        intelligenceService,
        intelligenceRouter,
        documentExtractionRouter
    };
}
export * from "./intelligence.routes.js";
export * from "./extraction.routes.js";
export * from "./rate-limiter.js";
export * from "./request-context.js";
