import { type AuditEventRecorder, type ExtractionReviewRepository } from "@formsaathi/contracts";
import { Router } from "express";
import { type AuthenticatedUserResolver } from "./request-context.js";
export interface DocumentExtractionRouterDeps {
    extractionRepository: ExtractionReviewRepository;
    resolveAuthenticatedUser?: AuthenticatedUserResolver;
    auditRecorder?: AuditEventRecorder;
}
/**
 * Creates the shared Owner 1 + 2 document extraction endpoints mounted under /api/v1/documents:
 * - GET /:id/extraction
 * - PATCH /:id/extraction/review
 */
export declare function createDocumentExtractionRouter(deps: DocumentExtractionRouterDeps): Router;
//# sourceMappingURL=extraction.routes.d.ts.map