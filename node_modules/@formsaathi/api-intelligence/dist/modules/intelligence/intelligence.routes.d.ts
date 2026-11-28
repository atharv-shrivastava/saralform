import { type AuditEventRecorder } from "@formsaathi/contracts";
import { type FormSaathiIntelligenceService } from "@formsaathi/intelligence";
import { Router, type NextFunction, type Request, type Response } from "express";
import { type AuthenticatedUserResolver } from "./request-context.js";
export interface IntelligenceRouterDeps {
    intelligenceService: FormSaathiIntelligenceService;
    resolveAuthenticatedUser?: AuthenticatedUserResolver;
    auditRecorder?: AuditEventRecorder;
}
export declare function handleIntelligenceRouteError(err: unknown, _req: Request, res: Response, _next: NextFunction): void;
/**
 * Creates the Express router mounted at /api/v1/intelligence.
 * Owns POST /form-map and GET /health without creating a second API server.
 */
export declare function createIntelligenceRouter(deps: IntelligenceRouterDeps): Router;
//# sourceMappingURL=intelligence.routes.d.ts.map