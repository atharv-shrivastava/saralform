import type { CanonicalFieldKey } from "@formsaathi/contracts";
import { normalizeLabelText } from "../aliases/canonical-dictionary.js";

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
export const CURATED_MAPPING_EXAMPLES: readonly CuratedMappingExample[] = [
  {
    id: "ex-cert-name",
    labelPattern: "Applicant's name as per certificate",
    canonicalKey: "full_name",
    confidenceHint: 0.84,
    requiresReview: true,
    reviewReason:
      "Portal asks for name as printed on a specific certificate; confirm it matches your General Profile.",
    notes: "Certificate spelling may differ slightly from General Profile."
  },
  {
    id: "ex-10th-name",
    labelPattern: "Name as per 10th marksheet / matriculation certificate",
    canonicalKey: "full_name",
    confidenceHint: 0.82,
    requiresReview: true,
    reviewReason:
      "Portal specifies 10th marksheet wording; verify your stored full_name matches that certificate.",
    notes: "Document-specific scope ambiguity requires explicit user confirmation."
  },
  {
    id: "ex-candidate-name",
    labelPattern: "Name of candidate",
    canonicalKey: "full_name",
    confidenceHint: 0.93,
    requiresReview: false,
    notes: "Standard exam/scholarship portal label for applicant full_name."
  },
  {
    id: "ex-care-of",
    labelPattern: "C/O or S/O or D/O or W/O name",
    canonicalKey: "father_name",
    confidenceHint: 0.76,
    requiresReview: true,
    reviewReason:
      "Care-of / S/O / D/O / W/O could refer to father, spouse, or guardian; review before filling.",
    notes: "Ambiguous relationship field."
  },
  {
    id: "ex-guardian-father",
    labelPattern: "Father / Husband / Guardian Name",
    canonicalKey: "father_name",
    confidenceHint: 0.78,
    requiresReview: true,
    reviewReason:
      "Field allows father, spouse, or guardian; confirm whether father_name is intended.",
    notes: "Multi-role relationship label."
  },
  {
    id: "ex-permanent-addr",
    labelPattern: "Permanent Address",
    canonicalKey: "address_line_1",
    confidenceHint: 0.85,
    requiresReview: true,
    reviewReason:
      "Confirm whether your saved reusable address matches your permanent address.",
    notes: "Permanent vs correspondence address distinction."
  },
  {
    id: "ex-correspondence-addr",
    labelPattern: "Correspondence / Mailing Address",
    canonicalKey: "address_line_1",
    confidenceHint: 0.85,
    requiresReview: true,
    reviewReason:
      "Confirm whether your saved reusable address should be used as correspondence address.",
    notes: "Mailing address scope check."
  },
  {
    id: "ex-pin-code",
    labelPattern: "PIN Code / Postal Zip",
    canonicalKey: "postal_code",
    confidenceHint: 0.94,
    requiresReview: false,
    notes: "Indian PIN code maps directly to postal_code."
  },
  {
    id: "ex-tehsildar",
    labelPattern: "Name of Issuing Office / Tehsildar / SDM",
    canonicalKey: "issuing_authority",
    confidenceHint: 0.83,
    requiresReview: true,
    reviewReason:
      "Issuing authority is document-specific; verify which certificate this refers to.",
    notes: "Government revenue authority label."
  },
  {
    id: "ex-family-income",
    labelPattern: "Total Annual Family Income in INR",
    canonicalKey: "annual_income",
    confidenceHint: 0.83,
    requiresReview: true,
    reviewReason:
      "Annual income is often certificate/year specific; confirm the stored figure applies.",
    notes: "Scheme/scholarship income threshold field."
  },
  {
    id: "ex-board-univ",
    labelPattern: "Name of Examining Board / University",
    canonicalKey: "board_or_university",
    confidenceHint: 0.91,
    requiresReview: false,
    notes: "Education board or university."
  },
  {
    id: "ex-dob-matric",
    labelPattern: "Date of Birth as recorded in Matriculation",
    canonicalKey: "date_of_birth",
    confidenceHint: 0.88,
    requiresReview: true,
    reviewReason:
      "Portal asks for DOB matching matriculation record; verify date format and value.",
    notes: "DOB with certificate qualification."
  },
  {
    id: "ex-beneficiary-acct-name",
    labelPattern: "Account Holder Name as per Bank Passbook",
    canonicalKey: "bank_account_holder_name",
    confidenceHint: 0.86,
    requiresReview: true,
    reviewReason:
      "Bank account holder name must exactly match passbook; review before filling.",
    notes: "Only holder name, never account secrets/PIN/OTP."
  }
];

function tokenize(text: string): Set<string> {
  const norm = normalizeLabelText(text);
  if (!norm) return new Set();
  const stopWords = new Set(["of", "the", "in", "as", "per", "and", "or", "for", "to", "a", "an"]);
  return new Set(
    norm
      .split(" ")
      .filter((t) => t.length >= 2 && !stopWords.has(t))
  );
}

function charBigrams(text: string): Set<string> {
  const clean = normalizeLabelText(text).replace(/\s+/g, " ");
  const out = new Set<string>();
  for (let i = 0; i < clean.length - 1; i += 1) {
    out.add(clean.slice(i, i + 2));
  }
  return out;
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Retrieves curated field-mapping examples using lexical token + bigram similarity.
 */
export function retrieveCuratedExamples(
  queryLabel: string,
  topK = 3,
  minSimilarity = 0.25
): RetrievedMappingHint[] {
  const qTokens = tokenize(queryLabel);
  const qBigrams = charBigrams(queryLabel);
  if (qTokens.size === 0 && qBigrams.size === 0) return [];

  const scored: RetrievedMappingHint[] = [];
  for (const example of CURATED_MAPPING_EXAMPLES) {
    const exTokens = tokenize(example.labelPattern);
    const exBigrams = charBigrams(example.labelPattern);
    const tokenSim = jaccard(qTokens, exTokens);
    const bigramSim = jaccard(qBigrams, exBigrams);
    const similarity = Number((0.65 * tokenSim + 0.35 * bigramSim).toFixed(4));
    if (similarity >= minSimilarity) {
      scored.push({ example, similarity });
    }
  }

  scored.sort((a, b) => b.similarity - a.similarity);
  return scored.slice(0, topK);
}
