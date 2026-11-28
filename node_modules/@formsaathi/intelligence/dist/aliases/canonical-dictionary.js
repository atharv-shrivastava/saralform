/**
 * Standard HTML autocomplete tokens mapped to canonical FormSaathi field keys.
 */
const AUTOCOMPLETE_TO_CANONICAL = {
    name: "full_name",
    "given-name": "first_name",
    "additional-name": "middle_name",
    "family-name": "last_name",
    bday: "date_of_birth",
    sex: "gender",
    email: "email",
    tel: "phone",
    "tel-national": "phone",
    "street-address": "address_line_1",
    "address-line1": "address_line_1",
    "address-line2": "address_line_2",
    "address-level3": "locality",
    "address-level2": "city",
    "address-level1": "state",
    "postal-code": "postal_code",
    country: "country",
    "country-name": "country"
};
/**
 * Curated canonical label dictionary covering English + Hindi/Indian portal variants.
 * Strictly maps to the single canonical field-key dictionary in @formsaathi/contracts.
 */
export const CANONICAL_ALIASES = {
    full_name: [
        "full name",
        "fullname",
        "applicant name",
        "applicant full name",
        "candidate name",
        "name of candidate",
        "name of applicant",
        "complete name",
        "student name",
        "beneficiary name",
        "name in full",
        "पूरा नाम",
        "आवेदक का नाम",
        "अभ्यर्थी का नाम",
        "नाम"
    ],
    first_name: [
        "first name",
        "firstname",
        "fname",
        "f name",
        "given name",
        "given_name",
        "applicant fname",
        "applicant given name",
        "candidate first name",
        "forename",
        "पहला नाम",
        "प्रथम नाम"
    ],
    middle_name: [
        "middle name",
        "middlename",
        "mname",
        "m name",
        "additional name",
        "मध्य नाम"
    ],
    last_name: [
        "last name",
        "lastname",
        "lname",
        "l name",
        "surname",
        "family name",
        "applicant lname",
        "applicant surname",
        "candidate last name",
        "अंतिम नाम",
        "उपनाम"
    ],
    date_of_birth: [
        "date of birth",
        "dob",
        "birth date",
        "birthdate",
        "applicant dob",
        "candidate dob",
        "date_of_birth",
        "birth_date",
        "जन्म तिथि",
        "जन्म की तारीख"
    ],
    gender: ["gender", "sex", "applicant gender", "लिंग"],
    email: [
        "email",
        "e-mail",
        "email address",
        "e-mail address",
        "email id",
        "mail id",
        "applicant email",
        "contact email",
        "ईमेल",
        "ई-मेल"
    ],
    phone: [
        "phone",
        "phone number",
        "mobile",
        "mobile number",
        "mobile no",
        "contact number",
        "contact no",
        "cell number",
        "telephone",
        "telephone number",
        "primary mobile",
        "मोबाइल नंबर",
        "मोबाइल संख्या",
        "फोन नंबर",
        "संपर्क नंबर"
    ],
    alternate_phone: [
        "alternate phone",
        "alternate mobile",
        "alternative mobile",
        "secondary phone",
        "alt phone",
        "alt mobile",
        "other phone",
        "वैकल्पिक मोबाइल",
        "वैकल्पिक फोन"
    ],
    address_line_1: [
        "address line 1",
        "address 1",
        "street address",
        "house no",
        "house number",
        "flat house",
        "building street",
        "residential address",
        "correspondence address",
        "present address",
        "permanent address",
        "address",
        "पता",
        "पता पंक्ति 1",
        "स्थायी पता",
        "वर्तमान पता"
    ],
    address_line_2: [
        "address line 2",
        "address 2",
        "street line 2",
        "landmark",
        "apartment suite",
        "पता पंक्ति 2"
    ],
    locality: [
        "locality",
        "area",
        "village",
        "town village",
        "ward",
        "mohalla",
        "colonies",
        "tehsil",
        "taluka",
        "post office",
        "मोहल्ला",
        "ग्राम",
        "क्षेत्र"
    ],
    city: ["city", "town", "city town", "municipality", "शहर", "नगर"],
    district: ["district", "dist", "zilla", "जिला"],
    state: ["state", "state ut", "province", "union territory", "राज्य"],
    postal_code: [
        "postal code",
        "pincode",
        "pin code",
        "pin",
        "zip",
        "zip code",
        "postcode",
        "पिन कोड",
        "पिनकोड",
        "डाक कोड"
    ],
    country: ["country", "nation", "country name", "देश"],
    father_name: [
        "father name",
        "father's name",
        "fathers name",
        "name of father",
        "father full name",
        "पिता का नाम",
        "श्री पिता का नाम"
    ],
    mother_name: [
        "mother name",
        "mother's name",
        "mothers name",
        "name of mother",
        "mother full name",
        "माता का नाम"
    ],
    spouse_name: [
        "spouse name",
        "spouse's name",
        "husband name",
        "wife name",
        "husband wife name",
        "पति पत्नी का नाम"
    ],
    guardian_name: [
        "guardian name",
        "guardian's name",
        "name of guardian",
        "local guardian",
        "parent guardian name",
        "अभिभावक का नाम"
    ],
    institution_name: [
        "institution name",
        "school name",
        "college name",
        "institute name",
        "name of institution",
        "school college",
        "संस्थान का नाम",
        "विद्यालय का नाम",
        "महाविद्यालय का नाम"
    ],
    qualification: [
        "qualification",
        "highest qualification",
        "educational qualification",
        "degree",
        "exam passed",
        "class",
        "course",
        "शैक्षणिक योग्यता",
        "योग्यता"
    ],
    board_or_university: [
        "board or university",
        "board university",
        "university",
        "examining board",
        "board name",
        "university name",
        "बोर्ड विश्वविद्यालय"
    ],
    passing_year: [
        "passing year",
        "year of passing",
        "completion year",
        "passout year",
        "उत्तीर्ण वर्ष"
    ],
    roll_number: [
        "roll number",
        "roll no",
        "exam roll number",
        "seat number",
        "रोल नंबर",
        "अनुक्रमांक"
    ],
    registration_number: [
        "registration number",
        "registration no",
        "reg no",
        "enrollment number",
        "enrolment no",
        "पंजीकरण संख्या"
    ],
    marks_or_percentage: [
        "marks or percentage",
        "percentage",
        "marks obtained",
        "cgpa",
        "grade percentage",
        "total marks",
        "प्राप्तांक",
        "प्रतिशत"
    ],
    certificate_number: [
        "certificate number",
        "certificate no",
        "cert no",
        "certificate id",
        "certificate serial no",
        "प्रमाणपत्र संख्या",
        "प्रमाणपत्र क्रमांक"
    ],
    document_number: [
        "document number",
        "document no",
        "doc no",
        "id number",
        "reference id",
        "दस्तावेज संख्या"
    ],
    issue_date: [
        "issue date",
        "date of issue",
        "issued on",
        "जारी करने की तिथि",
        "निर्गम तिथि"
    ],
    expiry_date: [
        "expiry date",
        "date of expiry",
        "valid upto",
        "valid till",
        "validity date",
        "समाप्ति तिथि",
        "वैधता तिथि"
    ],
    issuing_authority: [
        "issuing authority",
        "issued by",
        "issuing office",
        "authority",
        "tehsildar",
        "जारीकर्ता अधिकारी"
    ],
    application_reference: [
        "application reference",
        "application number",
        "application no",
        "acknowledgement number",
        "ack no",
        "आवेदन संख्या"
    ],
    annual_income: [
        "annual income",
        "yearly income",
        "family income",
        "total annual income",
        "gross annual income",
        "वार्षिक आय"
    ],
    income_certificate_number: [
        "income certificate number",
        "income certificate no",
        "income cert no",
        "आय प्रमाणपत्र संख्या"
    ],
    bank_account_holder_name: [
        "bank account holder name",
        "account holder name",
        "name on bank account",
        "beneficiary account name",
        "खाताधारक का नाम"
    ]
};
/**
 * Normalizes a label, name, id, or placeholder into comparable space-separated lowercase tokens.
 */
export function normalizeLabelText(raw) {
    if (!raw)
        return "";
    return raw
        .replace(/([a-z])([A-Z])/g, "$1 $2") // camelCase -> camel Case
        .replace(/[_\-./]+/g, " ")
        .replace(/['’`*():?[\]]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
}
const EXACT_ALIAS_LOOKUP = new Map();
for (const [key, aliases] of Object.entries(CANONICAL_ALIASES)) {
    EXACT_ALIAS_LOOKUP.set(normalizeLabelText(key), key);
    for (const alias of aliases) {
        const normalized = normalizeLabelText(alias);
        if (normalized && !EXACT_ALIAS_LOOKUP.has(normalized)) {
            EXACT_ALIAS_LOOKUP.set(normalized, key);
        }
    }
}
/**
 * Attempts exact/normalized alias resolution against a free-text document or form label.
 */
export function matchLabelByAlias(rawLabel) {
    const normalized = normalizeLabelText(rawLabel);
    if (!normalized)
        return null;
    const exact = EXACT_ALIAS_LOOKUP.get(normalized);
    if (exact) {
        return {
            canonicalKey: exact,
            confidence: 0.96,
            matchSource: "exact_alias",
            matchedHint: normalized
        };
    }
    // Strip common filler prefixes like "enter", "please enter", "your", "applicant"
    const stripped = normalized
        .replace(/^(please\s+)?(enter|select|type|provide|fill|your|the)\s+/g, "")
        .replace(/\s+(here|field|box)$/g, "")
        .trim();
    if (stripped && stripped !== normalized) {
        const strippedMatch = EXACT_ALIAS_LOOKUP.get(stripped);
        if (strippedMatch) {
            return {
                canonicalKey: strippedMatch,
                confidence: 0.93,
                matchSource: "normalized_alias",
                matchedHint: stripped
            };
        }
    }
    return null;
}
/**
 * Resolves a FormFieldCandidate deterministically using autocomplete and attribute aliases.
 */
export function matchCandidateByAlias(field) {
    if (field.autocomplete) {
        const token = field.autocomplete.trim().toLowerCase().split(/\s+/).pop() ?? "";
        const autoMatch = AUTOCOMPLETE_TO_CANONICAL[token];
        if (autoMatch) {
            return {
                canonicalKey: autoMatch,
                confidence: 0.97,
                matchSource: "autocomplete",
                matchedHint: token
            };
        }
    }
    const hintTexts = [
        field.label,
        field.associatedLabel,
        field.name,
        field.id,
        field.placeholder
    ].filter((h) => Boolean(h && h.trim()));
    let best = null;
    for (const hint of hintTexts) {
        const match = matchLabelByAlias(hint);
        if (match && (!best || match.confidence > best.confidence)) {
            best = match;
        }
    }
    // Email/tel HTML inputType boost only when attributes don't point elsewhere (e.g. alternate_phone)
    if (!best && field.inputType === "email") {
        const joined = normalizeLabelText(hintTexts.join(" "));
        if (!joined || joined.includes("mail")) {
            return {
                canonicalKey: "email",
                confidence: 0.92,
                matchSource: "token_alias",
                matchedHint: "inputType=email"
            };
        }
    }
    return best;
}
