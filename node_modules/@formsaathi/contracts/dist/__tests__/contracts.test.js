import { describe, expect, it } from "vitest";
import { APPLICATION_STATUSES, CANONICAL_FIELD_KEYS, createErrorEnvelope, createSuccessEnvelope, DOCUMENT_STATUSES, ExtractionResultSchema, FormMappingItemSchema, FormMappingRequestSchema, MAPPING_STATUSES, VERIFICATION_STATUSES } from "../index.js";
describe("@formsaathi/contracts frozen schemas", () => {
    it("exports exact MVP canonical field keys and status enums from PRD", () => {
        expect(CANONICAL_FIELD_KEYS).toHaveLength(37);
        expect(CANONICAL_FIELD_KEYS).toContain("full_name");
        expect(CANONICAL_FIELD_KEYS).toContain("income_certificate_number");
        expect(CANONICAL_FIELD_KEYS).toContain("bank_account_holder_name");
        expect(DOCUMENT_STATUSES).toEqual([
            "UPLOADED",
            "PROCESSING",
            "REVIEW_REQUIRED",
            "COMPLETED",
            "PARTIALLY_EXTRACTED",
            "FAILED"
        ]);
        expect(VERIFICATION_STATUSES).toEqual([
            "UNVERIFIED",
            "USER_VERIFIED",
            "DOCUMENT_VERIFIED",
            "NEEDS_REVIEW"
        ]);
        expect(MAPPING_STATUSES).toEqual(["READY", "REVIEW", "SKIPPED"]);
        expect(APPLICATION_STATUSES).toEqual([
            "NOT_STARTED",
            "IN_PROGRESS",
            "WAITING_FOR_DOCUMENT",
            "READY_FOR_REVIEW",
            "SUBMITTED",
            "COMPLETED",
            "ABANDONED"
        ]);
    });
    it("validates FormMappingRequest and rejects duplicate candidateIds", () => {
        const valid = FormMappingRequestSchema.safeParse({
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
        });
        expect(valid.success).toBe(true);
        const dup = FormMappingRequestSchema.safeParse({
            page: { origin: "https://example.gov.in", title: "Test" },
            fields: [
                {
                    candidateId: "field-001",
                    label: "A",
                    name: null,
                    id: null,
                    placeholder: null,
                    inputType: "text",
                    autocomplete: null,
                    required: false,
                    associatedLabel: null,
                    sectionHeading: null,
                    options: []
                },
                {
                    candidateId: "field-001",
                    label: "B",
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
        });
        expect(dup.success).toBe(false);
    });
    it("enforces SKIPPED=null and READY=non-null invariants on FormMappingItem", () => {
        expect(FormMappingItemSchema.safeParse({
            candidateId: "field-001",
            canonicalKey: "first_name",
            sourceFieldKey: "first_name",
            value: "Example",
            confidence: 0.96,
            status: "READY",
            reasonCode: null,
            reason: "Matched verified profile field."
        }).success).toBe(true);
        expect(FormMappingItemSchema.safeParse({
            candidateId: "field-002",
            canonicalKey: null,
            sourceFieldKey: null,
            value: "should-not-be-here",
            confidence: 0.2,
            status: "SKIPPED",
            reasonCode: "NO_MATCHING_PROFILE_VALUE",
            reason: "No match"
        }).success).toBe(false);
    });
    it("creates standard success/error envelopes and validates ExtractionResult", () => {
        expect(createSuccessEnvelope({ ok: true }, "req_1")).toEqual({
            data: { ok: true },
            requestId: "req_1"
        });
        expect(createErrorEnvelope({ code: "UNAUTHENTICATED", message: "Auth required" }, "req_2")).toEqual({
            error: { code: "UNAUTHENTICATED", message: "Auth required", details: [] },
            requestId: "req_2"
        });
        const extraction = ExtractionResultSchema.safeParse({
            documentId: "doc_1",
            status: "REVIEW_REQUIRED",
            provider: "deterministic-parser",
            model: null,
            detectedLanguage: "en",
            suggestedDocumentType: "Income Certificate",
            rawTextRef: "doc:doc_1:sha256:abcdef123456",
            extractedAt: "2026-11-29T10:00:00Z",
            errorCode: null,
            warnings: [],
            fields: [
                {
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
        });
        expect(extraction.success).toBe(true);
    });
});
