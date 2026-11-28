import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { IntelligenceError } from "../errors.js";
/**
 * Default reader for private signed HTTPS URLs (production) or file:// URLs (local/test).
 * Never logs or exposes privateReadUrl.
 */
export const defaultDocumentByteFetcher = async (privateReadUrl, maxBytes, timeoutMs) => {
    if (!privateReadUrl || typeof privateReadUrl !== "string") {
        throw new IntelligenceError({
            code: "FORBIDDEN",
            message: "Missing private read URL for document processing."
        });
    }
    if (privateReadUrl.startsWith("file://")) {
        const filePath = fileURLToPath(privateReadUrl);
        const stat = await fs.stat(filePath);
        if (stat.size > maxBytes) {
            throw new IntelligenceError({
                code: "FILE_TOO_LARGE",
                message: `Document size (${stat.size} bytes) exceeds limit of ${maxBytes} bytes.`
            });
        }
        return fs.readFile(filePath);
    }
    let parsedUrl;
    try {
        parsedUrl = new URL(privateReadUrl);
    }
    catch {
        throw new IntelligenceError({
            code: "VALIDATION_ERROR",
            message: "Invalid privateReadUrl provided for document processing."
        });
    }
    if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
        throw new IntelligenceError({
            code: "FORBIDDEN",
            message: "Unsupported URL scheme for private document fetch."
        });
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await fetch(privateReadUrl, {
            method: "GET",
            signal: controller.signal
        });
        if (!response.ok) {
            throw new IntelligenceError({
                code: response.status === 403 ? "FORBIDDEN" : "API_UNAVAILABLE",
                message: `Failed to fetch document content (status ${response.status}).`,
                retryable: response.status >= 500
            });
        }
        const contentLengthHeader = response.headers.get("content-length");
        if (contentLengthHeader) {
            const len = Number.parseInt(contentLengthHeader, 10);
            if (Number.isFinite(len) && len > maxBytes) {
                throw new IntelligenceError({
                    code: "FILE_TOO_LARGE",
                    message: `Document size exceeds maximum limit of ${maxBytes} bytes.`
                });
            }
        }
        const arrayBuf = await response.arrayBuffer();
        const buf = Buffer.from(arrayBuf);
        if (buf.length > maxBytes) {
            throw new IntelligenceError({
                code: "FILE_TOO_LARGE",
                message: `Document size exceeds maximum limit of ${maxBytes} bytes.`
            });
        }
        return buf;
    }
    catch (err) {
        if (err instanceof IntelligenceError)
            throw err;
        if (err instanceof Error && err.name === "AbortError") {
            throw new IntelligenceError({
                code: "PROCESSING_TIMEOUT",
                message: "Timed out fetching private document content.",
                retryable: true,
                cause: err
            });
        }
        throw new IntelligenceError({
            code: "API_UNAVAILABLE",
            message: "Network error while fetching private document content.",
            retryable: true,
            cause: err
        });
    }
    finally {
        clearTimeout(timer);
    }
};
