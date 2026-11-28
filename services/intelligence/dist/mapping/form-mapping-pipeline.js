import { CANONICAL_FIELD_DEFINITIONS, CANONICAL_FIELD_KEYS, isCanonicalFieldKey } from "@formsaathi/contracts";
import { matchCandidateByAlias } from "../aliases/canonical-dictionary.js";
import { IntelligenceError } from "../errors.js";
import { defaultPiiSafeLogger } from "../logging/pii-safe-logger.js";
import { retrieveCuratedExamples } from "../rag/curated-examples.js";
import { containsPromptInjectionAttempt, sanitizeUntrustedText } from "../security/sanitization.js";
import { formatAndValidateForInputControl, matchSelectOption, resolveNameComponent } from "../validators/format-normalizer.js";
import { DISALLOWED_CONTROL_TYPES } from "@formsaathi/contracts";
const SENSITIVE_OR_EXCLUDED_PATTERNS = [
    /\b(password|passcode|passphrase|pwd)\b/i,
    /\b(otp|one[\s-]?time[\s-]?password|verification[\s-]?code)\b/i,
    /\b(captcha|recaptcha|turnstile)\b/i,
    /\b(cvv|cvc|card[\s-]?number|credit[\s-]?card|debit[\s-]?card|expiry[\s-]?cvv|atm[\s-]?pin|mpin|tpin|upi[\s-]?pin|netbanking)\b/i,
    /\b(e[\s-]?sign|digital[\s-]?signature|declaration|i[\s-]?agree|terms[\s-]?(and|&)[\s-]?conditions)\b/i
];
const OPEN_ENDED_FEEDBACK_PATTERNS = [
    /\b(feedback|complaint|complaints|comment|comments|suggestion|suggestions|review|remarks|grievance|essay|cover[\s-]?letter|statement[\s-]?of[\s-]?purpose|describe|explanation|query)\b/i,
    /\b(message)\b/i
];
const ADDRESS_HINT_PATTERN = /\b(address|street|residential|correspondence|permanent|mailing|postal|location|पता)\b/i;
function getCombinedLabelHints(field) {
    return [
        field.label,
        field.associatedLabel,
        field.placeholder,
        field.name,
        field.id,
        field.sectionHeading,
        field.nearbyContext
    ]
        .filter((v) => Boolean(v && v.trim()))
        .join(" ");
}
function getPrimaryLabel(field) {
    return (sanitizeUntrustedText(field.label ?? field.associatedLabel ?? field.placeholder ?? field.name ?? field.id ?? "", 250));
}
function isUnsupportedOrExcludedField(field) {
    const typeLower = field.inputType.trim().toLowerCase();
    if (DISALLOWED_CONTROL_TYPES.includes(typeLower)) {
        return {
            excluded: true,
            reason: `Control type '${typeLower}' is intentionally excluded from autofill.`
        };
    }
    const combinedHints = sanitizeUntrustedText(getCombinedLabelHints(field), 500);
    for (const re of SENSITIVE_OR_EXCLUDED_PATTERNS) {
        if (re.test(combinedHints)) {
            return {
                excluded: true,
                reason: "Sensitive credential, CAPTCHA, OTP, payment, or declaration field is excluded."
            };
        }
    }
    // Open-ended feedback/comment fields are excluded regardless of inputType
    for (const re of OPEN_ENDED_FEEDBACK_PATTERNS) {
        if (re.test(combinedHints)) {
            return {
                excluded: true,
                reason: "Open-ended feedback, comment, or message field is excluded from autofill."
            };
        }
    }
    if (typeLower === "textarea") {
        if (!ADDRESS_HINT_PATTERN.test(combinedHints)) {
            return {
                excluded: true,
                reason: "Generic textarea without explicit address context is excluded from autofill."
            };
        }
    }
    return { excluded: false };
}
function buildAvailableKeySummaries(approvedByKey, conflictKeys) {
    const summaries = [];
    for (const [key, record] of approvedByKey.entries()) {
        if (!isCanonicalFieldKey(key) || record.value === null)
            continue;
        const def = CANONICAL_FIELD_DEFINITIONS[key];
        const valueType = typeof record.value === "number"
            ? "number"
            : typeof record.value === "boolean"
                ? "boolean"
                : "string";
        summaries.push({
            canonicalKey: key,
            valueType,
            hasConflict: conflictKeys.has(key) || Boolean(record.hasConflict),
            valueShape: `${def.valueKind}:${String(record.value).length > 0 ? "present" : "empty"}`
        });
    }
    return summaries;
}
function composeApprovedAddress(approvedByKey, conflictKeys) {
    const partsOrder = [
        "address_line_1",
        "address_line_2",
        "locality",
        "city",
        "district",
        "state",
        "postal_code"
    ];
    const segments = [];
    let hasConflict = false;
    let sourceLabel = null;
    for (const key of partsOrder) {
        const rec = approvedByKey.get(key);
        if (!rec || rec.value === null)
            continue;
        const str = String(rec.value).trim();
        if (!str)
            continue;
        if (conflictKeys.has(key) || rec.hasConflict) {
            hasConflict = true;
        }
        if (!sourceLabel && rec.sourceLabel) {
            sourceLabel = rec.sourceLabel;
        }
        segments.push(str);
    }
    if (segments.length === 0) {
        return {
            found: false,
            value: null,
            sourceFieldKey: null,
            sourceLabel: null,
            hasConflict: false
        };
    }
    return {
        found: true,
        value: segments.join(", "),
        sourceFieldKey: "address_line_1",
        sourceLabel: sourceLabel ?? "From your General Profile",
        hasConflict
    };
}
export async function runFormMappingPipeline(params) {
    const logger = params.logger ?? defaultPiiSafeLogger;
    const start = Date.now();
    // Index only verified profile values and detect conflicts if duplicate conflicting keys exist
    const approvedByKey = new Map();
    const conflictKeys = new Set();
    for (const entry of params.approvedValues) {
        if (entry.verificationStatus !== "USER_VERIFIED" &&
            entry.verificationStatus !== "DOCUMENT_VERIFIED") {
            continue;
        }
        if (entry.value === null || String(entry.value).trim() === "") {
            continue;
        }
        if (entry.hasConflict || (entry.conflictingValues && entry.conflictingValues.length > 1)) {
            conflictKeys.add(entry.canonicalKey);
        }
        const existing = approvedByKey.get(entry.canonicalKey);
        if (!existing) {
            approvedByKey.set(entry.canonicalKey, entry);
        }
        else {
            // Precedence rule 6.4: USER_VERIFIED beats DOCUMENT_VERIFIED; conflicting values flagged
            const valA = String(existing.value).trim();
            const valB = String(entry.value).trim();
            if (valA !== valB) {
                conflictKeys.add(entry.canonicalKey);
            }
            if (existing.verificationStatus !== "USER_VERIFIED" &&
                entry.verificationStatus === "USER_VERIFIED") {
                approvedByKey.set(entry.canonicalKey, entry);
            }
        }
    }
    const finalMappings = new Map();
    const drafts = new Map();
    const aiBatch = [];
    for (const candidate of params.fields) {
        // 1. Pre-check: non-empty target field
        if (candidate.isEmpty === false || candidate.hasValue === true) {
            finalMappings.set(candidate.candidateId, {
                candidateId: candidate.candidateId,
                canonicalKey: null,
                sourceFieldKey: null,
                sourceLabel: null,
                value: null,
                confidence: 1,
                status: "SKIPPED",
                reasonCode: "FIELD_NOT_EMPTY",
                reason: "Field already contains user-entered input; FormSaathi will not overwrite it."
            });
            continue;
        }
        // 2. Pre-check: excluded / unsupported control types & sensitive labels
        const exclusion = isUnsupportedOrExcludedField(candidate);
        if (exclusion.excluded) {
            finalMappings.set(candidate.candidateId, {
                candidateId: candidate.candidateId,
                canonicalKey: null,
                sourceFieldKey: null,
                sourceLabel: null,
                value: null,
                confidence: 1,
                status: "SKIPPED",
                reasonCode: "UNSUPPORTED_CONTROL",
                reason: exclusion.reason
            });
            continue;
        }
        // 3. Check for prompt injection inside candidate metadata (never obey embedded instructions)
        const injectedHints = containsPromptInjectionAttempt(getCombinedLabelHints(candidate));
        const primaryLabel = getPrimaryLabel(candidate);
        const ragHints = primaryLabel ? retrieveCuratedExamples(primaryLabel, 3, 0.3) : [];
        const topRag = ragHints[0];
        // Special check: if curated RAG catches a scope/certificate wording ambiguity (e.g. "as per certificate", "C/O", "Permanent Address")
        if (topRag && topRag.similarity >= 0.55 && topRag.example.requiresReview && topRag.example.canonicalKey) {
            drafts.set(candidate.candidateId, {
                canonicalKey: topRag.example.canonicalKey,
                confidence: injectedHints
                    ? Math.min(0.75, topRag.example.confidenceHint)
                    : Math.min(0.88, topRag.example.confidenceHint),
                requiresReview: true,
                reviewReason: injectedHints
                    ? "Unusual instruction-like text detected in field label; verify before filling."
                    : topRag.example.reviewReason,
                ragHints,
                source: "rag"
            });
            continue;
        }
        // 4. Deterministic canonical dictionary / autocomplete match
        const aliasMatch = matchCandidateByAlias(candidate);
        if (aliasMatch) {
            drafts.set(candidate.candidateId, {
                canonicalKey: aliasMatch.canonicalKey,
                confidence: injectedHints ? Math.min(aliasMatch.confidence, 0.78) : aliasMatch.confidence,
                requiresReview: injectedHints,
                reviewReason: injectedHints
                    ? "Unusual instruction-like text detected in field label; verify before filling."
                    : undefined,
                ragHints,
                source: "deterministic"
            });
            continue;
        }
        // 5. Curated RAG high-similarity deterministic hint
        if (topRag && topRag.similarity >= 0.65 && topRag.example.canonicalKey) {
            drafts.set(candidate.candidateId, {
                canonicalKey: topRag.example.canonicalKey,
                confidence: injectedHints
                    ? Math.min(topRag.example.confidenceHint, 0.78)
                    : topRag.example.confidenceHint,
                requiresReview: topRag.example.requiresReview || injectedHints,
                reviewReason: injectedHints
                    ? "Unusual instruction-like text detected in field label; verify before filling."
                    : topRag.example.reviewReason,
                ragHints,
                source: "rag"
            });
            continue;
        }
        // 6. Queue for batched semantic Gemini call
        aiBatch.push({ candidate, ragHints });
    }
    // Layer 4: Batched Gemini call for unresolved eligible fields ONLY when user has approved values
    if (aiBatch.length > 0 && approvedByKey.size > 0) {
        const availableKeys = buildAvailableKeySummaries(approvedByKey, conflictKeys);
        if (params.aiProvider.isConfigured()) {
            const aiRes = await params.aiProvider.mapFormFields({
                requestId: params.requestId,
                pageOrigin: params.page?.origin ?? "https://unknown.invalid",
                pageTitle: params.page?.title ?? null,
                availableKeys,
                fields: aiBatch
            });
            const aiMapById = new Map(aiRes.output.mappings.map((m) => [m.candidateId, m]));
            for (const { candidate, ragHints } of aiBatch) {
                const aiPick = aiMapById.get(candidate.candidateId);
                if (!aiPick || !aiPick.canonicalKey) {
                    drafts.set(candidate.candidateId, {
                        canonicalKey: null,
                        confidence: aiPick?.confidence ?? 0,
                        requiresReview: false,
                        reviewReason: aiPick?.reason,
                        ragHints,
                        source: "unresolved"
                    });
                    continue;
                }
                // Security check: if candidate metadata itself attempted prompt injection, require manual review or reject low confidence
                const injected = containsPromptInjectionAttempt(getCombinedLabelHints(candidate));
                drafts.set(candidate.candidateId, {
                    canonicalKey: aiPick.canonicalKey,
                    confidence: injected ? Math.min(aiPick.confidence, 0.72) : aiPick.confidence,
                    requiresReview: Boolean(aiPick.requiresReview) || injected,
                    reviewReason: injected
                        ? "Unusual instruction-like text detected in field label; verify before filling."
                        : aiPick.reason,
                    ragHints,
                    source: "ai"
                });
            }
        }
        else {
            // Provider not configured -> fall back cleanly without failing deterministic fields
            for (const { candidate, ragHints } of aiBatch) {
                drafts.set(candidate.candidateId, {
                    canonicalKey: null,
                    confidence: 0,
                    requiresReview: false,
                    reviewReason: "Field label did not match known aliases and AI mapping provider is not configured.",
                    ragHints,
                    source: "unresolved"
                });
            }
        }
    }
    else {
        for (const { candidate, ragHints } of aiBatch) {
            drafts.set(candidate.candidateId, {
                canonicalKey: null,
                confidence: 0,
                requiresReview: false,
                ragHints,
                source: "unresolved"
            });
        }
    }
    // Layer 5: Authoritative Backend Validator & Confidence Policy Enforcement
    for (const candidate of params.fields) {
        if (finalMappings.has(candidate.candidateId))
            continue;
        const draft = drafts.get(candidate.candidateId);
        if (!draft || !draft.canonicalKey || !CANONICAL_FIELD_KEYS.includes(draft.canonicalKey)) {
            finalMappings.set(candidate.candidateId, {
                candidateId: candidate.candidateId,
                canonicalKey: null,
                sourceFieldKey: null,
                sourceLabel: null,
                value: null,
                confidence: draft?.confidence ?? 0,
                status: "SKIPPED",
                reasonCode: "NO_MATCHING_PROFILE_VALUE",
                reason: draft?.reviewReason ??
                    "No confident canonical mapping found for this field in your approved profile."
            });
            continue;
        }
        const canonicalKey = draft.canonicalKey;
        // 5a. Conflict check (Section 4.10, 6.4, 8.3): never auto-fill or overwrite conflicting values
        if (conflictKeys.has(canonicalKey)) {
            finalMappings.set(candidate.candidateId, {
                candidateId: candidate.candidateId,
                canonicalKey,
                sourceFieldKey: canonicalKey,
                sourceLabel: null,
                value: null,
                confidence: draft.confidence,
                status: "SKIPPED",
                reasonCode: "LOW_CONFIDENCE",
                reason: `Conflicting approved values exist for '${canonicalKey}'; resolve the conflict in FormSaathi before filling.`
            });
            continue;
        }
        // 5b. Resolve authoritative approved value (never accept AI-generated values!)
        let resolvedValue = null;
        let sourceFieldKey = canonicalKey;
        let sourceLabel = null;
        let requiresReview = draft.requiresReview;
        let confidence = draft.confidence;
        let explanation = draft.reviewReason ?? "Matched verified profile field.";
        if (canonicalKey === "full_name" ||
            canonicalKey === "first_name" ||
            canonicalKey === "middle_name" ||
            canonicalKey === "last_name") {
            const nameRes = resolveNameComponent(canonicalKey, approvedByKey);
            if (!nameRes.found || nameRes.value === null) {
                finalMappings.set(candidate.candidateId, {
                    candidateId: candidate.candidateId,
                    canonicalKey,
                    sourceFieldKey: null,
                    sourceLabel: null,
                    value: null,
                    confidence: 0,
                    status: "SKIPPED",
                    reasonCode: "NO_MATCHING_PROFILE_VALUE",
                    reason: nameRes.explanation
                });
                continue;
            }
            resolvedValue = nameRes.value;
            sourceFieldKey = nameRes.sourceFieldKey ?? canonicalKey;
            sourceLabel = nameRes.sourceLabel;
            if (nameRes.requiresReview) {
                requiresReview = true;
                confidence = Math.min(confidence, nameRes.confidenceCap ?? 0.84);
                explanation = nameRes.explanation;
            }
        }
        else if (canonicalKey === "address_line_1" && candidate.inputType === "textarea") {
            const addr = composeApprovedAddress(approvedByKey, conflictKeys);
            if (!addr.found || addr.value === null) {
                finalMappings.set(candidate.candidateId, {
                    candidateId: candidate.candidateId,
                    canonicalKey,
                    sourceFieldKey: null,
                    sourceLabel: null,
                    value: null,
                    confidence: 0,
                    status: "SKIPPED",
                    reasonCode: "NO_MATCHING_PROFILE_VALUE",
                    reason: "No approved address fields exist in your profile."
                });
                continue;
            }
            if (addr.hasConflict) {
                finalMappings.set(candidate.candidateId, {
                    candidateId: candidate.candidateId,
                    canonicalKey,
                    sourceFieldKey: addr.sourceFieldKey,
                    sourceLabel: null,
                    value: null,
                    confidence: draft.confidence,
                    status: "SKIPPED",
                    reasonCode: "LOW_CONFIDENCE",
                    reason: "Conflicting address values exist in your profile; resolve the conflict before filling."
                });
                continue;
            }
            resolvedValue = addr.value;
            sourceFieldKey = addr.sourceFieldKey ?? canonicalKey;
            sourceLabel = addr.sourceLabel;
        }
        else {
            const approved = approvedByKey.get(canonicalKey);
            if (!approved || approved.value === null) {
                finalMappings.set(candidate.candidateId, {
                    candidateId: candidate.candidateId,
                    canonicalKey,
                    sourceFieldKey: null,
                    sourceLabel: null,
                    value: null,
                    confidence: 0,
                    status: "SKIPPED",
                    reasonCode: "NO_MATCHING_PROFILE_VALUE",
                    reason: `No approved value for '${canonicalKey}' in your profile.`
                });
                continue;
            }
            resolvedValue = approved.value;
            sourceLabel =
                approved.sourceLabel ??
                    (approved.verificationStatus === "USER_VERIFIED"
                        ? "From your General Profile"
                        : "From your verified document");
        }
        if (resolvedValue === null) {
            finalMappings.set(candidate.candidateId, {
                candidateId: candidate.candidateId,
                canonicalKey,
                sourceFieldKey: null,
                sourceLabel: null,
                value: null,
                confidence: 0,
                status: "SKIPPED",
                reasonCode: "NO_MATCHING_PROFILE_VALUE",
                reason: `No approved value for '${canonicalKey}' in your profile.`
            });
            continue;
        }
        // 5c. Select option exactness validation (Section 4.8 & 15.2)
        if (candidate.inputType === "select") {
            const selMatch = matchSelectOption(resolvedValue, canonicalKey, candidate.options);
            if (!selMatch.matched) {
                finalMappings.set(candidate.candidateId, {
                    candidateId: candidate.candidateId,
                    canonicalKey,
                    sourceFieldKey,
                    sourceLabel,
                    value: null,
                    confidence,
                    status: "SKIPPED",
                    reasonCode: "OPTION_NOT_MATCHED",
                    reason: "No option in this dropdown exactly matches your approved profile value; left unchanged."
                });
                continue;
            }
            resolvedValue = selMatch.option.value;
        }
        else {
            // 5d. Input type & format compatibility check
            const formatted = formatAndValidateForInputControl(canonicalKey, resolvedValue, candidate);
            if (!formatted.ok) {
                finalMappings.set(candidate.candidateId, {
                    candidateId: candidate.candidateId,
                    canonicalKey,
                    sourceFieldKey,
                    sourceLabel,
                    value: null,
                    confidence,
                    status: "SKIPPED",
                    reasonCode: "INVALID_FORMAT",
                    reason: formatted.reason
                });
                continue;
            }
            resolvedValue = formatted.value;
        }
        // 5e. Server-side confidence threshold enforcement (Section 8.3)
        if (confidence < params.config.reviewConfidenceThreshold) {
            finalMappings.set(candidate.candidateId, {
                candidateId: candidate.candidateId,
                canonicalKey,
                sourceFieldKey,
                sourceLabel,
                value: null,
                confidence: Number(confidence.toFixed(2)),
                status: "SKIPPED",
                reasonCode: "LOW_CONFIDENCE",
                reason: `Mapping confidence (${confidence.toFixed(2)}) is below the minimum threshold.`
            });
            continue;
        }
        if (requiresReview || confidence < params.config.readyConfidenceThreshold) {
            const cappedConfidence = requiresReview
                ? Math.min(confidence, params.config.readyConfidenceThreshold - 0.02)
                : confidence;
            finalMappings.set(candidate.candidateId, {
                candidateId: candidate.candidateId,
                canonicalKey,
                sourceFieldKey,
                sourceLabel,
                value: resolvedValue,
                confidence: Number(cappedConfidence.toFixed(2)),
                status: "REVIEW",
                reasonCode: confidence < params.config.readyConfidenceThreshold ? "LOW_CONFIDENCE" : null,
                reason: explanation
            });
            continue;
        }
        finalMappings.set(candidate.candidateId, {
            candidateId: candidate.candidateId,
            canonicalKey,
            sourceFieldKey,
            sourceLabel,
            value: resolvedValue,
            confidence: Number(confidence.toFixed(2)),
            status: "READY",
            reasonCode: null,
            reason: explanation
        });
    }
    // Preserve exact input order without omitting any candidate
    const orderedMappings = params.fields.map((f) => {
        const item = finalMappings.get(f.candidateId);
        if (!item) {
            throw new IntelligenceError({
                code: "VALIDATION_ERROR",
                message: `Internal mapping invariant failed for candidate '${f.candidateId}'.`
            });
        }
        return item;
    });
    const readyCount = orderedMappings.filter((m) => m.status === "READY").length;
    const reviewCount = orderedMappings.filter((m) => m.status === "REVIEW").length;
    const skippedCount = orderedMappings.filter((m) => m.status === "SKIPPED").length;
    logger.info({
        requestId: params.requestId,
        event: "intelligence.form_map.completed",
        status: "ok",
        latencyMs: Date.now() - start,
        count: orderedMappings.length,
        readyCount,
        reviewCount,
        skippedCount
    });
    return { mappings: orderedMappings };
}
export function describeFieldConflict(existing, profileValue) {
    return {
        ...existing,
        conflictWithProfile: {
            existingValue: profileValue.value,
            sourceLabel: profileValue.sourceLabel ?? "General Profile",
            verificationStatus: profileValue.verificationStatus
        }
    };
}
