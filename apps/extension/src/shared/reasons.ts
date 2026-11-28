const REASON_EXPLANATIONS: Record<string, string> = {
  UNAUTHENTICATED: 'Your FormSaathi session is missing or expired. Sign in again to continue.',
  FORBIDDEN: 'You do not have access to this resource.',
  AI_PROVIDER_UNAVAILABLE:
    'The mapping service is temporarily unavailable. You can retry safely or fill manually.',
  INVALID_AI_OUTPUT:
    'The mapping response failed safety validation, so nothing was filled.',
  LOW_CONFIDENCE:
    'The match confidence is too low to autofill safely. Please review or enter manually.',
  NO_MATCHING_PROFILE_VALUE:
    'No verified value in your FormSaathi profile matches this field.',
  FIELD_NOT_EMPTY:
    'This field already contains a value, so FormSaathi left it untouched.',
  OPTION_NOT_MATCHED:
    'None of the dropdown options match your verified value exactly.',
  INVALID_FORMAT:
    'Your stored value does not match the format required by this input.',
  UNSUPPORTED_CONTROL:
    'This control type is excluded from autofill for safety and privacy.',
  PAGE_CONTEXT_UNSUPPORTED:
    'This page or frame cannot be inspected safely by the extension.',
  UNSUPPORTED_PAGE_CONTEXT:
    'This frame or control is cross-origin or restricted and was skipped safely.',
  API_UNAVAILABLE:
    'Could not reach the FormSaathi API. Check your connection and try again.',
  AMBIGUOUS_NAME_SPLIT:
    'Only your full name is stored and splitting it into parts requires your review.',
  FILL_VERIFICATION_FAILED:
    'The page did not keep the inserted value after input/change events fired.',
  FIELD_NOT_FOUND:
    'The field is no longer attached to the page. Refresh the scan and try again.',
};

const CANONICAL_LABELS: Record<string, string> = {
  full_name: 'Full Name',
  first_name: 'First Name',
  middle_name: 'Middle Name',
  last_name: 'Last Name',
  date_of_birth: 'Date of Birth',
  gender: 'Gender',
  email: 'Email',
  phone: 'Phone Number',
  alternate_phone: 'Alternate Phone',
  address_line_1: 'Address Line 1',
  address_line_2: 'Address Line 2',
  locality: 'Locality',
  city: 'City',
  district: 'District',
  state: 'State',
  postal_code: 'Postal Code',
  country: 'Country',
  father_name: "Father's Name",
  mother_name: "Mother's Name",
  spouse_name: "Spouse's Name",
  guardian_name: "Guardian's Name",
  institution_name: 'Institution Name',
  qualification: 'Qualification',
  board_or_university: 'Board / University',
  passing_year: 'Passing Year',
  roll_number: 'Roll Number',
  registration_number: 'Registration Number',
  marks_or_percentage: 'Marks / Percentage',
  certificate_number: 'Certificate Number',
  document_number: 'Document Number',
  issue_date: 'Issue Date',
  expiry_date: 'Expiry Date',
  issuing_authority: 'Issuing Authority',
  application_reference: 'Application Reference',
  annual_income: 'Annual Income',
  income_certificate_number: 'Income Certificate Number',
  bank_account_holder_name: 'Bank Account Holder Name',
};

export function explainReasonCode(
  code: string | null | undefined,
  fallbackMessage?: string | null
): string {
  if (fallbackMessage && fallbackMessage.trim().length > 0) {
    return fallbackMessage.trim();
  }
  if (code && REASON_EXPLANATIONS[code]) {
    return REASON_EXPLANATIONS[code];
  }
  return 'Skipped safely because no verified mapping could be confirmed.';
}

export function formatSourceProvenance(
  sourceFieldKey: string | null | undefined,
  canonicalKey: string | null | undefined
): string {
  const key = sourceFieldKey || canonicalKey;
  if (!key) return 'No verified profile source';
  const friendly = CANONICAL_LABELS[key] ?? key.replace(/_/g, ' ');
  return `From your verified profile: ${friendly}`;
}
