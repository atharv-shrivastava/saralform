import type { ApprovedProfileValue, CanonicalFieldKey, FormFieldCandidate, SelectOption } from "@formsaathi/contracts";
export interface NormalizedDateResult {
    isoDate: string | null;
    ambiguous: boolean;
    explanation?: string;
}
/**
 * Normalizes dates into ISO YYYY-MM-DD while flagging DD/MM vs MM/DD ambiguity when applicable.
 */
export declare function normalizeDateValue(raw: string): NormalizedDateResult;
/**
 * Formats canonical YYYY-MM-DD according to target form control expectations (Section 6.2).
 */
export declare function formatDateForTargetField(isoDate: string, candidate: Pick<FormFieldCandidate, "inputType" | "placeholder" | "label" | "nearbyContext">): string;
export declare function normalizeEmailValue(raw: string): string | null;
export declare function normalizePhoneValue(raw: string): string | null;
export declare function normalizePostalCodeValue(raw: string): string | null;
export declare function normalizeYearValue(raw: string): string | null;
export declare function normalizeNumericAmount(raw: string): string | null;
export declare function normalizeGenderValue(raw: string): string | null;
export interface NormalizedFieldOutcome {
    normalizedValue: string | null;
    ambiguous: boolean;
    explanation?: string;
}
/**
 * Normalizes a raw extracted field value using the canonical key's deterministic rules.
 */
export declare function normalizeForCanonicalKey(key: CanonicalFieldKey | null, rawValue: string | null): NormalizedFieldOutcome;
/**
 * Validates compatibility between an approved value and target form input control.
 */
export declare function formatAndValidateForInputControl(canonicalKey: CanonicalFieldKey, rawApprovedValue: string | number | boolean, candidate: FormFieldCandidate): {
    ok: true;
    value: string | number | boolean;
} | {
    ok: false;
    reason: string;
};
/**
 * Matches an approved value against an explicit <select> option list (Section 4.8 & 15.2).
 * Never returns an arbitrary value not present in `options`.
 */
export declare function matchSelectOption(approvedValue: string | number | boolean, canonicalKey: CanonicalFieldKey, options: SelectOption[]): {
    matched: true;
    option: SelectOption;
} | {
    matched: false;
};
export interface NameResolutionResult {
    found: boolean;
    value: string | null;
    sourceFieldKey: CanonicalFieldKey | null;
    sourceLabel: string | null;
    requiresReview: boolean;
    confidenceCap?: number;
    explanation: string;
}
/**
 * Implements Section 4.8 "Special rule: splitting a full name":
 * - Explicit confirmed component values take priority and preserve full_name untouched.
 * - If only full_name exists: 2 tokens can tentatively split into first/last as REVIEW;
 *   multi-token (>= 3) or 1-token names must NOT be guessed aggressively.
 */
export declare function resolveNameComponent(targetKey: "full_name" | "first_name" | "middle_name" | "last_name", approvedByKey: Map<string, ApprovedProfileValue>): NameResolutionResult;
//# sourceMappingURL=format-normalizer.d.ts.map