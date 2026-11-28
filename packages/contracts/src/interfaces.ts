import type { DocumentStatus, ErrorCode, VerificationStatus } from "./enums.js";
import type { CanonicalFieldKey } from "./canonical-fields.js";
import type {
  DocumentFieldRecord,
  FormFieldCandidate,
  FormMappingResponseData,
} from "./schemas.js";

export interface ApprovedProfileValue {
  canonicalKey: CanonicalFieldKey | string;
  value: string | number | boolean | null;
  displayValue?: string | null;
  verificationStatus: Extract<VerificationStatus, "USER_VERIFIED" | "DOCUMENT_VERIFIED">;
  aliases?: string[];
  sourceDocumentId?: string | null;
}

export interface ProfileReader {
  getApprovedValues(userId: string, keys?: string[]): Promise<ApprovedProfileValue[]>;
}

export interface OwnedDocumentForProcessing {
  documentId: string;
  mimeType: string;
  privateReadUrl: string;
  originalFilename?: string;
  category?: string;
}

export interface DocumentStorageReader {
  getOwnedDocumentForProcessing(
    userId: string,
    documentId: string
  ): Promise<OwnedDocumentForProcessing>;
}

export interface ExtractionResult {
  documentId: string;
  provider: string;
  model: string | null;
  language: string | null;
  suggestedCategory?: string | null;
  status: Extract<DocumentStatus, "REVIEW_REQUIRED" | "COMPLETED" | "PARTIALLY_EXTRACTED" | "FAILED">;
  rawTextRef?: string | null;
  errorCode?: ErrorCode | null;
  errorMessage?: string | null;
  fields: DocumentFieldRecord[];
}

export type FormMappingResult = FormMappingResponseData;

export interface IntelligenceService {
  extractDocument(input: {
    userId: string;
    documentId: string;
    mimeType: string;
    privateReadUrl: string;
  }): Promise<ExtractionResult>;

  mapFormFields(input: {
    userId: string;
    page: { origin: string; title: string };
    fields: FormFieldCandidate[];
  }): Promise<FormMappingResult>;
}
