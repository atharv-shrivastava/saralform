import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { registerHooks } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const zodEntry = pathToFileURL(
  path.resolve(__dirname, "../../../frontend/node_modules/zod/index.js")
).href;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "zod") {
      return { url: zodEntry, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const spec = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../spec.json"), "utf8"));
const contracts = await import("../dist/index.js");

test("canonical field keys match frozen spec.json exactly", () => {
  const specKeys = spec.canonicalFields.map((f) => f.key);
  assert.deepEqual([...contracts.CANONICAL_FIELD_KEYS], specKeys);
  assert.equal(new Set(specKeys).size, specKeys.length);
});

test("all PRD Section 12.4 enums match spec.json", () => {
  assert.deepEqual([...contracts.DOCUMENT_STATUSES], spec.enums.DocumentStatus);
  assert.deepEqual([...contracts.VERIFICATION_STATUSES], spec.enums.VerificationStatus);
  assert.deepEqual([...contracts.MAPPING_STATUSES], spec.enums.MappingStatus);
  assert.deepEqual([...contracts.APPLICATION_STATUSES], spec.enums.ApplicationStatus);
  assert.deepEqual([...contracts.ERROR_CODES], spec.enums.ErrorCode);
});

test("FormMappingRequestSchema rejects excluded controls (password, radio, checkbox, file)", () => {
  for (const forbiddenType of ["password", "file", "hidden", "submit", "radio", "checkbox"]) {
    const parsed = contracts.FormMappingRequestSchema.safeParse({
      page: { origin: "https://example.gov.in", title: "Test Form" },
      fields: [
        {
          candidateId: "field-001",
          label: "Forbidden Control",
          name: "secret",
          id: "secret",
          placeholder: null,
          inputType: forbiddenType,
          autocomplete: null,
          required: false,
          associatedLabel: "Forbidden Control",
          sectionHeading: null,
          options: [],
        },
      ],
    });
    assert.equal(parsed.success, false, `Expected ${forbiddenType} to be rejected`);
  }
});

test("FormMappingRequestSchema accepts valid eligible text/select field candidate", () => {
  const parsed = contracts.FormMappingRequestSchema.safeParse({
    page: { origin: "https://example.gov.in", title: "Applicant Details" },
    fields: [
      {
        candidateId: "field-001",
        label: "Applicant Given Name",
        name: "applicant_fname",
        id: "applicantFirstName",
        placeholder: "Enter given name",
        inputType: "text",
        autocomplete: "given-name",
        required: true,
        associatedLabel: "Applicant Given Name",
        sectionHeading: "Personal Details",
        options: [],
      },
    ],
  });
  assert.equal(parsed.success, true);
});
