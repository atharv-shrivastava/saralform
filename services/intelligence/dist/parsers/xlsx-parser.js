import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import { IntelligenceError } from "../errors.js";
import { sanitizeUntrustedText } from "../security/sanitization.js";
const xmlParser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    parseTagValue: false,
    trimValues: false
});
function asArray(val) {
    if (val === undefined)
        return [];
    return Array.isArray(val) ? val : [val];
}
function extractTextFromRichNode(node) {
    if (typeof node === "string" || typeof node === "number")
        return String(node);
    if (Array.isArray(node))
        return node.map(extractTextFromRichNode).join("");
    if (node && typeof node === "object") {
        const rec = node;
        if ("#text" in rec)
            return String(rec["#text"] ?? "");
        return Object.entries(rec)
            .filter(([k]) => !k.startsWith("@_"))
            .map(([, v]) => extractTextFromRichNode(v))
            .join("");
    }
    return "";
}
function columnLettersToIndex(colRef) {
    const letters = colRef.replace(/\d+/g, "").toUpperCase();
    let idx = 0;
    for (let i = 0; i < letters.length; i += 1) {
        idx = idx * 26 + (letters.charCodeAt(i) - 64);
    }
    return idx;
}
function formatExcelSerialDate(serial) {
    if (!Number.isFinite(serial) || serial < 1 || serial > 100000)
        return null;
    const epoch = Date.UTC(1899, 11, 30);
    const dt = new Date(epoch + Math.round(serial) * 86_400_000);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const d = String(dt.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}
/**
 * Parses multi-sheet XLSX workbooks using zip/XML directly.
 * Preserves sheet/cell references and rejects uncached formulas as verified values (Section 15.1).
 */
export async function parseXlsxBuffer(bytes, limits) {
    let zip;
    try {
        zip = await JSZip.loadAsync(bytes);
    }
    catch (err) {
        throw new IntelligenceError({
            code: "FILE_TYPE_UNSUPPORTED",
            message: "Corrupt XLSX file.",
            cause: err
        });
    }
    const workbookXmlFile = zip.file("xl/workbook.xml");
    const relsXmlFile = zip.file("xl/_rels/workbook.xml.rels");
    if (!workbookXmlFile) {
        throw new IntelligenceError({
            code: "FILE_TYPE_UNSUPPORTED",
            message: "Invalid XLSX structure: missing xl/workbook.xml."
        });
    }
    const sharedStrings = [];
    const sstFile = zip.file("xl/sharedStrings.xml");
    if (sstFile) {
        const sstObj = xmlParser.parse(await sstFile.async("string"));
        for (const si of asArray(sstObj.sst?.si)) {
            sharedStrings.push(sanitizeUntrustedText(extractTextFromRichNode(si), 500));
        }
    }
    // Optional relationship map from rId -> target worksheet path
    const relTargetById = new Map();
    if (relsXmlFile) {
        const relsObj = xmlParser.parse(await relsXmlFile.async("string"));
        for (const rel of asArray(relsObj.Relationships?.Relationship)) {
            const r = rel;
            if (r["@_Id"] && r["@_Target"]) {
                const cleanTarget = r["@_Target"].replace(/^\/+/, "");
                relTargetById.set(r["@_Id"], cleanTarget.startsWith("xl/") ? cleanTarget : `xl/${cleanTarget}`);
            }
        }
    }
    const wbObj = xmlParser.parse(await workbookXmlFile.async("string"));
    const sheets = asArray(wbObj.workbook?.sheets?.sheet);
    if (sheets.length === 0) {
        throw new IntelligenceError({
            code: "EXTRACTION_NO_TEXT",
            message: "Workbook contains no worksheets."
        });
    }
    if (sheets.length > limits.maxSheets) {
        throw new IntelligenceError({
            code: "FILE_TOO_LARGE",
            message: `Workbook has ${sheets.length} sheets, exceeding limit of ${limits.maxSheets}.`
        });
    }
    const segments = [];
    const warnings = [];
    let uncachedFormulaCount = 0;
    for (let sheetIdx = 0; sheetIdx < sheets.length; sheetIdx += 1) {
        const sheetMeta = sheets[sheetIdx];
        const sheetName = sanitizeUntrustedText(sheetMeta?.["@_name"] ?? `Sheet${sheetIdx + 1}`, 80);
        const rId = sheetMeta?.["@_r:id"];
        const targetPath = (rId && relTargetById.get(rId)) || `xl/worksheets/sheet${sheetIdx + 1}.xml`;
        const sheetFile = zip.file(targetPath);
        if (!sheetFile) {
            warnings.push(`Worksheet '${sheetName}' XML entry was missing and skipped.`);
            continue;
        }
        const sheetObj = xmlParser.parse(await sheetFile.async("string"));
        const rows = asArray(sheetObj.worksheet?.sheetData?.row);
        let cellCount = 0;
        for (const row of rows) {
            const cells = asArray(row.c);
            const resolvedRowCells = [];
            for (const cell of cells) {
                cellCount += 1;
                if (cellCount > limits.maxCellsPerSheet) {
                    throw new IntelligenceError({
                        code: "FILE_TOO_LARGE",
                        message: `Worksheet '${sheetName}' exceeds cell limit of ${limits.maxCellsPerSheet}.`
                    });
                }
                const cellRef = String(cell["@_r"] ?? "");
                const cellType = String(cell["@_t"] ?? "");
                const hasFormula = cell.f !== undefined;
                const rawV = cell.v !== undefined ? String(cell.v) : undefined;
                // Rule from Section 15.1:
                // "formulas are not treated as verified values without a cached/display value."
                if (hasFormula && (rawV === undefined || rawV.trim() === "")) {
                    uncachedFormulaCount += 1;
                    continue;
                }
                let displayText = "";
                if (cellType === "s" && rawV !== undefined) {
                    const idx = Number.parseInt(rawV, 10);
                    displayText = sharedStrings[idx] ?? "";
                }
                else if (cellType === "inlineStr") {
                    displayText = sanitizeUntrustedText(extractTextFromRichNode(cell.is), 500);
                }
                else if (cellType === "b" && rawV !== undefined) {
                    displayText = rawV === "1" ? "true" : "false";
                }
                else if (cellType === "e") {
                    // Spreadsheet error (#REF!, #VALUE!, etc.) - skip
                    continue;
                }
                else if (rawV !== undefined) {
                    displayText = sanitizeUntrustedText(rawV, 500);
                }
                if (!displayText)
                    continue;
                resolvedRowCells.push({
                    ref: cellRef,
                    colIndex: columnLettersToIndex(cellRef),
                    text: displayText
                });
            }
            if (resolvedRowCells.length === 0)
                continue;
            resolvedRowCells.sort((a, b) => a.colIndex - b.colIndex);
            const firstCell = resolvedRowCells[0];
            const secondCell = resolvedRowCells[1];
            const location = `${sheetName}!${firstCell?.ref ?? "row"}`;
            const pairs = [];
            if (resolvedRowCells.length >= 2 && firstCell && secondCell) {
                // Heuristic: if first column is text label and second column is numeric Excel date serial?
                // Leave date serial formatting unless clearly date-labeled; still capture raw cached value.
                let valText = secondCell.text;
                if (/date|dob|जन्म/i.test(firstCell.text) &&
                    /^\d{5}$/.test(secondCell.text)) {
                    const maybeDate = formatExcelSerialDate(Number(secondCell.text));
                    if (maybeDate)
                        valText = maybeDate;
                }
                pairs.push({
                    rawLabel: firstCell.text,
                    rawValue: valText,
                    sheet: sheetName,
                    cell: secondCell.ref,
                    location: `${sheetName}!${secondCell.ref}`
                });
            }
            segments.push({
                text: resolvedRowCells.map((c) => `${c.ref}: ${c.text}`).join(" | "),
                sheet: sheetName,
                cell: secondCell?.ref ?? firstCell?.ref,
                location,
                pairs
            });
        }
    }
    if (uncachedFormulaCount > 0) {
        warnings.push(`${uncachedFormulaCount} formula cell(s) had no cached display value and were excluded from verified extraction.`);
    }
    const fullText = segments.map((s) => s.text).join("\n");
    return {
        fullText,
        segments,
        hasSelectableText: fullText.trim().length > 0,
        sheetCount: sheets.length,
        warnings
    };
}
