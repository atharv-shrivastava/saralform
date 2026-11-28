import { z } from "zod";
import { MappingReasonCodeSchema, MappingStatusSchema } from "./enums.js";
export const ALLOWED_SEMANTIC_INPUT_TYPES = [
    "text",
    "email",
    "tel",
    "date",
    "number",
    "select",
    "textarea",
    "url",
    "search"
];
export const DISALLOWED_CONTROL_TYPES = [
    "password",
    "file",
    "hidden",
    "submit",
    "reset",
    "button",
    "image",
    "radio",
    "checkbox",
    "color",
    "range"
];
export const SelectOptionSchema = z.object({
    label: z.string().max(150),
    value: z.string().max(150)
});
export const FormFieldCandidateSchema = z.object({
    candidateId: z.string().min(1).max(100),
    label: z.string().max(300).nullable(),
    name: z.string().max(200).nullable(),
    id: z.string().max(200).nullable(),
    placeholder: z.string().max(200).nullable(),
    inputType: z.string().min(1).max(40),
    autocomplete: z.string().max(100).nullable(),
    required: z.boolean(),
    associatedLabel: z.string().max(300).nullable(),
    sectionHeading: z.string().max(200).nullable(),
    nearbyContext: z.string().max(300).nullable().optional(),
    isEmpty: z.boolean().optional(),
    hasValue: z.boolean().optional(),
    options: z.array(SelectOptionSchema).max(150).default([])
});
export const FormPageContextSchema = z.object({
    origin: z
        .string()
        .min(1)
        .max(255)
        .refine((val) => {
        try {
            const parsed = new URL(val);
            return parsed.protocol === "http:" || parsed.protocol === "https:";
        }
        catch {
            return false;
        }
    }, { message: "page.origin must be a valid http(s) origin" }),
    title: z.string().max(300).nullable().optional()
});
export const FormMappingRequestSchema = z
    .object({
    page: FormPageContextSchema,
    fields: z.array(FormFieldCandidateSchema).min(1).max(150)
})
    .superRefine((val, ctx) => {
    const seen = new Set();
    val.fields.forEach((f, idx) => {
        if (seen.has(f.candidateId)) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["fields", idx, "candidateId"],
                message: `Duplicate candidateId '${f.candidateId}' in mapping request`
            });
        }
        seen.add(f.candidateId);
    });
});
export const FormMappingItemSchema = z
    .object({
    candidateId: z.string().min(1),
    canonicalKey: z.string().nullable(),
    sourceFieldKey: z.string().nullable(),
    sourceLabel: z.string().nullable().optional(),
    value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
    confidence: z.number().min(0).max(1),
    status: MappingStatusSchema,
    reasonCode: MappingReasonCodeSchema.nullable(),
    reason: z.string().min(1)
})
    .superRefine((item, ctx) => {
    if (item.status === "SKIPPED" && item.value !== null) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["value"],
            message: "SKIPPED mapping must always have value: null"
        });
    }
    if (item.status === "READY" && item.value === null) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["value"],
            message: "READY mapping must include a non-null approved value"
        });
    }
    if (item.status === "READY" && item.reasonCode !== null) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["reasonCode"],
            message: "READY mapping must have reasonCode: null"
        });
    }
});
export const FormMappingResultSchema = z.object({
    mappings: z.array(FormMappingItemSchema)
});
