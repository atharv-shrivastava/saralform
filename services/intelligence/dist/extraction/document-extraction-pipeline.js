import { CANONICAL_FIELD_DEFINITIONS, ExtractionResultSchema } from "@formsaathi/contracts";
import { IntelligenceError } from "../errors.js";
import { defaultPiiSafeLogger } from "../logging/pii-safe-logger.js";
import { parseDocxBuffer } from "../parsers/docx-parser.js";
import { defaultDocumentByteFetcher } from "../parsers/document-fetcher.js";
import { detectAndValidateFileBytes } from "../parsers/mime-detector.js";
import { parsePdfBuffer } from "../parsers/pdf-parser.js";
import { parseTxtBuffer } from "../parsers/txt-parser.js";
import { parseXlsxBuffer } from "../parsers/xlsx-parser.js";
import { inferDetectedLanguage } from "../providers/ai-provider.js";
import { containsPromptInjectionAttempt, detectLanguage, sanitizeUntrustedText } from "../security/sanitization.js";
import { normalizeForCanonicalKey } from "../validators/format-normalizer.js";
import { extractDeterministicFields } from "./deterministic-extractor.js";
function isGroundedInText(candidateRawValue, fullText) {
    if (candidateRawValue === null)
        return true;
    const normSource = fullText.toLowerCase().replace(/\s+/g, " ");
    const normCandidate = candidateRawValue.toLowerCase().replace(/\s+/g, " ").trim();
    if (!normCandidate)
        return true;
    if (normSource.includes(normCandidate))
        return true;
    // Token-level check for minor punctuation differences (e.g. dates/numbers)
    const tokens = normCandidate.split(/[\s,/-]+/).filter((t) => t.length >= 2);
    if (tokens.length === 0)
        return true;
    const matchedTokens = tokens.filter((t) => normSource.includes(t));
    return matchedTokens.length / tokens.length >= 0.7;
}
function mergeCandidates(deterministicFields, aiFields) {
    const merged = new Map();
    const keyFor = (f) => f.canonicalKey
        ? `canon:${f.canonicalKey}:${f.normalizedValue ?? f.rawValue ?? ""}`
        : `custom:${f.rawLabel.toLowerCase()}:${f.rawValue ?? ""}`;
    for (const field of deterministicFields) {
        merged.set(keyFor(field), field);
    }
    for (const aiField of aiFields) {
        const k = keyFor(aiField);
        const existing = merged.get(k);
        if (!existing) {
            merged.set(k, aiField);
        }
        else if (!existing.normalizedValue && aiField.normalizedValue) {
            merged.set(k, aiField);
        }
    }
    return Array.from(merged.values());
}
function attachProfileConflicts(fields, approvedProfile, warnings) {
    const profileByKey = new Map();
    for (const entry of approvedProfile) {
        if (entry.verificationStatus === "USER_VERIFIED" ||
            entry.verificationStatus === "DOCUMENT_VERIFIED") {
            profileByKey.set(entry.canonicalKey, entry);
        }
    }
    let conflictFound = false;
    const updated = fields.map((field) => {
        if (!field.canonicalKey || field.normalizedValue === null)
            return field;
        const existing = profileByKey.get(field.canonicalKey);
        if (!existing || existing.value === null)
            return field;
        const existingNorm = normalizeForCanonicalKey(field.canonicalKey, String(existing.value)).normalizedValue ?? String(existing.value).trim();
        if (existingNorm.toLowerCase() !== field.normalizedValue.trim().toLowerCase()) {
            conflictFound = true;
            return {
                ...field,
                conflictWithProfile: {
                    existingValue: existing.value,
                    sourceLabel: existing.sourceLabel ?? "General Profile",
                    verificationStatus: existing.verificationStatus
                }
            };
        }
        return field;
    });
    if (conflictFound) {
        warnings.push("One or more extracted fields conflict with your verified General Profile; existing profile values were preserved for your review.");
    }
    return updated;
}
export async function runDocumentExtractionPipeline(params) {
    const logger = params.logger ?? defaultPiiSafeLogger;
    const fetcher = params.byteFetcher ?? defaultDocumentByteFetcher;
    const start = Date.now();
    // 1. Fetch bytes cleanly from short-lived private read URL
    const bytes = await fetcher(params.privateReadUrl, params.config.maxFileSizeBytes, params.config.processingTimeoutMs);
    // 2. Validate MIME from bytes (never trust filename extension alone) and check limits
    const signature = await detectAndValidateFileBytes(bytes, params.mimeType, params.config.maxFileSizeBytes);
    const actualMime = signature.detectedMimeType;
    // 3. Parse native text when available; prepare OCR when scanned PDF or image
    let parsedContent = null;
    let requiresOcr = false;
    if (actualMime === "text/plain") {
        parsedContent = parseTxtBuffer(bytes);
    }
    else if (actualMime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
        parsedContent = await parseDocxBuffer(bytes);
    }
    else if (actualMime === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") {
        parsedContent = await parseXlsxBuffer(bytes, {
            maxSheets: params.config.maxXlsxSheets,
            maxCellsPerSheet: params.config.maxXlsxCellsPerSheet
        });
    }
    else if (actualMime === "application/pdf") {
        parsedContent = await parsePdfBuffer(bytes, { maxPages: params.config.maxPdfPages });
        if (!parsedContent.hasSelectableText) {
            requiresOcr = true;
        }
    }
    else {
        // image/jpeg, image/png, image/webp
        requiresOcr = true;
    }
    const warnings = [...(parsedContent?.warnings ?? [])];
    let deterministicFields = parsedContent
        ? extractDeterministicFields(parsedContent)
        : [];
    const aiFields = [];
    let suggestedDocumentType = null;
    let detectedLanguage = parsedContent ? detectLanguage(parsedContent.fullText) : "unknown";
    let usedProvider = "deterministic-parser";
    let usedModel = null;
    let aiFallbackUsed = false;
    let ocrText = "";
    // 4. Invoke Gemini provider for OCR (scanned PDF / image) or structured enrichment (native text)
    if (requiresOcr) {
        if (!params.aiProvider.isConfigured()) {
            const result = {
                documentId: params.documentId,
                status: "FAILED",
                provider: params.aiProvider.providerName,
                model: params.config.geminiModel,
                detectedLanguage: "unknown",
                suggestedDocumentType: null,
                rawTextRef: null,
                checksumSha256: signature.checksumSha256,
                extractedAt: new Date().toISOString(),
                errorCode: "AI_PROVIDER_UNAVAILABLE",
                warnings: [
                    "OCR extraction requires the server AI provider, which is currently unconfigured."
                ],
                fields: []
            };
            return ExtractionResultSchema.parse(result);
        }
        try {
            const aiRes = await params.aiProvider.extractDocumentFields({
                requestId: params.requestId,
                documentId: params.documentId,
                mimeType: actualMime,
                mode: "ocr_multimodal",
                inlineBytes: bytes
            });
            usedProvider = aiRes.provider;
            usedModel = aiRes.model;
            suggestedDocumentType = aiRes.output.suggestedDocumentType;
            ocrText = sanitizeUntrustedText(aiRes.output.ocrText ?? "", 50000);
            detectedLanguage =
                aiRes.output.detectedLanguage !== "unknown"
                    ? aiRes.output.detectedLanguage
                    : inferDetectedLanguage(ocrText);
            warnings.push(...aiRes.output.warnings);
            for (const item of aiRes.output.fields) {
                if (containsPromptInjectionAttempt(item.rawLabel) ||
                    (item.rawValue && containsPromptInjectionAttempt(item.rawValue))) {
                    continue;
                }
                const canonicalKey = item.canonicalKey ?? null;
                const normalized = normalizeForCanonicalKey(canonicalKey, item.rawValue);
                const scope = canonicalKey
                    ? CANONICAL_FIELD_DEFINITIONS[canonicalKey].defaultScope
                    : "DOCUMENT_SPECIFIC";
                aiFields.push({
                    canonicalKey,
                    customFieldKey: canonicalKey
                        ? null
                        : item.rawLabel
                            .toLowerCase()
                            .replace(/[^a-z0-9\u0900-\u097f]+/g, "_")
                            .replace(/^_+|_+$/g, "")
                            .slice(0, 64),
                    rawLabel: sanitizeUntrustedText(item.rawLabel, 200),
                    rawValue: item.rawValue !== null ? sanitizeUntrustedText(item.rawValue, 1000) : null,
                    normalizedValue: normalized.normalizedValue ?? item.normalizedValue,
                    confidence: Number((normalized.ambiguous ? Math.min(item.confidence, 0.78) : item.confidence).toFixed(2)),
                    evidence: {
                        page: item.page ?? (actualMime === "application/pdf" ? 1 : null),
                        sheet: item.sheet ?? null,
                        cell: item.cell ?? null,
                        location: item.location ?? (actualMime === "application/pdf" ? `page:${item.page ?? 1}` : "ocr:image"),
                        snippet: sanitizeUntrustedText(item.evidenceSnippet, 300)
                    },
                    reviewStatus: "PENDING_REVIEW",
                    scope,
                    explanation: item.explanation ?? normalized.explanation ?? null
                });
            }
            if (ocrText.trim() && aiFields.length === 0) {
                deterministicFields = extractDeterministicFields({
                    fullText: ocrText,
                    segments: ocrText
                        .split("\n")
                        .filter(Boolean)
                        .map((line, i) => ({ text: line, location: `ocr:line:${i + 1}`, page: 1 })),
                    hasSelectableText: true,
                    warnings: []
                });
            }
            if (!ocrText.trim() && aiFields.length === 0 && deterministicFields.length === 0) {
                const failedNoText = {
                    documentId: params.documentId,
                    status: "FAILED",
                    provider: usedProvider,
                    model: usedModel,
                    detectedLanguage: "unknown",
                    suggestedDocumentType,
                    rawTextRef: null,
                    checksumSha256: signature.checksumSha256,
                    extractedAt: new Date().toISOString(),
                    errorCode: "EXTRACTION_NO_TEXT",
                    warnings: ["OCR could not detect readable text in this document."],
                    fields: []
                };
                return ExtractionResultSchema.parse(failedNoText);
            }
        }
        catch (err) {
            const code = err instanceof IntelligenceError ? err.code : "AI_PROVIDER_UNAVAILABLE";
            const msg = err instanceof IntelligenceError
                ? err.message
                : "OCR provider temporarily unavailable.";
            const failedResult = {
                documentId: params.documentId,
                status: "FAILED",
                provider: params.aiProvider.providerName,
                model: params.config.geminiModel,
                detectedLanguage: "unknown",
                suggestedDocumentType: null,
                rawTextRef: null,
                checksumSha256: signature.checksumSha256,
                extractedAt: new Date().toISOString(),
                errorCode: code,
                warnings: [msg],
                fields: []
            };
            return ExtractionResultSchema.parse(failedResult);
        }
    }
    else if (parsedContent && !parsedContent.hasSelectableText) {
        const emptyResult = {
            documentId: params.documentId,
            status: "FAILED",
            provider: usedProvider,
            model: null,
            detectedLanguage: "unknown",
            suggestedDocumentType: null,
            rawTextRef: null,
            checksumSha256: signature.checksumSha256,
            extractedAt: new Date().toISOString(),
            errorCode: "EXTRACTION_NO_TEXT",
            warnings: ["No readable text could be extracted from the document."],
            fields: []
        };
        return ExtractionResultSchema.parse(emptyResult);
    }
    else if (parsedContent && params.aiProvider.isConfigured()) {
        try {
            const aiRes = await params.aiProvider.extractDocumentFields({
                requestId: params.requestId,
                documentId: params.documentId,
                mimeType: actualMime,
                mode: "text",
                textSegments: parsedContent.segments.slice(0, 200).map((s) => ({
                    location: s.location,
                    page: s.page,
                    sheet: s.sheet,
                    cell: s.cell,
                    text: s.text
                }))
            });
            usedProvider = `hybrid+${aiRes.provider}`;
            usedModel = aiRes.model;
            suggestedDocumentType = aiRes.output.suggestedDocumentType;
            if (aiRes.output.detectedLanguage !== "unknown") {
                detectedLanguage = aiRes.output.detectedLanguage;
            }
            warnings.push(...aiRes.output.warnings);
            for (const item of aiRes.output.fields) {
                if (containsPromptInjectionAttempt(item.rawLabel) ||
                    (item.rawValue && containsPromptInjectionAttempt(item.rawValue))) {
                    continue;
                }
                // Hallucination guard: reject AI-extracted values not grounded in extracted document text
                if (item.rawValue !== null && !isGroundedInText(item.rawValue, parsedContent.fullText)) {
                    continue;
                }
                const canonicalKey = item.canonicalKey ?? null;
                const normalized = normalizeForCanonicalKey(canonicalKey, item.rawValue);
                const scope = canonicalKey
                    ? CANONICAL_FIELD_DEFINITIONS[canonicalKey].defaultScope
                    : "DOCUMENT_SPECIFIC";
                aiFields.push({
                    canonicalKey,
                    customFieldKey: canonicalKey
                        ? null
                        : item.rawLabel
                            .toLowerCase()
                            .replace(/[^a-z0-9\u0900-\u097f]+/g, "_")
                            .replace(/^_+|_+$/g, "")
                            .slice(0, 64),
                    rawLabel: sanitizeUntrustedText(item.rawLabel, 200),
                    rawValue: item.rawValue !== null ? sanitizeUntrustedText(item.rawValue, 1000) : null,
                    normalizedValue: normalized.normalizedValue ?? item.normalizedValue,
                    confidence: Number((normalized.ambiguous ? Math.min(item.confidence, 0.78) : item.confidence).toFixed(2)),
                    evidence: {
                        page: item.page ?? null,
                        sheet: item.sheet ?? null,
                        cell: item.cell ?? null,
                        location: item.location ?? null,
                        snippet: sanitizeUntrustedText(item.evidenceSnippet, 300)
                    },
                    reviewStatus: "PENDING_REVIEW",
                    scope,
                    explanation: item.explanation ?? normalized.explanation ?? null
                });
            }
        }
        catch {
            // Section 8.3 & 10.3: deterministic fallback keeps document extraction working during AI outages
            aiFallbackUsed = true;
            warnings.push("AI enrichment unavailable; extracted structured candidates using deterministic document parser.");
        }
    }
    let mergedFields = mergeCandidates(deterministicFields, aiFields);
    // Flag mixed-language documents for careful human review (Section 15.1)
    if (detectedLanguage === "en-hi") {
        warnings.push("Mixed Hindi and English text detected; verify extracted values carefully.");
    }
    // Compare against existing verified General Profile values (never overwrite automatically)
    if (params.profileReader && mergedFields.length > 0) {
        try {
            const approved = await params.profileReader.getApprovedValues(params.userId);
            mergedFields = attachProfileConflicts(mergedFields, approved, warnings);
        }
        catch {
            warnings.push("Could not compare extracted fields with General Profile for conflict check.");
        }
    }
    const hasUnreadableOrLowConf = mergedFields.some((f) => f.normalizedValue === null || f.confidence < params.config.reviewConfidenceThreshold);
    const hasConflicts = mergedFields.some((f) => Boolean(f.conflictWithProfile));
    let status = "REVIEW_REQUIRED";
    if (mergedFields.length === 0 && !parsedContent?.fullText && !ocrText) {
        status = "FAILED";
    }
    else if (aiFallbackUsed || hasUnreadableOrLowConf || warnings.some((w) => w.includes("formula"))) {
        status = "PARTIALLY_EXTRACTED";
    }
    else if (hasConflicts || detectedLanguage === "en-hi" || mergedFields.length > 0) {
        // Extracted document fields always await user review/approval before profile promotion
        status = "REVIEW_REQUIRED";
    }
    else {
        status = "COMPLETED";
    }
    const result = {
        documentId: params.documentId,
        status,
        provider: usedProvider,
        model: usedModel,
        detectedLanguage,
        suggestedDocumentType,
        rawTextRef: `doc:${params.documentId}:sha256:${signature.checksumSha256.slice(0, 12)}`,
        checksumSha256: signature.checksumSha256,
        extractedAt: new Date().toISOString(),
        errorCode: status === "FAILED" ? "EXTRACTION_NO_TEXT" : null,
        warnings,
        fields: mergedFields
    };
    logger.info({
        requestId: params.requestId,
        event: "intelligence.document_extract.completed",
        provider: usedProvider,
        model: usedModel,
        status,
        errorCode: result.errorCode,
        latencyMs: Date.now() - start,
        count: mergedFields.length
    });
    return ExtractionResultSchema.parse(result);
}
