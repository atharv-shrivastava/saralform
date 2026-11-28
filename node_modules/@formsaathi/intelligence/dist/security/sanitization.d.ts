import type { DetectedLanguage } from "@formsaathi/contracts";
/**
 * Strips control characters, zero-width spoofing characters, and HTML tags from untrusted input.
 */
export declare function sanitizeUntrustedText(input: string | null | undefined, maxLength?: number): string;
/**
 * Preserves line structure for document text while stripping dangerous control bytes and tags.
 */
export declare function sanitizeDocumentTextPreservingLines(input: string): string;
export declare function containsPromptInjectionAttempt(input: string): boolean;
/**
 * Neutralizes prompt-injection phrasing inside untrusted text snippets passed as JSON data to an LLM.
 */
export declare function neutralizePromptInjectionForModel(input: string, maxLength?: number): string;
export declare function detectLanguage(text: string): DetectedLanguage;
//# sourceMappingURL=sanitization.d.ts.map