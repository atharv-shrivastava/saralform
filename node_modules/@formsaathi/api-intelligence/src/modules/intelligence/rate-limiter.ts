import { createErrorEnvelope } from "@formsaathi/contracts";
import type { NextFunction, Request, Response } from "express";

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
}

interface BucketState {
  count: number;
  resetAt: number;
}

/**
 * Simple in-memory per-key rate limiter for AI mapping/extraction routes (Section 10.1).
 * For multi-instance deployments, Workstream 1 can inject a shared store or upstream gateway limit.
 */
export function createRateLimiterMiddleware(
  options: RateLimiterOptions,
  getKey: (req: Request) => string
) {
  const buckets = new Map<string, BucketState>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const key = getKey(req);
    const existing = buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (existing.count >= options.maxRequests) {
      const requestId =
        (res.locals.requestId as string | undefined) ?? "req_rate_limited";
      res.setHeader("Retry-After", String(Math.ceil((existing.resetAt - now) / 1000)));
      res.status(429).json(
        createErrorEnvelope(
          {
            code: "RATE_LIMITED",
            message: "Too many intelligence requests; please wait before retrying."
          },
          requestId
        )
      );
      return;
    }

    existing.count += 1;
    next();
  };
}
