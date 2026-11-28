import type { AllowedInputType, FormFieldCandidate, SelectOption } from '@formsaathi/contracts';
import type { LocalSkippedField, ScanResult, UnsupportedContextNotice } from '../shared/types';
import { cssEscapeSafe, sanitizeBoundedText } from './sanitize';

export type SupportedElement = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const ALLOWED_INPUT_TYPES = new Set<string>(['text', 'email', 'tel', 'date', 'number', '']);

const HARD_EXCLUDED_INPUT_TYPES = new Set<string>([
  'password',
  'hidden',
  'file',
  'submit',
  'reset',
  'button',
  'image',
  'radio',
  'checkbox',
  'range',
  'color',
  'search',
]);

// Exclude sensitive controls: CAPTCHA, OTP, passwords/credentials, and payment card/banking credentials.
// Note: document expiry_date and bank_account_holder_name are canonical keys (PRD 7.6), so we avoid blocking those.
const SENSITIVE_CONTROL_PATTERN =
  /\b(password|passcode|passphrase|secret|captcha|recaptcha|hcaptcha|turnstile|otp|one.?time.?password|one.?time.?code|2fa|mfa|cvv|cvc|card.?number|credit.?card|debit.?card|payment.?card|card.?expiry|card.?pin|atm.?pin|netbanking|upi.?pin|iban|routing.?number|account.?number|bank.?account.?number)\b/i;

const SENSITIVE_AUTOCOMPLETE_PATTERN =
  /\b(current-password|new-password|one-time-code|cc-name|cc-given-name|cc-additional-name|cc-family-name|cc-number|cc-exp|cc-exp-month|cc-exp-year|cc-csc|cc-type)\b/i;

// Exclude feedback, complaint, comment, message, suggestion, review, remarks and open-ended fields (PRD 4.7)
const FEEDBACK_OPEN_ENDED_PATTERN =
  /\b(feedback|complaint|comment|comments|message|suggestion|suggestions|review|remarks|remark|cover.?letter|bio|essay|statement.?of.?purpose|grievance|query|describe|description|additional.?notes|notes)\b/i;

// Allow textarea ONLY when clearly identified as a supported structured field such as address (PRD 4.7)
const STRUCTURED_TEXTAREA_PATTERN =
  /\b(address|street|residential|permanent.?address|correspondence|mailing.?address|present.?address|locality|house.?no|flat.?no)\b/i;

const SELECT_PLACEHOLDER_PATTERN =
  /^(select|choose|pick|--|please\s+select|select\s+one|\s*)$/i;

const MAX_SELECT_OPTIONS = 50;

export interface InternalScanOutput {
  scanResult: ScanResult;
  elementMap: Map<string, SupportedElement>;
}

function isEnvironmentLayoutActive(doc: Document): boolean {
  try {
    const rootRect = doc.documentElement?.getBoundingClientRect();
    if (!rootRect) return false;
    return rootRect.width > 0 || rootRect.height > 0;
  } catch {
    return false;
  }
}

export function isElementVisible(el: HTMLElement, layoutActive: boolean): boolean {
  if (el.hidden) return false;
  if (el.getAttribute('aria-hidden') === 'true') return false;

  const doc = el.ownerDocument;
  const view = doc.defaultView;
  if (view) {
    const style = view.getComputedStyle(el);
    if (
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      style.visibility === 'collapse'
    ) {
      return false;
    }
  } else {
    if (el.style.display === 'none' || el.style.visibility === 'hidden') {
      return false;
    }
  }

  let ancestor: HTMLElement | null = el.parentElement;
  while (ancestor) {
    if (ancestor.hidden || ancestor.getAttribute('aria-hidden') === 'true') {
      return false;
    }
    if (view) {
      const aStyle = view.getComputedStyle(ancestor);
      if (aStyle.display === 'none' || aStyle.visibility === 'hidden') {
        return false;
      }
    }
    ancestor = ancestor.parentElement;
  }

  if (layoutActive) {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return false;
    }
  }

  return true;
}

export function isElementEnabled(el: SupportedElement): boolean {
  if (el.disabled) return false;
  if (el.getAttribute('aria-disabled') === 'true') return false;
  if ('readOnly' in el && el.readOnly) return false;
  if (el.getAttribute('aria-readonly') === 'true') return false;
  if (el.closest('fieldset[disabled]')) return false;
  return true;
}

function getTextWithoutInputs(node: Element): string {
  const clone = node.cloneNode(true) as Element;
  clone.querySelectorAll('input, select, textarea, button').forEach((child) => child.remove());
  return clone.textContent ?? '';
}

export function resolveAssociatedLabel(el: SupportedElement): string | null {
  const rootNode = el.getRootNode() as Document | ShadowRoot;
  const doc = el.ownerDocument;

  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const parts: string[] = [];
    for (const id of labelledBy.split(/\s+/)) {
      if (!id) continue;
      const target =
        ('getElementById' in rootNode ? rootNode.getElementById(id) : null) ??
        doc.getElementById(id);
      if (target?.textContent) {
        parts.push(target.textContent);
      }
    }
    const joined = sanitizeBoundedText(parts.join(' '), 200);
    if (joined) return joined;
  }

  const ariaLabel = sanitizeBoundedText(el.getAttribute('aria-label'), 200);
  if (ariaLabel) return ariaLabel;

  if (el.id) {
    const selector = `label[for="${cssEscapeSafe(el.id)}"]`;
    const labelEl =
      rootNode.querySelector(selector) ?? doc.querySelector(selector);
    if (labelEl) {
      const text = sanitizeBoundedText(getTextWithoutInputs(labelEl), 200);
      if (text) return text;
    }
  }

  const wrappingLabel = el.closest('label');
  if (wrappingLabel) {
    const text = sanitizeBoundedText(getTextWithoutInputs(wrappingLabel), 200);
    if (text) return text;
  }

  // Table-based portal layouts: look at sibling <th> or preceding <td>
  const td = el.closest('td');
  if (td) {
    const tr = td.closest('tr');
    if (tr) {
      const th = tr.querySelector('th');
      if (th) {
        const text = sanitizeBoundedText(th.textContent, 200);
        if (text) return text;
      }
      const prev = td.previousElementSibling;
      if (prev && !prev.querySelector('input, select, textarea')) {
        const text = sanitizeBoundedText(prev.textContent, 200);
        if (text) return text;
      }
    }
  }

  return null;
}

export function resolveSectionHeading(el: SupportedElement): string | null {
  const fieldset = el.closest('fieldset');
  if (fieldset) {
    const legend = fieldset.querySelector(':scope > legend');
    const legendText = sanitizeBoundedText(legend?.textContent, 200);
    if (legendText) return legendText;
  }

  const formOrSection = el.closest('section, form, [role="group"], [role="region"]');
  if (formOrSection) {
    const headings = Array.from(
      formOrSection.querySelectorAll('h1, h2, h3, h4, h5, h6, [role="heading"], legend')
    );
    // Pick nearest preceding heading in DOM order
    let nearest: string | null = null;
    for (const h of headings) {
      const pos = h.compareDocumentPosition(el);
      if (pos & Node.DOCUMENT_POSITION_FOLLOWING) {
        const text = sanitizeBoundedText(h.textContent, 200);
        if (text) nearest = text;
      }
    }
    if (nearest) return nearest;
  }

  return null;
}

export function isFieldEmpty(el: SupportedElement): boolean {
  if (el instanceof HTMLSelectElement) {
    if (el.selectedIndex < 0) return true;
    const selected = el.options[el.selectedIndex];
    if (!selected) return true;
    if (selected.value.trim() === '') return true;
    if (
      el.selectedIndex === 0 &&
      SELECT_PLACEHOLDER_PATTERN.test(selected.text.trim())
    ) {
      return true;
    }
    return false;
  }
  return el.value.trim().length === 0;
}

function getCombinedExclusionText(
  el: SupportedElement,
  associatedLabel: string | null,
  sectionHeading: string | null
): string {
  return [
    associatedLabel,
    el.getAttribute('name'),
    el.getAttribute('id'),
    el.getAttribute('placeholder'),
    el.getAttribute('title'),
    el.getAttribute('aria-description'),
    sectionHeading,
  ]
    .filter(Boolean)
    .join(' ');
}

function classifyControl(
  el: SupportedElement,
  associatedLabel: string | null,
  sectionHeading: string | null
): { allowed: true; inputType: AllowedInputType } | { allowed: false } {
  if (el instanceof HTMLInputElement) {
    const rawType = (el.getAttribute('type') ?? 'text').toLowerCase().trim();
    if (HARD_EXCLUDED_INPUT_TYPES.has(rawType) || !ALLOWED_INPUT_TYPES.has(rawType)) {
      return { allowed: false };
    }
    const inputType = (rawType === '' ? 'text' : rawType) as AllowedInputType;
    const autocomplete = (el.getAttribute('autocomplete') ?? '').toLowerCase();
    if (SENSITIVE_AUTOCOMPLETE_PATTERN.test(autocomplete)) {
      return { allowed: false };
    }
    const text = getCombinedExclusionText(el, associatedLabel, sectionHeading);
    if (SENSITIVE_CONTROL_PATTERN.test(text) || FEEDBACK_OPEN_ENDED_PATTERN.test(text)) {
      return { allowed: false };
    }
    return { allowed: true, inputType };
  }

  if (el instanceof HTMLSelectElement) {
    if (el.multiple) {
      return { allowed: false };
    }
    const autocomplete = (el.getAttribute('autocomplete') ?? '').toLowerCase();
    if (SENSITIVE_AUTOCOMPLETE_PATTERN.test(autocomplete)) {
      return { allowed: false };
    }
    const text = getCombinedExclusionText(el, associatedLabel, sectionHeading);
    if (SENSITIVE_CONTROL_PATTERN.test(text) || FEEDBACK_OPEN_ENDED_PATTERN.test(text)) {
      return { allowed: false };
    }
    return { allowed: true, inputType: 'select-one' };
  }

  if (el instanceof HTMLTextAreaElement) {
    const text = getCombinedExclusionText(el, associatedLabel, sectionHeading);
    if (SENSITIVE_CONTROL_PATTERN.test(text) || FEEDBACK_OPEN_ENDED_PATTERN.test(text)) {
      return { allowed: false };
    }
    // Strict PRD 4.7 rule: textarea allowed ONLY when clearly identified as structured (e.g., address)
    const structuredCandidateText = [
      associatedLabel,
      el.getAttribute('name'),
      el.getAttribute('id'),
      el.getAttribute('placeholder'),
      el.getAttribute('autocomplete'),
    ]
      .filter(Boolean)
      .join(' ');
    if (!STRUCTURED_TEXTAREA_PATTERN.test(structuredCandidateText)) {
      return { allowed: false };
    }
    return { allowed: true, inputType: 'textarea' };
  }

  return { allowed: false };
}

function collectSelectOptions(el: HTMLSelectElement): SelectOption[] {
  const options: SelectOption[] = [];
  for (const opt of Array.from(el.options)) {
    if (options.length >= MAX_SELECT_OPTIONS) break;
    if (opt.disabled) continue;
    const label = sanitizeBoundedText(opt.text, 160) ?? '';
    const value = sanitizeBoundedText(opt.value, 160) ?? '';
    if (!value && SELECT_PLACEHOLDER_PATTERN.test(label)) continue;
    options.push({ label, value });
  }
  return options;
}

function collectFromRoot(
  root: Document | ShadowRoot,
  layoutActive: boolean,
  controls: SupportedElement[],
  unsupportedContexts: UnsupportedContextNotice[],
  excludedCounter: { count: number },
  visitedRoots: Set<Node>
): void {
  if (visitedRoots.has(root)) return;
  visitedRoots.add(root);

  const elements = root.querySelectorAll('*');
  for (const node of Array.from(elements)) {
    if (
      node instanceof HTMLInputElement ||
      node instanceof HTMLSelectElement ||
      node instanceof HTMLTextAreaElement
    ) {
      controls.push(node);
    } else if (node instanceof HTMLElement && node.isContentEditable) {
      // Rich-text editors excluded by default (PRD 4.7)
      excludedCounter.count += 1;
    }

    if (node instanceof HTMLElement && node.shadowRoot) {
      collectFromRoot(
        node.shadowRoot,
        layoutActive,
        controls,
        unsupportedContexts,
        excludedCounter,
        visitedRoots
      );
    }

    if (node instanceof HTMLIFrameElement) {
      const frameLabel =
        sanitizeBoundedText(
          node.getAttribute('title') || node.getAttribute('name') || node.getAttribute('id'),
          120
        ) ?? 'Embedded frame';
      try {
        const frameDoc = node.contentDocument;
        if (frameDoc) {
          collectFromRoot(
            frameDoc,
            isEnvironmentLayoutActive(frameDoc),
            controls,
            unsupportedContexts,
            excludedCounter,
            visitedRoots
          );
        } else {
          unsupportedContexts.push({
            contextId: `ctx-${unsupportedContexts.length + 1}`,
            label: frameLabel,
            reasonCode: 'UNSUPPORTED_PAGE_CONTEXT',
            reason: 'Cross-origin or inaccessible iframe cannot be inspected safely.',
          });
        }
      } catch {
        unsupportedContexts.push({
          contextId: `ctx-${unsupportedContexts.length + 1}`,
          label: frameLabel,
          reasonCode: 'UNSUPPORTED_PAGE_CONTEXT',
          reason: 'Cross-origin or sandboxed iframe cannot be inspected safely.',
        });
      }
    }
  }
}

export function scanDocument(doc: Document = document): InternalScanOutput {
  const layoutActive = isEnvironmentLayoutActive(doc);
  const rawControls: SupportedElement[] = [];
  const unsupportedContexts: UnsupportedContextNotice[] = [];
  const excludedCounter = { count: 0 };
  const visitedRoots = new Set<Node>();

  collectFromRoot(
    doc,
    layoutActive,
    rawControls,
    unsupportedContexts,
    excludedCounter,
    visitedRoots
  );

  const fields: FormFieldCandidate[] = [];
  const localSkipped: LocalSkippedField[] = [];
  const elementMap = new Map<string, SupportedElement>();

  let fieldSeq = 0;

  for (const el of rawControls) {
    if (!isElementVisible(el, layoutActive) || !isElementEnabled(el)) {
      excludedCounter.count += 1;
      continue;
    }

    const associatedLabel = resolveAssociatedLabel(el);
    const sectionHeading = resolveSectionHeading(el);
    const classification = classifyControl(el, associatedLabel, sectionHeading);

    if (!classification.allowed) {
      excludedCounter.count += 1;
      continue;
    }

    const name = sanitizeBoundedText(el.getAttribute('name'), 120);
    const id = sanitizeBoundedText(el.getAttribute('id'), 120);
    const placeholder = sanitizeBoundedText(el.getAttribute('placeholder'), 200);
    const autocomplete = sanitizeBoundedText(el.getAttribute('autocomplete'), 80);
    const titleAttr = sanitizeBoundedText(el.getAttribute('title'), 200);
    const label = associatedLabel ?? titleAttr ?? placeholder ?? name ?? id;

    fieldSeq += 1;
    const candidateId = `field-${String(fieldSeq).padStart(3, '0')}`;

    // Non-empty fields: do NOT send current value to backend; show locally as SKIPPED (PRD 4.7, 7.3, 15.2)
    if (!isFieldEmpty(el)) {
      elementMap.set(candidateId, el);
      localSkipped.push({
        candidateId,
        label: label ?? candidateId,
        inputType: classification.inputType,
        status: 'SKIPPED',
        reasonCode: 'FIELD_NOT_EMPTY',
        reason: 'Field already contains a value and was left untouched.',
      });
      continue;
    }

    elementMap.set(candidateId, el);
    fields.push({
      candidateId,
      label,
      name,
      id,
      placeholder,
      inputType: classification.inputType,
      autocomplete,
      required: el.required || el.getAttribute('aria-required') === 'true',
      associatedLabel,
      sectionHeading,
      options: el instanceof HTMLSelectElement ? collectSelectOptions(el) : [],
    });
  }

  let origin = 'https://unknown.local';
  try {
    origin = doc.location?.origin && doc.location.origin !== 'null'
      ? doc.location.origin
      : doc.location?.protocol === 'file:'
        ? 'file://local'
        : 'https://unknown.local';
  } catch {
    origin = 'https://unknown.local';
  }

  const scanResult: ScanResult = {
    scanId: `scan_${Date.now().toString(36)}`,
    scannedAt: new Date().toISOString(),
    page: {
      origin: origin.slice(0, 512),
      title: sanitizeBoundedText(doc.title, 256) ?? 'Untitled page',
    },
    fields,
    localSkipped,
    unsupportedContexts,
    excludedControlCount: excludedCounter.count,
    stale: false,
  };

  return { scanResult, elementMap };
}
