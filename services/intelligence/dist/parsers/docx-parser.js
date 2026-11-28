import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import { IntelligenceError } from "../errors.js";
import { sanitizeUntrustedText } from "../security/sanitization.js";
const xmlParser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    preserveOrder: true,
    trimValues: false
});
function collectNodeText(node) {
    if (typeof node === "string" || typeof node === "number") {
        return String(node);
    }
    if (Array.isArray(node)) {
        return node.map(collectNodeText).join("");
    }
    if (node && typeof node === "object") {
        const record = node;
        if ("#text" in record) {
            return String(record["#text"] ?? "");
        }
        let out = "";
        for (const [k, v] of Object.entries(record)) {
            if (k === ":@" || k.startsWith("@_"))
                continue;
            if (k === "w:br" || k === "w:cr") {
                out += " ";
            }
            else if (k === "w:tab") {
                out += " ";
            }
            else {
                out += collectNodeText(v);
            }
        }
        return out;
    }
    return "";
}
function getTagName(orderedItem) {
    for (const key of Object.keys(orderedItem)) {
        if (key !== ":@")
            return key;
    }
    return null;
}
/**
 * Extracts paragraphs and tables from a DOCX archive with location references (Section 15.1).
 */
export async function parseDocxBuffer(bytes) {
    let zip;
    try {
        zip = await JSZip.loadAsync(bytes);
    }
    catch (err) {
        throw new IntelligenceError({
            code: "FILE_TYPE_UNSUPPORTED",
            message: "Corrupt DOCX file.",
            cause: err
        });
    }
    const docXmlFile = zip.file("word/document.xml");
    if (!docXmlFile) {
        throw new IntelligenceError({
            code: "FILE_TYPE_UNSUPPORTED",
            message: "Invalid DOCX structure: missing word/document.xml."
        });
    }
    const xmlText = await docXmlFile.async("string");
    const parsed = xmlParser.parse(xmlText);
    const documentEntry = parsed.find((n) => "w:document" in n);
    const docChildren = documentEntry?.["w:document"] ?? [];
    const bodyEntry = docChildren.find((n) => "w:body" in n);
    const bodyChildren = bodyEntry?.["w:body"] ?? [];
    const segments = [];
    let paragraphIdx = 0;
    let tableIdx = 0;
    for (const child of bodyChildren) {
        const tag = getTagName(child);
        if (tag === "w:p") {
            paragraphIdx += 1;
            const text = sanitizeUntrustedText(collectNodeText(child["w:p"]), 1000);
            if (text) {
                segments.push({
                    text,
                    location: `paragraph:${paragraphIdx}`
                });
            }
        }
        else if (tag === "w:tbl") {
            tableIdx += 1;
            const tblNodes = child["w:tbl"] ?? [];
            let rowIdx = 0;
            for (const tblChild of tblNodes) {
                if (getTagName(tblChild) !== "w:tr")
                    continue;
                rowIdx += 1;
                const rowNodes = tblChild["w:tr"] ?? [];
                const cells = [];
                for (const rowChild of rowNodes) {
                    if (getTagName(rowChild) !== "w:tc")
                        continue;
                    const cellText = sanitizeUntrustedText(collectNodeText(rowChild["w:tc"]), 500);
                    cells.push(cellText);
                }
                const nonEmpty = cells.filter(Boolean);
                if (nonEmpty.length === 0)
                    continue;
                const location = `table:${tableIdx}:row:${rowIdx}`;
                const pairs = [];
                if (cells.length >= 2 && cells[0] && cells[1]) {
                    pairs.push({
                        rawLabel: cells[0],
                        rawValue: cells[1],
                        location
                    });
                }
                // Handle 4-column label/value/label/value tables
                if (cells.length >= 4 && cells[2] && cells[3]) {
                    pairs.push({
                        rawLabel: cells[2],
                        rawValue: cells[3],
                        location
                    });
                }
                segments.push({
                    text: cells.filter(Boolean).join(" | "),
                    location,
                    pairs
                });
            }
        }
    }
    const fullText = segments.map((s) => s.text).join("\n");
    return {
        fullText,
        segments,
        hasSelectableText: fullText.trim().length > 0,
        warnings: []
    };
}
