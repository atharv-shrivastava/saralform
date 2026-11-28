import crypto from "node:crypto";
import { createErrorEnvelope } from "@formsaathi/contracts";
import type { NextFunction, Request, Response } from "express";

/**
 * Workstream 1 populates authenticated user identity from verified Bearer tokens.
 * Never read userId from req.body (Section 7.1 & 13.2).
 */
export type AuthenticatedUserResolver = (req: Request) => string | null | undefined;

export const defaultAuthenticatedUserResolver: AuthenticatedUserResolver = (req) => {
  const candidate = (req as Request & { user?: { id?: string }; auth?: { userId?: string } });
  return candidate.user?.id ?? candidate.auth?.userId ?? null;
};

export function attachRequestIdMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const incoming = req.header("x-request-id");
  const requestId =
    incoming && /^[A-Za-z0-9_.-]{4,64}$/.test(incoming.trim())
      ? incoming.trim()
      : `req_${crypto.randomUUID()}`;
  res.locals.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);
  next();
}

export function requireAuthenticatedUserMiddleware(resolveUser: AuthenticatedUserResolver) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const userId = resolveUser(req);
    const requestId = (res.locals.requestId as string | undefined) ?? `req_${crypto.randomUUID()}`;
    if (!userId || typeof userId !== "string" || userId.trim() === "") {
      res.status(401).json(
        createErrorEnvelope(
          {
            code: "UNAUTHENTICATED",
            message: "Authentication is required to access FormSaathi intelligence endpoints."
          },
          requestId
        )
      );
      return;
    }
    res.locals.userId = userId.trim();
    next();
  };
}
