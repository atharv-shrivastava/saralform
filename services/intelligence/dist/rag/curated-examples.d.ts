import type { CanonicalFieldKey } from "@formsaathi/contracts";
export interface CuratedMappingExample {
    id: string;
    labelPattern: string;
    canonicalKey: CanonicalFieldKey | null;
    confidenceHint: number;
    requiresReview: boolean;
    reviewReason?: string;
    notes: string;
}
export interface RetrievedMappingHint {
    example: CuratedMappingExample;
    similarity: number;
}
/**
 * Small curated RAG retrieval dataset of real portal label phrasing & edge cases (Section 4.9).
 * Deliberately excludes uncontrolled web search; keeps domain behavior grounded and auditable.
 */
export declare const CURATED_MAPPING_EXAMPLES: readonly CuratedMappingExample[];
/**
 * Retrieves curated field-mapping examples using lexical token + bigram similarity.
 */
export declare function retrieveCuratedExamples(queryLabel: string, topK?: number, minSimilarity?: number): RetrievedMappingHint[];
//# sourceMappingURL=curated-examples.d.ts.map