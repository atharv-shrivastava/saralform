import type { AuditEventRecorder, DocumentStorageReader, ExtractionReviewRepository, ProfileReader } from "@formsaathi/contracts";
import { type CreateIntelligenceServiceDeps, type FormSaathiIntelligenceService } from "@formsaathi/intelligence";
import type { Router } from "express";
import type { AuthenticatedUserResolver } from "./request-context.js";
export interface CreateIntelligenceModuleOptions {
    profileReader: ProfileReader;
    documentStorageReader?: DocumentStorageReader;
    extractionRepository?: ExtractionReviewRepository;
    resolveAuthenticatedUser?: AuthenticatedUserResolver;
    auditRecorder?: AuditEventRecorder;
    serviceOverrides?: Omit<CreateIntelligenceServiceDeps, "profileReader" | "documentStorageReader">;
}
export interface IntelligenceModule {
    intelligenceService: FormSaathiIntelligenceService;
    /** Mount at /api/v1/intelligence */
    intelligenceRouter: Router;
    /** Mount at /api/v1/documents (when extractionRepository is supplied) */
    documentExtractionRouter?: Router;
}
/**
 * Workstream 2 module entrypoint for mounting onto Workstream 1's core Express API.
 */
export declare function createIntelligenceModule(options: CreateIntelligenceModuleOptions): IntelligenceModule;
export * from "./intelligence.routes.js";
export * from "./extraction.routes.js";
export * from "./rate-limiter.js";
export * from "./request-context.js";
//# sourceMappingURL=index.d.ts.map