import crypto from "node:crypto";
import JSZip from "jszip";
import { IntelligenceError } from "../errors.js";
function startsWithBytes(buf, sig, offset = 0) {
    if (buf.length < offset + sig.length)
        return false;
    for (let i = 0; i < sig.length; i += 1) {
        if (buf[offset + i] !== sig[i])
            return false;
    }
    return true;
}
function isExecutableOrDisallowedBinary(buf) {
    // Windows PE/MZ executable
    if (startsWithBytes(buf, [0x4d, 0x5a]))
        return true;
    // Linux ELF
    if (startsWithBytes(buf, [0x7f, 0x45, 0x4c, 0x46]))
        return true;
    // Mach-O binaries
    if (startsWithBytes(buf, [0xfe, 0xed, 0xfa, 0xce]) ||
        startsWithBytes(buf, [0xfe, 0xed, 0xfa, 0xcf]) ||
        startsWithBytes(buf, [0xcf, 0xfa, 0xed, 0xfe]) ||
        startsWithBytes(buf, [0xca, 0xfe, 0xba, 0xbe])) {
        return true;
    }
    // Shebang scripts
    if (startsWithBytes(buf, [0x23, 0x21]))
        return true;
    return false;
}
function isLikelyPlainText(buf) {
    if (buf.length === 0)
        return false;
    // Reject NUL bytes (except UTF-16 BOM edge? MVP expects UTF-8/plain text)
    const sample = buf.subarray(0, Math.min(buf.length, 4096));
    for (const byte of sample) {
        if (byte === 0)
            return false;
    }
    try {
        const decoded = new TextDecoder("utf-8", { fatal: true }).decode(buf);
        const trimmed = decoded.trimStart().toLowerCase();
        // Reject disguised HTML/SVG active payloads
        if (trimmed.startsWith("<!doctype html") ||
            trimmed.startsWith("<html") ||
            trimmed.startsWith("<svg") ||
            trimmed.startsWith("<script")) {
            return false;
        }
        return true;
    }
    catch {
        return false;
    }
}
/**
 * Inspects file magic bytes (never trusting filename extension alone) and validates supported formats.
 */
export async function detectAndValidateFileBytes(bytes, declaredMimeType, maxFileSizeBytes) {
    if (bytes.length === 0) {
        throw new IntelligenceError({
            code: "EXTRACTION_NO_TEXT",
            message: "Uploaded file is empty."
        });
    }
    if (bytes.length > maxFileSizeBytes) {
        throw new IntelligenceError({
            code: "FILE_TOO_LARGE",
            message: `File exceeds the configured maximum size limit of ${maxFileSizeBytes} bytes.`
        });
    }
    if (isExecutableOrDisallowedBinary(bytes)) {
        throw new IntelligenceError({
            code: "FILE_TYPE_UNSUPPORTED",
            message: "Executable or script files are not supported."
        });
    }
    const checksumSha256 = crypto.createHash("sha256").update(bytes).digest("hex");
    let detectedMimeType = null;
    // PDF: %PDF-
    if (startsWithBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
        detectedMimeType = "application/pdf";
    }
    // PNG
    else if (startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
        detectedMimeType = "image/png";
    }
    // JPEG
    else if (startsWithBytes(bytes, [0xff, 0xd8, 0xff])) {
        detectedMimeType = "image/jpeg";
    }
    // WEBP: RIFF....WEBP
    else if (startsWithBytes(bytes, [0x52, 0x49, 0x46, 0x46], 0) &&
        startsWithBytes(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
        detectedMimeType = "image/webp";
    }
    // ZIP container -> inspect internal structure for DOCX vs XLSX
    else if (startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04])) {
        try {
            const zip = await JSZip.loadAsync(bytes);
            if (zip.file("word/document.xml")) {
                detectedMimeType =
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            }
            else if (zip.file("xl/workbook.xml")) {
                detectedMimeType =
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
            }
            else {
                throw new IntelligenceError({
                    code: "FILE_TYPE_UNSUPPORTED",
                    message: "ZIP archive is neither a valid DOCX nor a valid XLSX document."
                });
            }
        }
        catch (err) {
            if (err instanceof IntelligenceError)
                throw err;
            throw new IntelligenceError({
                code: "FILE_TYPE_UNSUPPORTED",
                message: "Corrupt or unsupported ZIP/Office document.",
                cause: err
            });
        }
    }
    // Plain text
    else if (isLikelyPlainText(bytes)) {
        detectedMimeType = "text/plain";
    }
    if (!detectedMimeType) {
        throw new IntelligenceError({
            code: "FILE_TYPE_UNSUPPORTED",
            message: "Unsupported or unrecognized file signature. Supported formats: PDF, JPG, PNG, WEBP, DOCX, XLSX, TXT."
        });
    }
    // If a declared MIME type was explicitly supplied, verify it does not severely mismatch bytes
    // (allow image/jpg alias for image/jpeg, or empty/octet-stream when unknown).
    if (declaredMimeType) {
        const normalizedDeclared = declaredMimeType.toLowerCase().split(";")[0]?.trim() ?? "";
        const compatibleDeclared = normalizedDeclared === detectedMimeType ||
            normalizedDeclared === "" ||
            normalizedDeclared === "application/octet-stream" ||
            (normalizedDeclared === "image/jpg" && detectedMimeType === "image/jpeg");
        if (!compatibleDeclared) {
            throw new IntelligenceError({
                code: "FILE_TYPE_UNSUPPORTED",
                message: `Declared file type (${normalizedDeclared}) does not match actual file signature (${detectedMimeType}).`
            });
        }
    }
    return {
        detectedMimeType,
        checksumSha256,
        sizeBytes: bytes.length
    };
}
