import type { NextFunction, Request, Response } from "express";
/**
 * Workstream 1 populates authenticated user identity from verified Bearer tokens.
 * Never read userId from req.body (Section 7.1 & 13.2).
 */
export type AuthenticatedUserResolver = (req: Request) => string | null | undefined;
export declare const defaultAuthenticatedUserResolver: AuthenticatedUserResolver;
export declare function attachRequestIdMiddleware(req: Request, res: Response, next: NextFunction): void;
export declare function requireAuthenticatedUserMiddleware(resolveUser: AuthenticatedUserResolver): (req: Request, res: Response, next: NextFunction) => void;
//# sourceMappingURL=request-context.d.ts.map