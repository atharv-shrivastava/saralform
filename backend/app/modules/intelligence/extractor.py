import json
import re
from typing import Optional
from app.contracts import CANONICAL_FIELD_KEYS, CANONICAL_FIELD_MAP, CANONICAL_FIELDS
from app.core.config import settings
from app.modules.intelligence.contracts import ExtractionCandidatePayload
from app.modules.intelligence.ocr_engine import DocumentQualityReport, OCRPageResult

# Build alias lookup sorted longest-first so specific aliases match before short ones
_ALIAS_TUPLES: list[tuple[str, str, str]] = []
for _field in CANONICAL_FIELDS:
    _key = _field["key"]
    _label = _field["label"]
    candidates = [_label.lower(), _key.replace("_", " ")] + [
        a.lower() for a in _field.get("aliases", [])
    ]
    for alias in set(candidates):
        _ALIAS_TUPLES.append((alias.strip(), _key, _label))
_ALIAS_TUPLES.sort(key=lambda item: len(item[0]), reverse=True)

_PAN_RE = re.compile(r"\b([A-Z]{5}[0-9]{4}[A-Z])\b")
_AADHAAR_RE = re.compile(r"\b(\d{4}[\s-]?\d{4}[\s-]?\d{4})\b")
_EMAIL_RE = re.compile(r"\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b")
_PHONE_RE = re.compile(r"(?:\+91[\s-]?)?([6-9]\d{9})\b")
_PINCODE_RE = re.compile(r"\b([1-9]\d{5})\b")
_DATE_SLASH_RE = re.compile(r"\b(\d{1,2})[/.-](\d{1,2})[/.-]((?:19|20)\d{2})\b")
_DATE_ISO_RE = re.compile(r"\b((?:19|20)\d{2})[-/](\d{1,2})[-/](\d{1,2})\b")
_CURRENCY_RE = re.compile(r"(?:Rs\.?|INR|₹)\s*([\d,]+(?:\.\d{1,2})?)", re.IGNORECASE)
_PERCENT_RE = re.compile(r"\b(\d{1,3}(?:\.\d{1,2})?\s*%)\b")
_CGPA_RE = re.compile(r"\bCGPA\s*[:\-]?\s*(\d{1,2}(?:\.\d{1,2})?)\b", re.IGNORECASE)

_MONTHS = {
    "jan": 1, "january": 1, "feb": 2, "february": 2, "mar": 3, "march": 3,
    "apr": 4, "april": 4, "may": 5, "jun": 6, "june": 6,
    "jul": 7, "july": 7, "aug": 8, "august": 8, "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10, "nov": 11, "november": 11, "dec": 12, "december": 12,
}
_DATE_TEXT_RE = re.compile(
    r"\b(\d{1,2})\s+([A-Za-z]{3,9})[,\s]+((?:19|20)\d{2})\b"
)


def normalize_date_value(raw: str) -> Optional[str]:
    text = raw.strip()
    m_iso = _DATE_ISO_RE.search(text)
    if m_iso:
        y, m, d = int(m_iso.group(1)), int(m_iso.group(2)), int(m_iso.group(3))
        if 1 <= m <= 12 and 1 <= d <= 31:
            return f"{y:04d}-{m:02d}-{d:02d}"

    m_slash = _DATE_SLASH_RE.search(text)
    if m_slash:
        d, m, y = int(m_slash.group(1)), int(m_slash.group(2)), int(m_slash.group(3))
        if 1 <= m <= 12 and 1 <= d <= 31:
            return f"{y:04d}-{m:02d}-{d:02d}"

    m_txt = _DATE_TEXT_RE.search(text)
    if m_txt:
        d = int(m_txt.group(1))
        mon = _MONTHS.get(m_txt.group(2).lower())
        y = int(m_txt.group(3))
        if mon and 1 <= d <= 31:
            return f"{y:04d}-{mon:02d}-{d:02d}"
    return None


def match_canonical_key(label: str) -> Optional[str]:
    # Normalize possessives before punctuation so "Father's Name" matches the
    # canonical alias "father name" instead of falling through to the generic "name".
    normalized = re.sub(r"['’]s\b", "", label.lower())
    normalized = re.sub(r"[^a-z0-9\s/]+", " ", normalized)
    normalized = re.sub(r"\s+", " ", normalized).strip()
    if not normalized:
        return None

    for alias, key, _ in _ALIAS_TUPLES:
        if normalized == alias:
            return key
    for alias, key, _ in _ALIAS_TUPLES:
        if len(alias) >= 4 and (f" {alias} " in f" {normalized} " or normalized.startswith(alias) or normalized.endswith(alias)):
            return key
    return None


def suggest_document_category(full_text: str, current_category: Optional[str] = None) -> Optional[str]:
    lower = full_text.lower()
    if any(k in lower for k in ("income certificate", "annual income", "family income", "tehsildar")):
        return "income"
    if any(k in lower for k in ("marksheet", "marks statement", "cgpa", "university", "board of secondary", "roll no")):
        return "education"
    if any(k in lower for k in ("aadhaar", "unique identification", "permanent account number", "income tax department", "passport", "voter")):
        return "identity"
    if any(k in lower for k in ("bank", "ifsc", "account holder", "passbook", "branch")):
        return "bank"
    if any(k in lower for k in ("caste certificate", "domicile", "residence certificate", "bonafide")):
        return "certificate"
    if any(k in lower for k in ("electricity bill", "water bill", "rent agreement", "ration card")):
        return "address"
    return current_category


def _clean_text_lines(text: str) -> list[str]:
    cleaned: list[str] = []
    for raw_line in text.splitlines():
        line = re.sub(r"\s+", " ", raw_line).strip()
        if line and len(line) >= 2:
            cleaned.append(line)
    return cleaned


def _extract_with_gemini_llm(
    full_text: str,
    quality_factor: float,
) -> Optional[list[ExtractionCandidatePayload]]:
    if not settings.GEMINI_API_KEY or not settings.GEMINI_API_KEY.strip():
        return None
    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=settings.GEMINI_API_KEY.strip())
        prompt = (
            "Extract personal/application fields from the OCR text below. "
            f"Map canonicalKey to one of {list(CANONICAL_FIELD_KEYS)} or null if custom. "
            "Return JSON strictly as {\"fields\": [{\"canonicalKey\": str|null, \"rawLabel\": str, "
            "\"rawValue\": str, \"normalizedValue\": str, \"confidence\": float (0..1), "
            "\"page\": int, \"snippet\": str}]}. Never invent values not present in the text.\n\n"
            f"OCR TEXT:\n{full_text[:12000]}"
        )
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
            config=types.GenerateContentConfig(response_mime_type="application/json"),
        )
        parsed = json.loads(response.text or "{}")
        items = parsed.get("fields", [])
        candidates: list[ExtractionCandidatePayload] = []
        for item in items:
            raw_val = str(item.get("rawValue") or "").strip()
            if not raw_val:
                continue
            key = item.get("canonicalKey")
            if key not in CANONICAL_FIELD_KEYS:
                key = None
            scope = CANONICAL_FIELD_MAP[key]["defaultScope"] if key else "DOCUMENT_SPECIFIC"
            conf = min(0.98, max(0.25, float(item.get("confidence", 0.75)) * quality_factor))
            candidates.append(
                ExtractionCandidatePayload(
                    canonicalKey=key,
                    rawLabel=str(item.get("rawLabel") or key or "Extracted Field")[:255],
                    rawValue=raw_val,
                    normalizedValue=str(item.get("normalizedValue") or raw_val).strip(),
                    confidence=round(conf, 2),
                    evidence={
                        "page": int(item.get("page") or 1),
                        "snippet": str(item.get("snippet") or raw_val)[:300],
                    },
                    scope=scope,
                )
            )
        return candidates
    except Exception:
        return None


def extract_structured_fields_from_pages(
    pages: list[OCRPageResult],
    quality: DocumentQualityReport,
    *,
    category_hint: Optional[str] = None,
) -> tuple[list[ExtractionCandidatePayload], Optional[str], str]:
    """
    Parse OCR/native extracted page text into structured canonical candidate fields
    with calibrated confidence scores and source page/snippet evidence.
    """
    if not pages:
        return [], category_hint, "none"

    full_text = "\n".join(f"[Page {p.page}] {p.text}" for p in pages if p.text.strip())
    if not full_text.strip():
        return [], category_hint, "none"

    quality_factor = max(0.55, min(1.0, quality.quality_score))
    suggested_cat = suggest_document_category(full_text, category_hint)

    # Attempt LLM structured extraction first if GEMINI_API_KEY is configured
    llm_candidates = _extract_with_gemini_llm(full_text, quality_factor)
    if llm_candidates:
        return llm_candidates, suggested_cat, "gemini+ocr"

    candidates: list[ExtractionCandidatePayload] = []
    seen_pairs: set[tuple[Optional[str], str]] = set()

    def _add_candidate(
        *,
        canonical_key: Optional[str],
        raw_label: str,
        raw_value: str,
        normalized_value: str,
        confidence: float,
        page_num: int,
        snippet: str,
        sheet_name: Optional[str] = None,
    ) -> None:
        norm_clean = normalized_value.strip()
        if not norm_clean:
            return
        dedup_key = (canonical_key, norm_clean.lower())
        if dedup_key in seen_pairs:
            return
        seen_pairs.add(dedup_key)

        scope = (
            CANONICAL_FIELD_MAP[canonical_key]["defaultScope"]
            if canonical_key and canonical_key in CANONICAL_FIELD_MAP
            else "DOCUMENT_SPECIFIC"
        )
        evidence: dict = {"page": page_num, "snippet": snippet[:300]}
        if sheet_name:
            evidence["sheet"] = sheet_name

        candidates.append(
            ExtractionCandidatePayload(
                canonicalKey=canonical_key,
                rawLabel=raw_label.strip()[:255],
                rawValue=raw_value.strip(),
                normalizedValue=norm_clean,
                confidence=round(min(0.98, max(0.35, confidence)), 2),
                evidence=evidence,
                scope=scope,
            )
        )

    for page_res in pages:
        lines = _clean_text_lines(page_res.text)
        base_conf = max(0.55, page_res.confidence) * quality_factor

        for line in lines:
            # 1. Key-Value extraction ("Label: Value" or "Label - Value")
            kv_match = re.match(r"^([A-Za-z0-9\s'/()._-]{2,55}?)\s*[:=\-]\s+(.+)$", line)
            if kv_match:
                raw_label = kv_match.group(1).strip()
                raw_val = kv_match.group(2).strip()
                if raw_val and len(raw_val) <= 240:
                    canonical = match_canonical_key(raw_label)
                    norm_val = raw_val
                    if canonical in ("date_of_birth", "issue_date", "expiry_date"):
                        parsed_date = normalize_date_value(raw_val)
                        if parsed_date:
                            norm_val = parsed_date
                    conf = base_conf * (0.97 if canonical else 0.78)
                    _add_candidate(
                        canonical_key=canonical,
                        raw_label=raw_label,
                        raw_value=raw_val,
                        normalized_value=norm_val,
                        confidence=conf,
                        page_num=page_res.page,
                        snippet=line,
                        sheet_name=page_res.sheet_name,
                    )

            # 2. High-specificity pattern detectors
            pan_m = _PAN_RE.search(line)
            if pan_m:
                _add_candidate(
                    canonical_key="document_number",
                    raw_label="PAN Number",
                    raw_value=pan_m.group(1),
                    normalized_value=pan_m.group(1).upper(),
                    confidence=base_conf * 0.97,
                    page_num=page_res.page,
                    snippet=line,
                    sheet_name=page_res.sheet_name,
                )

            aadhaar_m = _AADHAAR_RE.search(line)
            if aadhaar_m and ("aadhaar" in line.lower() or "uidai" in line.lower() or len(re.sub(r"\D", "", aadhaar_m.group(1))) == 12):
                digits = re.sub(r"\D", "", aadhaar_m.group(1))
                grouped = f"{digits[:4]} {digits[4:8]} {digits[8:]}"
                _add_candidate(
                    canonical_key="document_number",
                    raw_label="Aadhaar Number",
                    raw_value=aadhaar_m.group(1),
                    normalized_value=grouped,
                    confidence=base_conf * 0.94,
                    page_num=page_res.page,
                    snippet=line,
                    sheet_name=page_res.sheet_name,
                )

            email_m = _EMAIL_RE.search(line)
            if email_m:
                _add_candidate(
                    canonical_key="email",
                    raw_label="Email Address",
                    raw_value=email_m.group(1),
                    normalized_value=email_m.group(1).lower(),
                    confidence=base_conf * 0.96,
                    page_num=page_res.page,
                    snippet=line,
                    sheet_name=page_res.sheet_name,
                )

            phone_m = _PHONE_RE.search(line)
            if phone_m and not _AADHAAR_RE.search(line):
                _add_candidate(
                    canonical_key="phone",
                    raw_label="Phone Number",
                    raw_value=phone_m.group(0),
                    normalized_value=phone_m.group(1),
                    confidence=base_conf * 0.91,
                    page_num=page_res.page,
                    snippet=line,
                    sheet_name=page_res.sheet_name,
                )

            if any(k in line.lower() for k in ("pin", "pincode", "postal", "zip")):
                pin_m = _PINCODE_RE.search(line)
                if pin_m:
                    _add_candidate(
                        canonical_key="postal_code",
                        raw_label="Postal Code / PIN",
                        raw_value=pin_m.group(1),
                        normalized_value=pin_m.group(1),
                        confidence=base_conf * 0.93,
                        page_num=page_res.page,
                        snippet=line,
                        sheet_name=page_res.sheet_name,
                    )

            if any(k in line.lower() for k in ("income", "salary", "earning")):
                cur_m = _CURRENCY_RE.search(line)
                if cur_m:
                    _add_candidate(
                        canonical_key="annual_income",
                        raw_label="Annual Income",
                        raw_value=cur_m.group(0),
                        normalized_value=cur_m.group(1).replace(",", ""),
                        confidence=base_conf * 0.90,
                        page_num=page_res.page,
                        snippet=line,
                        sheet_name=page_res.sheet_name,
                    )

            pct_m = _PERCENT_RE.search(line)
            cgpa_m = _CGPA_RE.search(line)
            if pct_m:
                _add_candidate(
                    canonical_key="marks_or_percentage",
                    raw_label="Percentage",
                    raw_value=pct_m.group(1),
                    normalized_value=pct_m.group(1),
                    confidence=base_conf * 0.91,
                    page_num=page_res.page,
                    snippet=line,
                    sheet_name=page_res.sheet_name,
                )
            elif cgpa_m:
                _add_candidate(
                    canonical_key="marks_or_percentage",
                    raw_label="CGPA",
                    raw_value=cgpa_m.group(1),
                    normalized_value=cgpa_m.group(1),
                    confidence=base_conf * 0.91,
                    page_num=page_res.page,
                    snippet=line,
                    sheet_name=page_res.sheet_name,
                )

    engines_used = "+".join(sorted({p.engine for p in pages}))
    return candidates, suggested_cat, f"{engines_used}+rule-parser"
