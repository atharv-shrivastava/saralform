import type { CanonicalFieldKey, FormFieldCandidate } from "@formsaathi/contracts";
export interface AliasMatchResult {
    canonicalKey: CanonicalFieldKey;
    confidence: number;
    matchSource: "autocomplete" | "exact_alias" | "normalized_alias" | "token_alias";
    matchedHint: string;
}
/**
 * Curated canonical label dictionary covering English + Hindi/Indian portal variants.
 * Strictly maps to the single canonical field-key dictionary in @formsaathi/contracts.
 */
export declare const CANONICAL_ALIASES: Record<CanonicalFieldKey, readonly string[]>;
/**
 * Normalizes a label, name, id, or placeholder into comparable space-separated lowercase tokens.
 */
export declare function normalizeLabelText(raw: string | null | undefined): string;
/**
 * Attempts exact/normalized alias resolution against a free-text document or form label.
 */
export declare function matchLabelByAlias(rawLabel: string | null | undefined): AliasMatchResult | null;
/**
 * Resolves a FormFieldCandidate deterministically using autocomplete and attribute aliases.
 */
export declare function matchCandidateByAlias(field: FormFieldCandidate): AliasMatchResult | null;
//# sourceMappingURL=canonical-dictionary.d.ts.map