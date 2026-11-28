import type { DocumentStatus, VerificationStatus } from "./enums.js";
import type { DocumentExtractionResponse, ExtractionResult, ExtractionReviewPatch, ExtractionReviewResult } from "./extraction.js";
import type { FormFieldCandidate, FormMappingResult, FormPageContext } from "./form-mapping.js";
/**
 * Shared approved profile value contract (Section 12.3).
 */
export interface ApprovedProfileValue {
    canonicalKey: string;
    value: string | number | boolean | null;
    verificationStatus: Extract<VerificationStatus, "USER_VERIFIED" | "DOCUMENT_VERIFIED">;
    displayValue?: string | null;
    sourceType?: string;
    sourceDocumentId?: string | null;
    sourceLabel?: string | null;
    updatedAt?: string;
    hasConflict?: boolean;
    conflictingValues?: Array<{
        value: string | number | boolean | null;
        sourceLabel?: string;
        updatedAt?: string;
    }>;
}
/**
 * Workstream 1 exposes this reader to Workstream 2.
 * Workstream 2 must receive approved values through this interface rather than querying DB directly.
 */
export interface ProfileReader {
    getApprovedValues(userId: string, keys?: string[]): Promise<ApprovedProfileValue[]>;
}
export interface OwnedDocumentForProcessing {
    documentId: string;
    mimeType: string;
    privateReadUrl: string;
    title?: string;
    category?: string;
    sizeBytes?: number;
    checksum?: string | null;
}
/**
 * Workstream 1 exposes document access verification & short-lived private read URLs to Workstream 2.
 */
export interface DocumentStorageReader {
    getOwnedDocumentForProcessing(userId: string, documentId: string): Promise<OwnedDocumentForProcessing>;
}
export interface ExtractDocumentInput {
    userId: string;
    documentId: string;
    mimeType: string;
    privateReadUrl: string;
}
export interface MapFormFieldsInput {
    userId: string;
    fields: FormFieldCandidate[];
    page?: FormPageContext;
}
/**
 * Workstream 2 service interface consumed by Workstream 1 and intelligence HTTP router.
 */
export interface IntelligenceService {
    extractDocument(input: ExtractDocumentInput): Promise<ExtractionResult>;
    mapFormFields(input: MapFormFieldsInput): Promise<FormMappingResult>;
}
/**
 * Persistence bridge owned by Workstream 1 for reading/updating document extraction review states.
 */
export interface ExtractionReviewRepository {
    getDocumentExtraction(userId: string, documentId: string): Promise<DocumentExtractionResponse | null>;
    applyExtractionReview(userId: string, documentId: string, patch: ExtractionReviewPatch): Promise<ExtractionReviewResult>;
    updateDocumentStatus?(userId: string, documentId: string, status: DocumentStatus): Promise<void>;
}
/**
 * Safe audit logger callback (Section 10.1): must NEVER contain raw extracted values or PII.
 */
export interface SafeAuditEvent {
    userId: string;
    eventType: "INTELLIGENCE_FORM_MAP" | "INTELLIGENCE_DOCUMENT_EXTRACT" | "INTELLIGENCE_EXTRACTION_REVIEW";
    resourceType: "FORM_MAPPING" | "DOCUMENT_EXTRACTION";
    resourceId: string;
    requestId: string;
    metadataSafe: Record<string, string | number | boolean | null>;
}
export interface AuditEventRecorder {
    recordSafeEvent(event: SafeAuditEvent): Promise<void>;
}
//# sourceMappingURL=interfaces.d.ts.map