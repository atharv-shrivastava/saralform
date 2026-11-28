import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import express from "express";
import { describe, expect, it, vi } from "vitest";
import { FormMappingResultSchema } from "@formsaathi/contracts";
import { IntelligenceError } from "@formsaathi/intelligence";
import { createIntelligenceModule } from "../index.js";
/**
 * In-process Express dispatcher using Node's IncomingMessage & ServerResponse
 * without binding a TCP socket (safe inside strict network-isolated sandboxes).
 */
async function dispatchExpress(app, opts) {
    const payloadStr = opts.body !== undefined ? JSON.stringify(opts.body) : "";
    const socket = new Socket();
    const req = new IncomingMessage(socket);
    req.method = opts.method.toUpperCase();
    req.url = opts.url;
    const headers = {};
    for (const [k, v] of Object.entries(opts.headers ?? {})) {
        headers[k.toLowerCase()] = v;
    }
    if (opts.body !== undefined) {
        headers["content-type"] = "application/json";
        headers["content-length"] = String(Buffer.byteLength(payloadStr));
    }
    req.headers = headers;
    const res = new ServerResponse(req);
    const chunks = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);
    res.write = ((chunk, ...rest) => {
        if (chunk) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        }
        return origWrite(chunk, ...rest);
    });
    return new Promise((resolve, reject) => {
        res.end = ((chunk, ...rest) => {
            if (chunk && typeof chunk !== "function") {
                chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
            }
            const raw = Buffer.concat(chunks).toString("utf-8");
            try {
                const parsed = raw ? JSON.parse(raw) : {};
                resolve({ status: res.statusCode, body: parsed });
            }
            catch (err) {
                reject(err);
            }
            return origEnd(chunk, ...rest);
        });
        app(req, res);
        if (payloadStr) {
            req.push(payloadStr);
        }
        req.push(null);
    });
}
function createTestApp(options) {
    const profileReader = {
        async getApprovedValues(userId) {
            if (userId === "user-A") {
                return [
                    {
                        canonicalKey: "first_name",
                        value: "Asha",
                        verificationStatus: "USER_VERIFIED",
                        sourceLabel: "From your General Profile"
                    }
                ];
            }
            if (userId === "user-B") {
                return [
                    {
                        canonicalKey: "first_name",
                        value: "SecretUserB",
                        verificationStatus: "USER_VERIFIED"
                    }
                ];
            }
            return [];
        }
    };
    const mod = createIntelligenceModule({
        profileReader,
        auditRecorder: options?.auditRecorder,
        extractionRepository: options?.extractionRepository,
        resolveAuthenticatedUser: (req) => {
            const token = req.header("authorization");
            if (token === "Bearer token-user-A")
                return "user-A";
            if (token === "Bearer token-user-B")
                return "user-B";
            return null;
        },
        serviceOverrides: {
            aiProvider: options?.aiProvider,
            config: {
                rateLimitMaxRequests: options?.rateLimitMaxRequests ?? 30,
                rateLimitWindowMs: 60_000
            }
        }
    });
    const app = express();
    app.use(express.json());
    app.use("/api/v1/intelligence", mod.intelligenceRouter);
    if (mod.documentExtractionRouter) {
        app.use("/api/v1/documents", mod.documentExtractionRouter);
    }
    return app;
}
describe("Intelligence API contract & security tests", () => {
    it("reports health without leaking secrets", async () => {
        const app = createTestApp();
        const res = await dispatchExpress(app, {
            method: "GET",
            url: "/api/v1/intelligence/health"
        });
        expect(res.status).toBe(200);
        expect(res.body.data?.status).toBe("ok");
        expect(res.body.requestId).toBeTruthy();
        expect(JSON.stringify(res.body)).not.toContain("GEMINI_API_KEY");
    });
    it("rejects unauthenticated requests with 401 UNAUTHENTICATED envelope", async () => {
        const app = createTestApp();
        const res = await dispatchExpress(app, {
            method: "POST",
            url: "/api/v1/intelligence/form-map",
            body: {
                page: { origin: "https://example.gov.in", title: "Test" },
                fields: []
            }
        });
        expect(res.status).toBe(401);
        expect(res.body.error?.code).toBe("UNAUTHENTICATED");
        expect(res.body.requestId).toBeTruthy();
    });
    it("ignores untrusted userId in body, obeys contract DTO, and logs safe audit metadata only", async () => {
        const recordSafeEvent = vi.fn().mockResolvedValue(undefined);
        const app = createTestApp({ auditRecorder: { recordSafeEvent } });
        const res = await dispatchExpress(app, {
            method: "POST",
            url: "/api/v1/intelligence/form-map",
            headers: {
                Authorization: "Bearer token-user-A",
                "X-Request-Id": "req_contract_1"
            },
            body: {
                userId: "user-B", // Must be ignored in favor of verified token user-A
                page: { origin: "https://example.gov.in", title: "Applicant Details" },
                fields: [
                    {
                        candidateId: "field-001",
                        label: "Applicant Given Name",
                        name: "applicant_fname",
                        id: "applicantFirstName",
                        placeholder: "Enter given name",
                        inputType: "text",
                        autocomplete: "given-name",
                        required: true,
                        associatedLabel: "Applicant Given Name",
                        sectionHeading: "Personal Details",
                        options: []
                    }
                ]
            }
        });
        expect(res.status).toBe(200);
        expect(res.body.requestId).toBe("req_contract_1");
        expect(FormMappingResultSchema.safeParse(res.body.data).success).toBe(true);
        const mappings = res.body.data.mappings;
        expect(mappings[0]?.value).toBe("Asha");
        expect(mappings[0]?.value).not.toBe("SecretUserB");
        expect(recordSafeEvent).toHaveBeenCalledTimes(1);
        const auditArg = recordSafeEvent.mock.calls[0]?.[0];
        expect(auditArg.userId).toBe("user-A");
        expect(JSON.stringify(auditArg.metadataSafe)).not.toContain("Asha");
    });
    it("returns 503 AI_PROVIDER_UNAVAILABLE when Gemini fails for ambiguous fields", async () => {
        const failingAi = {
            providerName: "gemini",
            isConfigured: () => true,
            extractDocumentFields: vi.fn(),
            mapFormFields: vi.fn().mockRejectedValue(new IntelligenceError({
                code: "AI_PROVIDER_UNAVAILABLE",
                message: "Gemini timeout",
                retryable: true
            })),
            healthCheck: async () => ({
                configured: true,
                provider: "gemini",
                model: "gemini-4-hydrogen",
                status: "degraded",
                message: "timeout"
            })
        };
        const app = createTestApp({ aiProvider: failingAi });
        const res = await dispatchExpress(app, {
            method: "POST",
            url: "/api/v1/intelligence/form-map",
            headers: { Authorization: "Bearer token-user-A" },
            body: {
                page: { origin: "https://example.gov.in", title: "Test" },
                fields: [
                    {
                        candidateId: "field-ambig",
                        label: "Custom Unknown Label XYZ",
                        name: null,
                        id: null,
                        placeholder: null,
                        inputType: "text",
                        autocomplete: null,
                        required: false,
                        associatedLabel: null,
                        sectionHeading: null,
                        options: []
                    }
                ]
            }
        });
        expect(res.status).toBe(503);
        expect(res.body.error?.code).toBe("AI_PROVIDER_UNAVAILABLE");
    });
    it("returns 422 INVALID_AI_OUTPUT when AI response fails strict schema validation", async () => {
        const badSchemaAi = {
            providerName: "gemini",
            isConfigured: () => true,
            extractDocumentFields: vi.fn(),
            mapFormFields: vi.fn().mockRejectedValue(new IntelligenceError({
                code: "INVALID_AI_OUTPUT",
                message: "AI form mapping output failed schema validation."
            })),
            healthCheck: async () => ({
                configured: true,
                provider: "gemini",
                model: "gemini-4-hydrogen",
                status: "ready",
                message: "ok"
            })
        };
        const app = createTestApp({ aiProvider: badSchemaAi });
        const res = await dispatchExpress(app, {
            method: "POST",
            url: "/api/v1/intelligence/form-map",
            headers: { Authorization: "Bearer token-user-A" },
            body: {
                page: { origin: "https://example.gov.in", title: "Test" },
                fields: [
                    {
                        candidateId: "field-ambig",
                        label: "Custom Unknown Label XYZ",
                        name: null,
                        id: null,
                        placeholder: null,
                        inputType: "text",
                        autocomplete: null,
                        required: false,
                        associatedLabel: null,
                        sectionHeading: null,
                        options: []
                    }
                ]
            }
        });
        expect(res.status).toBe(422);
        expect(res.body.error?.code).toBe("INVALID_AI_OUTPUT");
    });
    it("enforces rate limit with 429 RATE_LIMITED", async () => {
        const app = createTestApp({ rateLimitMaxRequests: 1 });
        const payload = {
            page: { origin: "https://example.gov.in", title: "Test" },
            fields: [
                {
                    candidateId: "f1",
                    label: "First Name",
                    name: null,
                    id: null,
                    placeholder: null,
                    inputType: "text",
                    autocomplete: null,
                    required: false,
                    associatedLabel: null,
                    sectionHeading: null,
                    options: []
                }
            ]
        };
        const first = await dispatchExpress(app, {
            method: "POST",
            url: "/api/v1/intelligence/form-map",
            headers: { Authorization: "Bearer token-user-A" },
            body: payload
        });
        expect(first.status).toBe(200);
        const second = await dispatchExpress(app, {
            method: "POST",
            url: "/api/v1/intelligence/form-map",
            headers: { Authorization: "Bearer token-user-A" },
            body: payload
        });
        expect(second.status).toBe(429);
        expect(second.body.error?.code).toBe("RATE_LIMITED");
    });
    it("serves GET extraction and PATCH review endpoints with user scoping", async () => {
        const extractionRepository = {
            async getDocumentExtraction(userId, documentId) {
                if (userId !== "user-A" || documentId !== "doc-1")
                    return null;
                return {
                    documentId: "doc-1",
                    documentStatus: "REVIEW_REQUIRED",
                    latestExtraction: {
                        documentId: "doc-1",
                        status: "REVIEW_REQUIRED",
                        provider: "deterministic-parser",
                        model: null,
                        detectedLanguage: "en",
                        suggestedDocumentType: "Certificate",
                        rawTextRef: "doc:doc-1:sha256:0123456789ab",
                        extractedAt: "2026-11-29T10:00:00Z",
                        errorCode: null,
                        warnings: [],
                        fields: [
                            {
                                id: "fld-1",
                                canonicalKey: "certificate_number",
                                rawLabel: "Certificate No.",
                                rawValue: "ABC/2024/00123",
                                normalizedValue: "ABC/2024/00123",
                                confidence: 0.94,
                                evidence: { page: 1, snippet: "Certificate No. ABC/2024/00123" },
                                reviewStatus: "PENDING_REVIEW",
                                scope: "DOCUMENT_SPECIFIC"
                            }
                        ]
                    }
                };
            },
            async applyExtractionReview(_userId, documentId, patch) {
                return {
                    documentId,
                    documentStatus: "COMPLETED",
                    updatedFields: [
                        {
                            id: patch.updates[0]?.fieldId ?? "fld-1",
                            canonicalKey: "certificate_number",
                            rawLabel: "Certificate No.",
                            rawValue: "ABC/2024/00123",
                            normalizedValue: "ABC/2024/00123",
                            confidence: 0.94,
                            evidence: { page: 1, snippet: "Certificate No. ABC/2024/00123" },
                            reviewStatus: "APPROVED",
                            scope: "DOCUMENT_SPECIFIC"
                        }
                    ],
                    promotedKeys: [],
                    conflictsDetected: []
                };
            }
        };
        const app = createTestApp({ extractionRepository });
        const forbiddenCrossUser = await dispatchExpress(app, {
            method: "GET",
            url: "/api/v1/documents/doc-1/extraction",
            headers: { Authorization: "Bearer token-user-B" }
        });
        expect(forbiddenCrossUser.status).toBe(404);
        const okGet = await dispatchExpress(app, {
            method: "GET",
            url: "/api/v1/documents/doc-1/extraction",
            headers: { Authorization: "Bearer token-user-A" }
        });
        expect(okGet.status).toBe(200);
        expect(okGet.body.data?.documentId).toBe("doc-1");
        const okPatch = await dispatchExpress(app, {
            method: "PATCH",
            url: "/api/v1/documents/doc-1/extraction/review",
            headers: { Authorization: "Bearer token-user-A" },
            body: {
                updates: [
                    {
                        fieldId: "fld-1",
                        action: "APPROVE",
                        targetScope: "DOCUMENT_SPECIFIC",
                        promoteToGeneralProfile: false
                    }
                ]
            }
        });
        expect(okPatch.status).toBe(200);
        expect(okPatch.body.data?.documentStatus).toBe("COMPLETED");
    });
});
