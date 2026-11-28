import type {
  ApprovedProfileValue,
  CanonicalFieldKey,
  FormFieldCandidate,
  SelectOption
} from "@formsaathi/contracts";
import { CANONICAL_FIELD_DEFINITIONS } from "@formsaathi/contracts";

export interface NormalizedDateResult {
  isoDate: string | null;
  ambiguous: boolean;
  explanation?: string;
}

const MONTH_NAMES: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12
};

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2150 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * Normalizes dates into ISO YYYY-MM-DD while flagging DD/MM vs MM/DD ambiguity when applicable.
 */
export function normalizeDateValue(raw: string): NormalizedDateResult {
  const text = raw.trim();
  if (!text) {
    return { isoDate: null, ambiguous: false, explanation: "Empty date value" };
  }

  // 1. YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (isValidCalendarDate(year, month, day)) {
      return { isoDate: `${year}-${pad2(month)}-${pad2(day)}`, ambiguous: false };
    }
    return { isoDate: null, ambiguous: false, explanation: "Invalid calendar date" };
  }

  // 2. DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY (Indian convention primary)
  const dmyMatch = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(text);
  if (dmyMatch) {
    const first = Number(dmyMatch[1]);
    const second = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);

    if (isValidCalendarDate(year, second, first)) {
      const bothValidOrders =
        first <= 12 && second <= 12 && first !== second && isValidCalendarDate(year, first, second);
      return {
        isoDate: `${year}-${pad2(second)}-${pad2(first)}`,
        ambiguous: bothValidOrders,
        explanation: bothValidOrders
          ? "Date could be interpreted as DD/MM/YYYY or MM/DD/YYYY; assumed DD/MM/YYYY for review."
          : undefined
      };
    }
    if (isValidCalendarDate(year, first, second)) {
      return {
        isoDate: `${year}-${pad2(first)}-${pad2(second)}`,
        ambiguous: true,
        explanation: "Assumed MM/DD/YYYY order; please verify."
      };
    }
    return { isoDate: null, ambiguous: false, explanation: "Invalid calendar date" };
  }

  // 3. DD Month YYYY (e.g. 12 April 2006)
  const dMonY = /^(\d{1,2})\s+([A-Za-z]+),?\s+(\d{4})$/.exec(text);
  if (dMonY) {
    const day = Number(dMonY[1]);
    const month = MONTH_NAMES[(dMonY[2] ?? "").toLowerCase()];
    const year = Number(dMonY[3]);
    if (month && isValidCalendarDate(year, month, day)) {
      return { isoDate: `${year}-${pad2(month)}-${pad2(day)}`, ambiguous: false };
    }
  }

  // 4. Month DD, YYYY (e.g. April 12, 2006)
  const monDY = /^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/.exec(text);
  if (monDY) {
    const month = MONTH_NAMES[(monDY[1] ?? "").toLowerCase()];
    const day = Number(monDY[2]);
    const year = Number(monDY[3]);
    if (month && isValidCalendarDate(year, month, day)) {
      return { isoDate: `${year}-${pad2(month)}-${pad2(day)}`, ambiguous: false };
    }
  }

  return { isoDate: null, ambiguous: false, explanation: "Unrecognized date format" };
}

/**
 * Formats canonical YYYY-MM-DD according to target form control expectations (Section 6.2).
 */
export function formatDateForTargetField(
  isoDate: string,
  candidate: Pick<FormFieldCandidate, "inputType" | "placeholder" | "label" | "nearbyContext">
): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!m) return isoDate;
  const [, yyyy, mm, dd] = m;

  if (candidate.inputType === "date") {
    return `${yyyy}-${mm}-${dd}`;
  }

  const hints = [candidate.placeholder, candidate.label, candidate.nearbyContext]
    .filter(Boolean)
    .join(" ")
    .toUpperCase();

  if (hints.includes("DD/MM/YYYY")) return `${dd}/${mm}/${yyyy}`;
  if (hints.includes("DD-MM-YYYY")) return `${dd}-${mm}-${yyyy}`;
  if (hints.includes("MM/DD/YYYY")) return `${mm}/${dd}/${yyyy}`;
  return `${yyyy}-${mm}-${dd}`;
}

export function normalizeEmailValue(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase();
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  return re.test(trimmed) ? trimmed : null;
}

export function normalizePhoneValue(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  // Handle Indian +91 / 0 prefix cleanly
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return digits;
  }
  return null;
}

export function normalizePostalCodeValue(raw: string): string | null {
  const cleaned = raw.replace(/\s+/g, "").toUpperCase();
  // Support 6-digit Indian PIN or standard 4-10 alphanumeric postal codes
  if (/^\d{6}$/.test(cleaned) || /^[A-Z0-9]{4,10}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

export function normalizeYearValue(raw: string): string | null {
  const m = /\b(19\d{2}|20\d{2})\b/.exec(raw.trim());
  return m?.[1] ?? null;
}

export function normalizeNumericAmount(raw: string): string | null {
  const cleaned = raw.replace(/[,₹$\s]/g, "").replace(/\/-$/g, "");
  if (/^-?\d+(\.\d+)?$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

export function normalizeGenderValue(raw: string): string | null {
  const norm = raw.trim().toLowerCase();
  if (norm === "m" || norm === "male" || norm === "पुरुष") return "Male";
  if (norm === "f" || norm === "female" || norm === "महिला") return "Female";
  if (
    norm === "other" ||
    norm === "transgender" ||
    norm === "non-binary" ||
    norm === "अन्य"
  ) {
    return "Other";
  }
  return raw.trim() || null;
}

export interface NormalizedFieldOutcome {
  normalizedValue: string | null;
  ambiguous: boolean;
  explanation?: string;
}

/**
 * Normalizes a raw extracted field value using the canonical key's deterministic rules.
 */
export function normalizeForCanonicalKey(
  key: CanonicalFieldKey | null,
  rawValue: string | null
): NormalizedFieldOutcome {
  if (rawValue === null) {
    return { normalizedValue: null, ambiguous: false, explanation: "Missing or unreadable value" };
  }
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return { normalizedValue: null, ambiguous: false, explanation: "Empty extracted value" };
  }

  if (!key) {
    return { normalizedValue: trimmed, ambiguous: false };
  }

  const def = CANONICAL_FIELD_DEFINITIONS[key];
  switch (def.valueKind) {
    case "date": {
      const res = normalizeDateValue(trimmed);
      return {
        normalizedValue: res.isoDate,
        ambiguous: res.ambiguous,
        explanation: res.explanation
      };
    }
    case "email": {
      const email = normalizeEmailValue(trimmed);
      return email
        ? { normalizedValue: email, ambiguous: false }
        : { normalizedValue: null, ambiguous: false, explanation: "Invalid email format" };
    }
    case "phone": {
      const phone = normalizePhoneValue(trimmed);
      return phone
        ? { normalizedValue: phone, ambiguous: false }
        : { normalizedValue: null, ambiguous: false, explanation: "Invalid phone number format" };
    }
    case "postal_code": {
      const pin = normalizePostalCodeValue(trimmed);
      return pin
        ? { normalizedValue: pin, ambiguous: false }
        : { normalizedValue: null, ambiguous: false, explanation: "Invalid postal code format" };
    }
    case "year": {
      const yr = normalizeYearValue(trimmed);
      return yr
        ? { normalizedValue: yr, ambiguous: false }
        : { normalizedValue: null, ambiguous: false, explanation: "Invalid passing year" };
    }
    case "number": {
      const num = normalizeNumericAmount(trimmed);
      return num
        ? { normalizedValue: num, ambiguous: false }
        : { normalizedValue: null, ambiguous: false, explanation: "Invalid numeric value" };
    }
    case "gender": {
      return { normalizedValue: normalizeGenderValue(trimmed), ambiguous: false };
    }
    default:
      return { normalizedValue: trimmed.replace(/\s+/g, " "), ambiguous: false };
  }
}

/**
 * Validates compatibility between an approved value and target form input control.
 */
export function formatAndValidateForInputControl(
  canonicalKey: CanonicalFieldKey,
  rawApprovedValue: string | number | boolean,
  candidate: FormFieldCandidate
): { ok: true; value: string | number | boolean } | { ok: false; reason: string } {
  const asString = String(rawApprovedValue).trim();
  if (!asString) {
    return { ok: false, reason: "Approved profile value is blank." };
  }

  if (candidate.inputType === "email") {
    const valid = normalizeEmailValue(asString);
    return valid
      ? { ok: true, value: valid }
      : { ok: false, reason: "Approved value is not a valid email for this email input." };
  }

  if (candidate.inputType === "date") {
    const parsed = normalizeDateValue(asString);
    return parsed.isoDate
      ? { ok: true, value: parsed.isoDate }
      : { ok: false, reason: "Approved date could not be converted to YYYY-MM-DD for date input." };
  }

  if (canonicalKey === "date_of_birth" || canonicalKey === "issue_date" || canonicalKey === "expiry_date") {
    const parsed = normalizeDateValue(asString);
    if (parsed.isoDate) {
      return { ok: true, value: formatDateForTargetField(parsed.isoDate, candidate) };
    }
  }

  if (candidate.inputType === "number") {
    const numStr = normalizeNumericAmount(asString);
    if (!numStr) {
      return { ok: false, reason: "Target control expects numeric input only." };
    }
    return { ok: true, value: numStr };
  }

  if (candidate.inputType === "tel") {
    const phone = normalizePhoneValue(asString);
    return phone
      ? { ok: true, value: phone }
      : { ok: false, reason: "Approved value does not match expected phone format." };
  }

  return { ok: true, value: rawApprovedValue };
}

const GENDER_SYNONYMS: Record<string, string[]> = {
  male: ["male", "m", "man", "boy"],
  female: ["female", "f", "woman", "girl"],
  other: ["other", "transgender", "t", "third gender", "non-binary"]
};

/**
 * Matches an approved value against an explicit <select> option list (Section 4.8 & 15.2).
 * Never returns an arbitrary value not present in `options`.
 */
export function matchSelectOption(
  approvedValue: string | number | boolean,
  canonicalKey: CanonicalFieldKey,
  options: SelectOption[]
): { matched: true; option: SelectOption } | { matched: false } {
  if (!options.length) {
    return { matched: false };
  }
  const needle = String(approvedValue).trim().toLowerCase();
  if (!needle) {
    return { matched: false };
  }

  // 1. Exact trimmed case-insensitive match on value or label
  for (const opt of options) {
    const optVal = opt.value.trim().toLowerCase();
    const optLabel = opt.label.trim().toLowerCase();
    if (optVal === needle || optLabel === needle) {
      return { matched: true, option: opt };
    }
  }

  // 2. Unambiguous semantic equivalence for gender only
  if (canonicalKey === "gender") {
    let bucket: string[] | undefined;
    for (const group of Object.values(GENDER_SYNONYMS)) {
      if (group.includes(needle)) {
        bucket = group;
        break;
      }
    }
    if (bucket) {
      const matches = options.filter(
        (opt) =>
          bucket.includes(opt.value.trim().toLowerCase()) ||
          bucket.includes(opt.label.trim().toLowerCase())
      );
      if (matches.length === 1 && matches[0]) {
        return { matched: true, option: matches[0] };
      }
    }
  }

  return { matched: false };
}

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
export function resolveNameComponent(
  targetKey: "full_name" | "first_name" | "middle_name" | "last_name",
  approvedByKey: Map<string, ApprovedProfileValue>
): NameResolutionResult {
  const direct = approvedByKey.get(targetKey);
  if (direct && direct.value !== null && String(direct.value).trim() !== "") {
    return {
      found: true,
      value: String(direct.value).trim(),
      sourceFieldKey: targetKey,
      sourceLabel: direct.sourceLabel ?? "From your General Profile",
      requiresReview: false,
      explanation: "Matched verified profile field."
    };
  }

  if (targetKey === "full_name") {
    return {
      found: false,
      value: null,
      sourceFieldKey: null,
      sourceLabel: null,
      requiresReview: false,
      explanation: "No approved full_name exists in your profile."
    };
  }

  const fullNameRecord = approvedByKey.get("full_name");
  if (!fullNameRecord || fullNameRecord.value === null) {
    return {
      found: false,
      value: null,
      sourceFieldKey: null,
      sourceLabel: null,
      requiresReview: false,
      explanation: `No approved ${targetKey} or full_name exists in your profile.`
    };
  }

  const tokens = String(fullNameRecord.value).trim().split(/\s+/).filter(Boolean);
  if (targetKey === "middle_name") {
    return {
      found: false,
      value: null,
      sourceFieldKey: null,
      sourceLabel: null,
      requiresReview: false,
      explanation:
        "Middle name is not guessed from full_name; confirm middle_name in your profile."
    };
  }

  if (tokens.length === 2) {
    const piece = targetKey === "first_name" ? tokens[0] ?? null : tokens[1] ?? null;
    return {
      found: Boolean(piece),
      value: piece,
      sourceFieldKey: "full_name",
      sourceLabel: fullNameRecord.sourceLabel ?? "Derived from full_name in your General Profile",
      requiresReview: true,
      confidenceCap: 0.84,
      explanation:
        "Tentatively split from two-word full_name; confirm before filling so your full name is preserved accurately."
    };
  }

  return {
    found: false,
    value: null,
    sourceFieldKey: null,
    sourceLabel: null,
    requiresReview: false,
    explanation:
      tokens.length >= 3
        ? "Multi-word full_name cannot be safely split automatically; please confirm first and last name in your profile."
        : "Single-word full_name cannot be split into first and last name automatically."
  };
}
