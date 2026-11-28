import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { IntelligenceError } from "../errors.js";
import { sanitizeDocumentTextPreservingLines } from "../security/sanitization.js";
import type { ParsedDocumentContent, ParsedTextSegment } from "./txt-parser.js";

const require = createRequire(import.meta.url);
try {
  const workerPath = require.resolve("pdfjs-dist/legacy/build/pdf.worker.mjs");
  pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;
} catch {
  // Fallback: pdfjs-dist will attempt default resolution
}

export interface PdfParseLimits {
  maxPages: number;
  minSelectableTextChars?: number;
}

/**
 * Extracts selectable native text page-by-page from a digital PDF without invoking OCR.
 * Signals `hasSelectableText: false` for scanned/image-only PDFs so OCR can run safely.
 */
export async function parsePdfBuffer(
  bytes: Buffer,
  limits: PdfParseLimits
): Promise<ParsedDocumentContent> {
  const minChars = limits.minSelectableTextChars ?? 16;

  let doc: pdfjsLib.PDFDocumentProxy;
  try {
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(bytes),
      verbosity: 0,
      isEvalSupported: false,
      disableFontFace: true,
      useSystemFonts: true
    });
    doc = await loadingTask.promise;
  } catch (err) {
    throw new IntelligenceError({
      code: "FILE_TYPE_UNSUPPORTED",
      message: "Corrupt or unreadable PDF document.",
      cause: err
    });
  }

  try {
    const pageCount = doc.numPages;
    if (pageCount > limits.maxPages) {
      throw new IntelligenceError({
        code: "FILE_TOO_LARGE",
        message: `PDF has ${pageCount} pages, exceeding maximum configured limit of ${limits.maxPages} pages.`
      });
    }

    const segments: ParsedTextSegment[] = [];
    let totalNonWhitespace = 0;

    for (let pageNo = 1; pageNo <= pageCount; pageNo += 1) {
      const page = await doc.getPage(pageNo);
      const textContent = await page.getTextContent();

      // Reconstruct lines using y-coordinate changes or explicit hasEOL markers
      const lines: string[] = [];
      let currentLine = "";
      let lastY: number | null = null;

      for (const item of textContent.items) {
        if (!("str" in item)) continue;
        const textItem = item as { str: string; hasEOL?: boolean; transform?: number[] };
        const y = textItem.transform?.[5] ?? null;

        if (lastY !== null && y !== null && Math.abs(y - lastY) > 3 && currentLine.trim()) {
          lines.push(currentLine.trim());
          currentLine = "";
        }

        currentLine += (currentLine && !currentLine.endsWith(" ") ? " " : "") + textItem.str;
        lastY = y;

        if (textItem.hasEOL && currentLine.trim()) {
          lines.push(currentLine.trim());
          currentLine = "";
          lastY = null;
        }
      }

      if (currentLine.trim()) {
        lines.push(currentLine.trim());
      }

      const sanitizedPage = sanitizeDocumentTextPreservingLines(lines.join("\n"));
      const pageLines = sanitizedPage
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);

      for (let idx = 0; idx < pageLines.length; idx += 1) {
        const lineText = pageLines[idx] ?? "";
        totalNonWhitespace += lineText.replace(/\s+/g, "").length;
        segments.push({
          text: lineText,
          page: pageNo,
          location: `page:${pageNo}:line:${idx + 1}`
        });
      }
    }

    return {
      fullText: segments.map((s) => s.text).join("\n"),
      segments,
      hasSelectableText: totalNonWhitespace >= minChars,
      pageCount,
      warnings: []
    };
  } finally {
    await doc.destroy();
  }
}
