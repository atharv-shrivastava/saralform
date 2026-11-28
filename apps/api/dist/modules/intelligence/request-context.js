import crypto from "node:crypto";
import { createErrorEnvelope } from "@formsaathi/contracts";
export const defaultAuthenticatedUserResolver = (req) => {
    const candidate = req;
    return candidate.user?.id ?? candidate.auth?.userId ?? null;
};
export function attachRequestIdMiddleware(req, res, next) {
    const incoming = req.header("x-request-id");
    const requestId = incoming && /^[A-Za-z0-9_.-]{4,64}$/.test(incoming.trim())
        ? incoming.trim()
        : `req_${crypto.randomUUID()}`;
    res.locals.requestId = requestId;
    res.setHeader("X-Request-Id", requestId);
    next();
}
export function requireAuthenticatedUserMiddleware(resolveUser) {
    return (req, res, next) => {
        const userId = resolveUser(req);
        const requestId = res.locals.requestId ?? `req_${crypto.randomUUID()}`;
        if (!userId || typeof userId !== "string" || userId.trim() === "") {
            res.status(401).json(createErrorEnvelope({
                code: "UNAUTHENTICATED",
                message: "Authentication is required to access FormSaathi intelligence endpoints."
            }, requestId));
            return;
        }
        res.locals.userId = userId.trim();
        next();
    };
}
