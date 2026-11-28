import type { NextFunction, Request, Response } from "express";
export interface RateLimiterOptions {
    windowMs: number;
    maxRequests: number;
}
/**
 * Simple in-memory per-key rate limiter for AI mapping/extraction routes (Section 10.1).
 * For multi-instance deployments, Workstream 1 can inject a shared store or upstream gateway limit.
 */
export declare function createRateLimiterMiddleware(options: RateLimiterOptions, getKey: (req: Request) => string): (req: Request, res: Response, next: NextFunction) => void;
//# sourceMappingURL=rate-limiter.d.ts.map