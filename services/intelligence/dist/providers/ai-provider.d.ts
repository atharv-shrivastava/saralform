import { z } from "zod";
import { type CanonicalFieldKey, type DetectedLanguage, type FormFieldCandidate } from "@formsaathi/contracts";
import type { RetrievedMappingHint } from "../rag/curated-examples.js";
export declare const AiExtractedCandidateSchema: z.ZodObject<{
    canonicalKey: z.ZodNullable<z.ZodEnum<{
        full_name: "full_name";
        first_name: "first_name";
        middle_name: "middle_name";
        last_name: "last_name";
        date_of_birth: "date_of_birth";
        gender: "gender";
        email: "email";
        phone: "phone";
        alternate_phone: "alternate_phone";
        address_line_1: "address_line_1";
        address_line_2: "address_line_2";
        locality: "locality";
        city: "city";
        district: "district";
        state: "state";
        postal_code: "postal_code";
        country: "country";
        father_name: "father_name";
        mother_name: "mother_name";
        spouse_name: "spouse_name";
        guardian_name: "guardian_name";
        institution_name: "institution_name";
        qualification: "qualification";
        board_or_university: "board_or_university";
        passing_year: "passing_year";
        roll_number: "roll_number";
        registration_number: "registration_number";
        marks_or_percentage: "marks_or_percentage";
        certificate_number: "certificate_number";
        document_number: "document_number";
        issue_date: "issue_date";
        expiry_date: "expiry_date";
        issuing_authority: "issuing_authority";
        application_reference: "application_reference";
        annual_income: "annual_income";
        income_certificate_number: "income_certificate_number";
        bank_account_holder_name: "bank_account_holder_name";
    }>>;
    rawLabel: z.ZodString;
    rawValue: z.ZodNullable<z.ZodString>;
    normalizedValue: z.ZodNullable<z.ZodString>;
    confidence: z.ZodNumber;
    page: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    sheet: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    cell: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    location: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    evidenceSnippet: z.ZodString;
    explanation: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export declare const AiDocumentExtractionOutputSchema: z.ZodObject<{
    detectedLanguage: z.ZodEnum<{
        en: "en";
        hi: "hi";
        "en-hi": "en-hi";
        unknown: "unknown";
    }>;
    suggestedDocumentType: z.ZodNullable<z.ZodString>;
    ocrText: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    fields: z.ZodArray<z.ZodObject<{
        canonicalKey: z.ZodNullable<z.ZodEnum<{
            full_name: "full_name";
            first_name: "first_name";
            middle_name: "middle_name";
            last_name: "last_name";
            date_of_birth: "date_of_birth";
            gender: "gender";
            email: "email";
            phone: "phone";
            alternate_phone: "alternate_phone";
            address_line_1: "address_line_1";
            address_line_2: "address_line_2";
            locality: "locality";
            city: "city";
            district: "district";
            state: "state";
            postal_code: "postal_code";
            country: "country";
            father_name: "father_name";
            mother_name: "mother_name";
            spouse_name: "spouse_name";
            guardian_name: "guardian_name";
            institution_name: "institution_name";
            qualification: "qualification";
            board_or_university: "board_or_university";
            passing_year: "passing_year";
            roll_number: "roll_number";
            registration_number: "registration_number";
            marks_or_percentage: "marks_or_percentage";
            certificate_number: "certificate_number";
            document_number: "document_number";
            issue_date: "issue_date";
            expiry_date: "expiry_date";
            issuing_authority: "issuing_authority";
            application_reference: "application_reference";
            annual_income: "annual_income";
            income_certificate_number: "income_certificate_number";
            bank_account_holder_name: "bank_account_holder_name";
        }>>;
        rawLabel: z.ZodString;
        rawValue: z.ZodNullable<z.ZodString>;
        normalizedValue: z.ZodNullable<z.ZodString>;
        confidence: z.ZodNumber;
        page: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
        sheet: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        cell: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        location: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        evidenceSnippet: z.ZodString;
        explanation: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    }, z.core.$strip>>;
    warnings: z.ZodDefault<z.ZodArray<z.ZodString>>;
}, z.core.$strip>;
export type AiDocumentExtractionOutput = z.infer<typeof AiDocumentExtractionOutputSchema>;
export declare const AiFormFieldMappingItemSchema: z.ZodObject<{
    candidateId: z.ZodString;
    canonicalKey: z.ZodNullable<z.ZodEnum<{
        full_name: "full_name";
        first_name: "first_name";
        middle_name: "middle_name";
        last_name: "last_name";
        date_of_birth: "date_of_birth";
        gender: "gender";
        email: "email";
        phone: "phone";
        alternate_phone: "alternate_phone";
        address_line_1: "address_line_1";
        address_line_2: "address_line_2";
        locality: "locality";
        city: "city";
        district: "district";
        state: "state";
        postal_code: "postal_code";
        country: "country";
        father_name: "father_name";
        mother_name: "mother_name";
        spouse_name: "spouse_name";
        guardian_name: "guardian_name";
        institution_name: "institution_name";
        qualification: "qualification";
        board_or_university: "board_or_university";
        passing_year: "passing_year";
        roll_number: "roll_number";
        registration_number: "registration_number";
        marks_or_percentage: "marks_or_percentage";
        certificate_number: "certificate_number";
        document_number: "document_number";
        issue_date: "issue_date";
        expiry_date: "expiry_date";
        issuing_authority: "issuing_authority";
        application_reference: "application_reference";
        annual_income: "annual_income";
        income_certificate_number: "income_certificate_number";
        bank_account_holder_name: "bank_account_holder_name";
    }>>;
    confidence: z.ZodNumber;
    proposedOptionValue: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    requiresReview: z.ZodOptional<z.ZodBoolean>;
    reason: z.ZodString;
}, z.core.$strip>;
export declare const AiFormMappingOutputSchema: z.ZodObject<{
    mappings: z.ZodArray<z.ZodObject<{
        candidateId: z.ZodString;
        canonicalKey: z.ZodNullable<z.ZodEnum<{
            full_name: "full_name";
            first_name: "first_name";
            middle_name: "middle_name";
            last_name: "last_name";
            date_of_birth: "date_of_birth";
            gender: "gender";
            email: "email";
            phone: "phone";
            alternate_phone: "alternate_phone";
            address_line_1: "address_line_1";
            address_line_2: "address_line_2";
            locality: "locality";
            city: "city";
            district: "district";
            state: "state";
            postal_code: "postal_code";
            country: "country";
            father_name: "father_name";
            mother_name: "mother_name";
            spouse_name: "spouse_name";
            guardian_name: "guardian_name";
            institution_name: "institution_name";
            qualification: "qualification";
            board_or_university: "board_or_university";
            passing_year: "passing_year";
            roll_number: "roll_number";
            registration_number: "registration_number";
            marks_or_percentage: "marks_or_percentage";
            certificate_number: "certificate_number";
            document_number: "document_number";
            issue_date: "issue_date";
            expiry_date: "expiry_date";
            issuing_authority: "issuing_authority";
            application_reference: "application_reference";
            annual_income: "annual_income";
            income_certificate_number: "income_certificate_number";
            bank_account_holder_name: "bank_account_holder_name";
        }>>;
        confidence: z.ZodNumber;
        proposedOptionValue: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        requiresReview: z.ZodOptional<z.ZodBoolean>;
        reason: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type AiFormMappingOutput = z.infer<typeof AiFormMappingOutputSchema>;
export interface ExtractWithAiInput {
    requestId: string;
    documentId: string;
    mimeType: string;
    mode: "text" | "ocr_multimodal";
    textSegments?: Array<{
        location: string;
        page?: number;
        sheet?: string;
        cell?: string;
        text: string;
    }>;
    inlineBytes?: Buffer;
}
export interface ExtractWithAiResponse {
    provider: string;
    model: string;
    tokenCount?: number;
    output: AiDocumentExtractionOutput;
}
export interface AvailableProfileKeySummary {
    canonicalKey: CanonicalFieldKey;
    valueType: "string" | "number" | "boolean";
    hasConflict: boolean;
    /** Safe masked/shape hint (e.g. "date:YYYY-MM-DD", "digits:10", "option-count") without leaking raw PII when unneeded */
    valueShape: string;
}
export interface AmbiguousFieldBatchItem {
    candidate: FormFieldCandidate;
    ragHints: RetrievedMappingHint[];
}
export interface MapWithAiInput {
    requestId: string;
    pageOrigin: string;
    pageTitle?: string | null;
    availableKeys: AvailableProfileKeySummary[];
    fields: AmbiguousFieldBatchItem[];
}
export interface MapWithAiResponse {
    provider: string;
    model: string;
    tokenCount?: number;
    output: AiFormMappingOutput;
}
export interface ProviderHealthStatus {
    configured: boolean;
    provider: string;
    model: string | null;
    status: "ready" | "unconfigured" | "degraded";
    message: string;
}
/**
 * Abstraction for server-side LLM / OCR extraction and semantic form mapping (Section 8.4).
 */
export interface IntelligenceAiProvider {
    readonly providerName: string;
    isConfigured(): boolean;
    extractDocumentFields(input: ExtractWithAiInput): Promise<ExtractWithAiResponse>;
    mapFormFields(input: MapWithAiInput): Promise<MapWithAiResponse>;
    healthCheck(): Promise<ProviderHealthStatus>;
}
export declare function inferDetectedLanguage(text: string): DetectedLanguage;
//# sourceMappingURL=ai-provider.d.ts.map