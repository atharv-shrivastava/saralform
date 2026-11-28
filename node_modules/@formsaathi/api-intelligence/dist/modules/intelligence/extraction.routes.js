import { createErrorEnvelope, createSuccessEnvelope, DocumentExtractionResponseSchema, ExtractionReviewPatchSchema, ExtractionReviewResultSchema } from "@formsaathi/contracts";
import { Router } from "express";
import { handleIntelligenceRouteError } from "./intelligence.routes.js";
import { attachRequestIdMiddleware, defaultAuthenticatedUserResolver, requireAuthenticatedUserMiddleware } from "./request-context.js";
function readDocumentIdParam(raw) {
    return typeof raw === "string" ? raw.trim() : "";
}
/**
 * Creates the shared Owner 1 + 2 document extraction endpoints mounted under /api/v1/documents:
 * - GET /:id/extraction
 * - PATCH /:id/extraction/review
 */
export function createDocumentExtractionRouter(deps) {
    const router = Router();
    const resolveUser = deps.resolveAuthenticatedUser ?? defaultAuthenticatedUserResolver;
    router.use(attachRequestIdMiddleware);
    router.use(requireAuthenticatedUserMiddleware(resolveUser));
    router.get("/:id/extraction", async (req, res, next) => {
        try {
            const requestId = res.locals.requestId;
            const userId = res.locals.userId;
            const documentId = readDocumentIdParam(req.params.id);
            if (!documentId) {
                res.status(400).json(createErrorEnvelope({ code: "VALIDATION_ERROR", message: "Document id is required." }, requestId));
                return;
            }
            const extraction = await deps.extractionRepository.getDocumentExtraction(userId, documentId);
            if (!extraction) {
                res.status(404).json(createErrorEnvelope({
                    code: "NOT_FOUND",
                    message: "Document extraction not found."
                }, requestId));
                return;
            }
            const validated = DocumentExtractionResponseSchema.parse(extraction);
            res.status(200).json(createSuccessEnvelope(validated, requestId));
        }
        catch (err) {
            next(err);
        }
    });
    router.patch("/:id/extraction/review", async (req, res, next) => {
        try {
            const requestId = res.locals.requestId;
            const userId = res.locals.userId;
            const documentId = readDocumentIdParam(req.params.id);
            if (!documentId) {
                res.status(400).json(createErrorEnvelope({ code: "VALIDATION_ERROR", message: "Document id is required." }, requestId));
                return;
            }
            const parsed = ExtractionReviewPatchSchema.safeParse(req.body);
            if (!parsed.success) {
                res.status(400).json(createErrorEnvelope({
                    code: "VALIDATION_ERROR",
                    message: "Invalid extraction review payload.",
                    details: parsed.error.issues
                }, requestId));
                return;
            }
            const reviewResult = await deps.extractionRepository.applyExtractionReview(userId, documentId, parsed.data);
            const validated = ExtractionReviewResultSchema.parse(reviewResult);
            if (deps.auditRecorder) {
                await deps.auditRecorder.recordSafeEvent({
                    userId,
                    eventType: "INTELLIGENCE_EXTRACTION_REVIEW",
                    resourceType: "DOCUMENT_EXTRACTION",
                    resourceId: documentId,
                    requestId,
                    metadataSafe: {
                        updatedCount: validated.updatedFields.length,
                        promotedCount: validated.promotedKeys.length,
                        conflictCount: validated.conflictsDetected.length
                    }
                });
            }
            res.status(200).json(createSuccessEnvelope(validated, requestId));
        }
        catch (err) {
            next(err);
        }
    });
    router.use(handleIntelligenceRouteError);
    return router;
}
