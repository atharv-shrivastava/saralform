import type { CanonicalFieldGroup, CanonicalFieldKey } from "./canonical-keys.js";
import type { FieldScope } from "./enums.js";

/** Canonical catalog metadata consumed by the core web application and document review UI. */
export interface CanonicalFieldCatalogItem {
  key: CanonicalFieldKey;
  group: CanonicalFieldGroup;
  label: string;
  valueType: "string" | "date" | "email" | "tel";
  defaultScope: FieldScope;
  aliases: readonly string[];
}

export const CANONICAL_FIELDS: readonly CanonicalFieldCatalogItem[] = [
  {
    "key": "full_name",
    "group": "Identity",
    "label": "Full Name",
    "valueType": "string",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "name",
      "applicant name",
      "candidate name",
      "name as per certificate"
    ]
  },
  {
    "key": "first_name",
    "group": "Identity",
    "label": "First Name",
    "valueType": "string",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "given name",
      "fname",
      "applicant_fname"
    ]
  },
  {
    "key": "middle_name",
    "group": "Identity",
    "label": "Middle Name",
    "valueType": "string",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "mname"
    ]
  },
  {
    "key": "last_name",
    "group": "Identity",
    "label": "Last Name",
    "valueType": "string",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "surname",
      "family name",
      "lname"
    ]
  },
  {
    "key": "date_of_birth",
    "group": "Identity",
    "label": "Date of Birth",
    "valueType": "date",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "dob",
      "birth date",
      "janam tithi"
    ]
  },
  {
    "key": "gender",
    "group": "Identity",
    "label": "Gender",
    "valueType": "string",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "sex"
    ]
  },
  {
    "key": "email",
    "group": "Contact",
    "label": "Email Address",
    "valueType": "email",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "email id",
      "e-mail",
      "mail"
    ]
  },
  {
    "key": "phone",
    "group": "Contact",
    "label": "Phone Number",
    "valueType": "tel",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "mobile",
      "mobile number",
      "contact number",
      "phone number"
    ]
  },
  {
    "key": "alternate_phone",
    "group": "Contact",
    "label": "Alternate Phone",
    "valueType": "tel",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "secondary phone",
      "alt mobile"
    ]
  },
  {
    "key": "address_line_1",
    "group": "Address",
    "label": "Address Line 1",
    "valueType": "string",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "house no",
      "street address",
      "residential address",
      "address"
    ]
  },
  {
    "key": "address_line_2",
    "group": "Address",
    "label": "Address Line 2",
    "valueType": "string",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "landmark",
      "apartment",
      "suite"
    ]
  },
  {
    "key": "locality",
    "group": "Address",
    "label": "Locality / Area",
    "valueType": "string",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "village",
      "ward",
      "sector",
      "colony"
    ]
  },
  {
    "key": "city",
    "group": "Address",
    "label": "City / Town",
    "valueType": "string",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "town",
      "tehsil"
    ]
  },
  {
    "key": "district",
    "group": "Address",
    "label": "District",
    "valueType": "string",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "zila",
      "jila"
    ]
  },
  {
    "key": "state",
    "group": "Address",
    "label": "State / UT",
    "valueType": "string",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "province",
      "rajya"
    ]
  },
  {
    "key": "postal_code",
    "group": "Address",
    "label": "Postal Code / PIN",
    "valueType": "string",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "pin",
      "pincode",
      "zip",
      "zip code"
    ]
  },
  {
    "key": "country",
    "group": "Address",
    "label": "Country",
    "valueType": "string",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "nation"
    ]
  },
  {
    "key": "father_name",
    "group": "Family / relationship",
    "label": "Father's Name",
    "valueType": "string",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "father name",
      "s/o",
      "d/o",
      "pita ka naam"
    ]
  },
  {
    "key": "mother_name",
    "group": "Family / relationship",
    "label": "Mother's Name",
    "valueType": "string",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "mother name",
      "mata ka naam"
    ]
  },
  {
    "key": "spouse_name",
    "group": "Family / relationship",
    "label": "Spouse's Name",
    "valueType": "string",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "husband name",
      "wife name",
      "w/o"
    ]
  },
  {
    "key": "guardian_name",
    "group": "Family / relationship",
    "label": "Guardian's Name",
    "valueType": "string",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "legal guardian",
      "c/o"
    ]
  },
  {
    "key": "institution_name",
    "group": "Education",
    "label": "Institution / School / College",
    "valueType": "string",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "school name",
      "college name",
      "institute"
    ]
  },
  {
    "key": "qualification",
    "group": "Education",
    "label": "Qualification / Degree",
    "valueType": "string",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "course",
      "degree",
      "class",
      "exam passed"
    ]
  },
  {
    "key": "board_or_university",
    "group": "Education",
    "label": "Board / University",
    "valueType": "string",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "board",
      "university"
    ]
  },
  {
    "key": "passing_year",
    "group": "Education",
    "label": "Passing Year",
    "valueType": "string",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "year of passing",
      "completion year"
    ]
  },
  {
    "key": "roll_number",
    "group": "Education",
    "label": "Roll Number",
    "valueType": "string",
    "defaultScope": "DOCUMENT_SPECIFIC",
    "aliases": [
      "roll no",
      "seat number"
    ]
  },
  {
    "key": "registration_number",
    "group": "Education",
    "label": "Registration Number",
    "valueType": "string",
    "defaultScope": "DOCUMENT_SPECIFIC",
    "aliases": [
      "reg no",
      "enrolment number"
    ]
  },
  {
    "key": "marks_or_percentage",
    "group": "Education",
    "label": "Marks / Percentage / CGPA",
    "valueType": "string",
    "defaultScope": "DOCUMENT_SPECIFIC",
    "aliases": [
      "percentage",
      "cgpa",
      "grade",
      "marks obtained"
    ]
  },
  {
    "key": "certificate_number",
    "group": "Document-specific",
    "label": "Certificate Number",
    "valueType": "string",
    "defaultScope": "DOCUMENT_SPECIFIC",
    "aliases": [
      "cert no",
      "certificate id"
    ]
  },
  {
    "key": "document_number",
    "group": "Document-specific",
    "label": "Document Number",
    "valueType": "string",
    "defaultScope": "DOCUMENT_SPECIFIC",
    "aliases": [
      "doc no",
      "id number",
      "reference number"
    ]
  },
  {
    "key": "issue_date",
    "group": "Document-specific",
    "label": "Issue Date",
    "valueType": "date",
    "defaultScope": "DOCUMENT_SPECIFIC",
    "aliases": [
      "date of issue",
      "issued on"
    ]
  },
  {
    "key": "expiry_date",
    "group": "Document-specific",
    "label": "Expiry Date",
    "valueType": "date",
    "defaultScope": "DOCUMENT_SPECIFIC",
    "aliases": [
      "valid till",
      "valid upto",
      "validity"
    ]
  },
  {
    "key": "issuing_authority",
    "group": "Document-specific",
    "label": "Issuing Authority",
    "valueType": "string",
    "defaultScope": "DOCUMENT_SPECIFIC",
    "aliases": [
      "issued by",
      "issuing office",
      "authority"
    ]
  },
  {
    "key": "application_reference",
    "group": "Document-specific",
    "label": "Application Reference",
    "valueType": "string",
    "defaultScope": "DOCUMENT_SPECIFIC",
    "aliases": [
      "application no",
      "ack number",
      "acknowledgement no"
    ]
  },
  {
    "key": "annual_income",
    "group": "Financial / scheme",
    "label": "Annual Income",
    "valueType": "string",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "family income",
      "yearly income",
      "income"
    ]
  },
  {
    "key": "income_certificate_number",
    "group": "Financial / scheme",
    "label": "Income Certificate Number",
    "valueType": "string",
    "defaultScope": "DOCUMENT_SPECIFIC",
    "aliases": [
      "income cert no"
    ]
  },
  {
    "key": "bank_account_holder_name",
    "group": "Financial / scheme",
    "label": "Bank Account Holder Name",
    "valueType": "string",
    "defaultScope": "GENERAL_PROFILE",
    "aliases": [
      "account holder",
      "beneficiary name"
    ]
  }
];
