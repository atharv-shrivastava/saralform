import type { SupportedDocumentMimeType } from "@formsaathi/contracts";
export interface DetectedFileSignature {
    detectedMimeType: SupportedDocumentMimeType;
    checksumSha256: string;
    sizeBytes: number;
}
/**
 * Inspects file magic bytes (never trusting filename extension alone) and validates supported formats.
 */
export declare function detectAndValidateFileBytes(bytes: Buffer, declaredMimeType: string | undefined, maxFileSizeBytes: number): Promise<DetectedFileSignature>;
//# sourceMappingURL=mime-detector.d.ts.map