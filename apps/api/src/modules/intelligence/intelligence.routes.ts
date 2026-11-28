import {
  createErrorEnvelope,
  createSuccessEnvelope,
  FormMappingRequestSchema,
  FormMappingResultSchema,
  type AuditEventRecorder
} from "@formsaathi/contracts";
import {
  IntelligenceError,
  type FormSaathiIntelligenceService
} from "@formsaathi/intelligence";
import { Router, type NextFunction, type Request, type Response } from "express";
import { createRateLimiterMiddleware } from "./rate-limiter.js";
import {
  attachRequestIdMiddleware,
  defaultAuthenticatedUserResolver,
  requireAuthenticatedUserMiddleware,
  type AuthenticatedUserResolver
} from "./request-context.js";

export interface IntelligenceRouterDeps {
  intelligenceService: FormSaathiIntelligenceService;
  resolveAuthenticatedUser?: AuthenticatedUserResolver;
  auditRecorder?: AuditEventRecorder;
}

export function handleIntelligenceRouteError(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const requestId = (res.locals.requestId as string | undefined) ?? "req_unknown";

  if (err instanceof IntelligenceError) {
    res.status(err.statusCode).json(
      createErrorEnvelope(
        {
          code: err.code,
          message: err.message,
          details: err.details
        },
        requestId
      )
    );
    return;
  }

  res.status(500).json(
    createErrorEnvelope(
      {
        code: "API_UNAVAILABLE",
        message: "Unexpected intelligence processing failure."
      },
      requestId
    )
  );
}

/**
 * Creates the Express router mounted at /api/v1/intelligence.
 * Owns POST /form-map and GET /health without creating a second API server.
 */
export function createIntelligenceRouter(deps: IntelligenceRouterDeps): Router {
  const router = Router();
  const resolveUser = deps.resolveAuthenticatedUser ?? defaultAuthenticatedUserResolver;
  const config = deps.intelligenceService.getConfig();

  router.use(attachRequestIdMiddleware);

  router.get("/health", async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const requestId = res.locals.requestId as string;
      const providerHealth = await deps.intelligenceService.healthCheck();
      res.status(200).json(
        createSuccessEnvelope(
          {
            status: "ok",
            module: "intelligence",
            provider: providerHealth
          },
          requestId
        )
      );
    } catch (err) {
      next(err);
    }
  });

  const requireAuth = requireAuthenticatedUserMiddleware(resolveUser);
  const rateLimit = createRateLimiterMiddleware(
    {
      windowMs: config.rateLimitWindowMs,
      maxRequests: config.rateLimitMaxRequests
    },
    (req) => (resUserKey(req) ?? req.ip ?? "anon")
  );

  function resUserKey(req: Request): string | null {
    return resolveUser(req) ?? null;
  }

  router.post(
    "/form-map",
    requireAuth,
    rateLimit,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const requestId = res.locals.requestId as string;
        const userId = res.locals.userId as string;

        const parsed = FormMappingRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json(
            createErrorEnvelope(
              {
                code: "VALIDATION_ERROR",
                message: "Invalid form-map request payload.",
                details: parsed.error.issues
              },
              requestId
            )
          );
          return;
        }

        const result = await deps.intelligenceService.mapFormFields(
          {
            userId,
            page: parsed.data.page,
            fields: parsed.data.fields
          },
          requestId
        );

        const validatedOut = FormMappingResultSchema.parse(result);

        if (deps.auditRecorder) {
          let originHost = "unknown";
          try {
            originHost = new URL(parsed.data.page.origin).host;
          } catch {
            originHost = "invalid";
          }

          await deps.auditRecorder.recordSafeEvent({
            userId,
            eventType: "INTELLIGENCE_FORM_MAP",
            resourceType: "FORM_MAPPING",
            resourceId: originHost,
            requestId,
            metadataSafe: {
              originHost,
              candidateCount: parsed.data.fields.length,
              readyCount: validatedOut.mappings.filter((m) => m.status === "READY").length,
              reviewCount: validatedOut.mappings.filter((m) => m.status === "REVIEW").length,
              skippedCount: validatedOut.mappings.filter((m) => m.status === "SKIPPED").length
            }
          });
        }

        res.status(200).json(createSuccessEnvelope(validatedOut, requestId));
      } catch (err) {
        next(err);
      }
    }
  );

  router.use(handleIntelligenceRouteError);
  return router;
}
