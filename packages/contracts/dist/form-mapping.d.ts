import { z } from "zod";
export declare const ALLOWED_SEMANTIC_INPUT_TYPES: readonly ["text", "email", "tel", "date", "number", "select", "textarea", "url", "search"];
export declare const DISALLOWED_CONTROL_TYPES: readonly ["password", "file", "hidden", "submit", "reset", "button", "image", "radio", "checkbox", "color", "range"];
export declare const SelectOptionSchema: z.ZodObject<{
    label: z.ZodString;
    value: z.ZodString;
}, z.core.$strip>;
export type SelectOption = z.infer<typeof SelectOptionSchema>;
export declare const FormFieldCandidateSchema: z.ZodObject<{
    candidateId: z.ZodString;
    label: z.ZodNullable<z.ZodString>;
    name: z.ZodNullable<z.ZodString>;
    id: z.ZodNullable<z.ZodString>;
    placeholder: z.ZodNullable<z.ZodString>;
    inputType: z.ZodString;
    autocomplete: z.ZodNullable<z.ZodString>;
    required: z.ZodBoolean;
    associatedLabel: z.ZodNullable<z.ZodString>;
    sectionHeading: z.ZodNullable<z.ZodString>;
    nearbyContext: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    isEmpty: z.ZodOptional<z.ZodBoolean>;
    hasValue: z.ZodOptional<z.ZodBoolean>;
    options: z.ZodDefault<z.ZodArray<z.ZodObject<{
        label: z.ZodString;
        value: z.ZodString;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export type FormFieldCandidate = z.infer<typeof FormFieldCandidateSchema>;
export declare const FormPageContextSchema: z.ZodObject<{
    origin: z.ZodString;
    title: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type FormPageContext = z.infer<typeof FormPageContextSchema>;
export declare const FormMappingRequestSchema: z.ZodObject<{
    page: z.ZodObject<{
        origin: z.ZodString;
        title: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    }, z.core.$strip>;
    fields: z.ZodArray<z.ZodObject<{
        candidateId: z.ZodString;
        label: z.ZodNullable<z.ZodString>;
        name: z.ZodNullable<z.ZodString>;
        id: z.ZodNullable<z.ZodString>;
        placeholder: z.ZodNullable<z.ZodString>;
        inputType: z.ZodString;
        autocomplete: z.ZodNullable<z.ZodString>;
        required: z.ZodBoolean;
        associatedLabel: z.ZodNullable<z.ZodString>;
        sectionHeading: z.ZodNullable<z.ZodString>;
        nearbyContext: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        isEmpty: z.ZodOptional<z.ZodBoolean>;
        hasValue: z.ZodOptional<z.ZodBoolean>;
        options: z.ZodDefault<z.ZodArray<z.ZodObject<{
            label: z.ZodString;
            value: z.ZodString;
        }, z.core.$strip>>>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type FormMappingRequest = z.infer<typeof FormMappingRequestSchema>;
export declare const FormMappingItemSchema: z.ZodObject<{
    candidateId: z.ZodString;
    canonicalKey: z.ZodNullable<z.ZodString>;
    sourceFieldKey: z.ZodNullable<z.ZodString>;
    sourceLabel: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    value: z.ZodUnion<readonly [z.ZodString, z.ZodNumber, z.ZodBoolean, z.ZodNull]>;
    confidence: z.ZodNumber;
    status: z.ZodEnum<{
        READY: "READY";
        REVIEW: "REVIEW";
        SKIPPED: "SKIPPED";
    }>;
    reasonCode: z.ZodNullable<z.ZodEnum<{
        NO_MATCHING_PROFILE_VALUE: "NO_MATCHING_PROFILE_VALUE";
        LOW_CONFIDENCE: "LOW_CONFIDENCE";
        UNSUPPORTED_CONTROL: "UNSUPPORTED_CONTROL";
        FIELD_NOT_EMPTY: "FIELD_NOT_EMPTY";
        INVALID_FORMAT: "INVALID_FORMAT";
        OPTION_NOT_MATCHED: "OPTION_NOT_MATCHED";
        PAGE_CONTEXT_UNSUPPORTED: "PAGE_CONTEXT_UNSUPPORTED";
        API_UNAVAILABLE: "API_UNAVAILABLE";
    }>>;
    reason: z.ZodString;
}, z.core.$strip>;
export type FormMappingItem = z.infer<typeof FormMappingItemSchema>;
export declare const FormMappingResultSchema: z.ZodObject<{
    mappings: z.ZodArray<z.ZodObject<{
        candidateId: z.ZodString;
        canonicalKey: z.ZodNullable<z.ZodString>;
        sourceFieldKey: z.ZodNullable<z.ZodString>;
        sourceLabel: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        value: z.ZodUnion<readonly [z.ZodString, z.ZodNumber, z.ZodBoolean, z.ZodNull]>;
        confidence: z.ZodNumber;
        status: z.ZodEnum<{
            READY: "READY";
            REVIEW: "REVIEW";
            SKIPPED: "SKIPPED";
        }>;
        reasonCode: z.ZodNullable<z.ZodEnum<{
            NO_MATCHING_PROFILE_VALUE: "NO_MATCHING_PROFILE_VALUE";
            LOW_CONFIDENCE: "LOW_CONFIDENCE";
            UNSUPPORTED_CONTROL: "UNSUPPORTED_CONTROL";
            FIELD_NOT_EMPTY: "FIELD_NOT_EMPTY";
            INVALID_FORMAT: "INVALID_FORMAT";
            OPTION_NOT_MATCHED: "OPTION_NOT_MATCHED";
            PAGE_CONTEXT_UNSUPPORTED: "PAGE_CONTEXT_UNSUPPORTED";
            API_UNAVAILABLE: "API_UNAVAILABLE";
        }>>;
        reason: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type FormMappingResult = z.infer<typeof FormMappingResultSchema>;
//# sourceMappingURL=form-mapping.d.ts.map