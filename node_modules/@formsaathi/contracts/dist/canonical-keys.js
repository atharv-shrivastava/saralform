import { z } from "zod";
export const CANONICAL_FIELD_GROUPS = [
    "Identity",
    "Contact",
    "Address",
    "Family / relationship",
    "Education",
    "Document-specific",
    "Financial / scheme"
];
export const CANONICAL_FIELD_KEYS = [
    // Identity
    "full_name",
    "first_name",
    "middle_name",
    "last_name",
    "date_of_birth",
    "gender",
    // Contact
    "email",
    "phone",
    "alternate_phone",
    // Address
    "address_line_1",
    "address_line_2",
    "locality",
    "city",
    "district",
    "state",
    "postal_code",
    "country",
    // Family / relationship
    "father_name",
    "mother_name",
    "spouse_name",
    "guardian_name",
    // Education
    "institution_name",
    "qualification",
    "board_or_university",
    "passing_year",
    "roll_number",
    "registration_number",
    "marks_or_percentage",
    // Document-specific
    "certificate_number",
    "document_number",
    "issue_date",
    "expiry_date",
    "issuing_authority",
    "application_reference",
    // Financial / scheme
    "annual_income",
    "income_certificate_number",
    "bank_account_holder_name"
];
export const CanonicalFieldKeySchema = z.enum(CANONICAL_FIELD_KEYS);
export const CANONICAL_FIELD_DEFINITIONS = {
    full_name: {
        key: "full_name",
        group: "Identity",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "text",
        description: "Applicant full legal name"
    },
    first_name: {
        key: "first_name",
        group: "Identity",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "text",
        description: "Given or first name"
    },
    middle_name: {
        key: "middle_name",
        group: "Identity",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "text",
        description: "Middle or additional name"
    },
    last_name: {
        key: "last_name",
        group: "Identity",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "text",
        description: "Family name or surname"
    },
    date_of_birth: {
        key: "date_of_birth",
        group: "Identity",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "date",
        description: "Date of birth in ISO YYYY-MM-DD"
    },
    gender: {
        key: "gender",
        group: "Identity",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "gender",
        description: "Gender"
    },
    email: {
        key: "email",
        group: "Contact",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "email",
        description: "Primary email address"
    },
    phone: {
        key: "phone",
        group: "Contact",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "phone",
        description: "Primary mobile/telephone number"
    },
    alternate_phone: {
        key: "alternate_phone",
        group: "Contact",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "phone",
        description: "Secondary contact phone number"
    },
    address_line_1: {
        key: "address_line_1",
        group: "Address",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "text",
        description: "House/building/street address line 1"
    },
    address_line_2: {
        key: "address_line_2",
        group: "Address",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "text",
        description: "Apartment/landmark/street address line 2"
    },
    locality: {
        key: "locality",
        group: "Address",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "text",
        description: "Area, locality, village, or ward"
    },
    city: {
        key: "city",
        group: "Address",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "text",
        description: "City or town"
    },
    district: {
        key: "district",
        group: "Address",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "text",
        description: "District"
    },
    state: {
        key: "state",
        group: "Address",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "text",
        description: "State or union territory"
    },
    postal_code: {
        key: "postal_code",
        group: "Address",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "postal_code",
        description: "PIN code or postal code"
    },
    country: {
        key: "country",
        group: "Address",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "text",
        description: "Country"
    },
    father_name: {
        key: "father_name",
        group: "Family / relationship",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "text",
        description: "Father's full name"
    },
    mother_name: {
        key: "mother_name",
        group: "Family / relationship",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "text",
        description: "Mother's full name"
    },
    spouse_name: {
        key: "spouse_name",
        group: "Family / relationship",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "text",
        description: "Spouse's full name"
    },
    guardian_name: {
        key: "guardian_name",
        group: "Family / relationship",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "text",
        description: "Legal guardian's full name"
    },
    institution_name: {
        key: "institution_name",
        group: "Education",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "text",
        description: "School, college, or institution name"
    },
    qualification: {
        key: "qualification",
        group: "Education",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "text",
        description: "Degree, class, or educational qualification"
    },
    board_or_university: {
        key: "board_or_university",
        group: "Education",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "text",
        description: "Examining board or university name"
    },
    passing_year: {
        key: "passing_year",
        group: "Education",
        defaultScope: "GENERAL_PROFILE",
        valueKind: "year",
        description: "Year of passing"
    },
    roll_number: {
        key: "roll_number",
        group: "Education",
        defaultScope: "DOCUMENT_SPECIFIC",
        valueKind: "text",
        description: "Examination roll number on document"
    },
    registration_number: {
        key: "registration_number",
        group: "Education",
        defaultScope: "DOCUMENT_SPECIFIC",
        valueKind: "text",
        description: "Registration or enrollment number"
    },
    marks_or_percentage: {
        key: "marks_or_percentage",
        group: "Education",
        defaultScope: "DOCUMENT_SPECIFIC",
        valueKind: "text",
        description: "Obtained marks, CGPA, or percentage"
    },
    certificate_number: {
        key: "certificate_number",
        group: "Document-specific",
        defaultScope: "DOCUMENT_SPECIFIC",
        valueKind: "text",
        description: "Certificate serial or reference number"
    },
    document_number: {
        key: "document_number",
        group: "Document-specific",
        defaultScope: "DOCUMENT_SPECIFIC",
        valueKind: "text",
        description: "Unique identifier printed on document"
    },
    issue_date: {
        key: "issue_date",
        group: "Document-specific",
        defaultScope: "DOCUMENT_SPECIFIC",
        valueKind: "date",
        description: "Date document was issued"
    },
    expiry_date: {
        key: "expiry_date",
        group: "Document-specific",
        defaultScope: "DOCUMENT_SPECIFIC",
        valueKind: "date",
        description: "Date document expires or ceases validity"
    },
    issuing_authority: {
        key: "issuing_authority",
        group: "Document-specific",
        defaultScope: "DOCUMENT_SPECIFIC",
        valueKind: "text",
        description: "Office or authority that issued the document"
    },
    application_reference: {
        key: "application_reference",
        group: "Document-specific",
        defaultScope: "DOCUMENT_SPECIFIC",
        valueKind: "text",
        description: "Application or acknowledgement reference ID"
    },
    annual_income: {
        key: "annual_income",
        group: "Financial / scheme",
        defaultScope: "DOCUMENT_SPECIFIC",
        valueKind: "number",
        description: "Reported annual income amount"
    },
    income_certificate_number: {
        key: "income_certificate_number",
        group: "Financial / scheme",
        defaultScope: "DOCUMENT_SPECIFIC",
        valueKind: "text",
        description: "Income certificate number"
    },
    bank_account_holder_name: {
        key: "bank_account_holder_name",
        group: "Financial / scheme",
        defaultScope: "DOCUMENT_SPECIFIC",
        valueKind: "text",
        description: "Account holder name (never bank password/OTP/card data)"
    }
};
export function isCanonicalFieldKey(value) {
    return CANONICAL_FIELD_KEYS.includes(value);
}
