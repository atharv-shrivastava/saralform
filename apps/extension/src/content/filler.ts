import type { FieldFillOutcome, FillBatchSummary, FillInstruction } from '../shared/types';
import { isElementEnabled, isElementVisible, isFieldEmpty, type SupportedElement } from './scanner';

const DATE_YYYY_MM_DD_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function setNativeValue(el: SupportedElement, nextValue: string): void {
  const previousValue = el.value;

  if (el instanceof HTMLInputElement) {
    const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    if (descriptor?.set) {
      descriptor.set.call(el, nextValue);
    } else {
      el.value = nextValue;
    }
  } else if (el instanceof HTMLTextAreaElement) {
    const descriptor = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
    if (descriptor?.set) {
      descriptor.set.call(el, nextValue);
    } else {
      el.value = nextValue;
    }
  } else if (el instanceof HTMLSelectElement) {
    const descriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    if (descriptor?.set) {
      descriptor.set.call(el, nextValue);
    } else {
      el.value = nextValue;
    }
  }

  // Update React's internal _valueTracker if present so controlled inputs emit onChange reliably.
  const tracker = (el as unknown as { _valueTracker?: { setValue: (v: string) => void } })
    ._valueTracker;
  if (tracker && typeof tracker.setValue === 'function') {
    tracker.setValue(previousValue);
  }
}

function dispatchFieldEvents(el: SupportedElement, value: string): void {
  try {
    el.dispatchEvent(new FocusEvent('focus', { bubbles: false }));
  } catch {
    el.dispatchEvent(new Event('focus', { bubbles: false }));
  }

  if (typeof InputEvent === 'function') {
    el.dispatchEvent(
      new InputEvent('input', {
        bubbles: true,
        composed: true,
        inputType: 'insertText',
        data: value,
      })
    );
  } else {
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }

  el.dispatchEvent(new Event('change', { bubbles: true }));

  try {
    el.dispatchEvent(new FocusEvent('blur', { bubbles: false }));
  } catch {
    el.dispatchEvent(new Event('blur', { bubbles: false }));
  }
}

function resolveMatchingSelectOption(
  selectEl: HTMLSelectElement,
  targetValue: string
): HTMLOptionElement | null {
  const normalized = targetValue.trim().toLowerCase();
  for (const opt of Array.from(selectEl.options)) {
    if (opt.disabled) continue;
    if (opt.value.trim().toLowerCase() === normalized) {
      return opt;
    }
  }
  for (const opt of Array.from(selectEl.options)) {
    if (opt.disabled) continue;
    if (opt.text.trim().toLowerCase() === normalized) {
      return opt;
    }
  }
  return null;
}

async function waitForFrameworkFlush(): Promise<void> {
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 20));
}

export async function fillCandidateFields(
  instructions: FillInstruction[],
  elementMap: Map<string, SupportedElement>,
  hooks?: { onFillingChange?: (filling: boolean) => void }
): Promise<FillBatchSummary> {
  const outcomes: FieldFillOutcome[] = [];
  hooks?.onFillingChange?.(true);

  try {
    for (const instruction of instructions) {
      const el = elementMap.get(instruction.candidateId);
      if (!el || !el.isConnected) {
        outcomes.push({
          candidateId: instruction.candidateId,
          ok: false,
          reasonCode: 'FIELD_NOT_FOUND',
          reason: 'Field is no longer present in the page. Refresh scan and try again.',
        });
        continue;
      }

      const rootRect = el.ownerDocument.documentElement?.getBoundingClientRect();
      const layoutActive = Boolean(rootRect && (rootRect.width > 0 || rootRect.height > 0));

      if (!isElementVisible(el, layoutActive) || !isElementEnabled(el)) {
        outcomes.push({
          candidateId: instruction.candidateId,
          ok: false,
          reasonCode: 'UNSUPPORTED_CONTROL',
          reason: 'Field became disabled, readonly, or hidden before filling.',
        });
        continue;
      }

      if (!instruction.allowOverwrite && !isFieldEmpty(el)) {
        outcomes.push({
          candidateId: instruction.candidateId,
          ok: false,
          reasonCode: 'FIELD_NOT_EMPTY',
          reason: 'Field now contains a value and was left untouched.',
        });
        continue;
      }

      let targetValueToSet = instruction.value;

      if (el instanceof HTMLSelectElement) {
        const matched = resolveMatchingSelectOption(el, instruction.value);
        if (!matched) {
          outcomes.push({
            candidateId: instruction.candidateId,
            ok: false,
            reasonCode: 'OPTION_NOT_MATCHED',
            reason: 'No select option matches the approved value.',
          });
          continue;
        }
        targetValueToSet = matched.value;
        matched.selected = true;
      } else if (
        el instanceof HTMLInputElement &&
        el.type.toLowerCase() === 'date' &&
        !DATE_YYYY_MM_DD_PATTERN.test(instruction.value)
      ) {
        outcomes.push({
          candidateId: instruction.candidateId,
          ok: false,
          reasonCode: 'INVALID_FORMAT',
          reason: 'Date input requires YYYY-MM-DD format.',
        });
        continue;
      }

      setNativeValue(el, targetValueToSet);
      dispatchFieldEvents(el, targetValueToSet);

      await waitForFrameworkFlush();

      if (!el.isConnected || el.value !== targetValueToSet) {
        outcomes.push({
          candidateId: instruction.candidateId,
          ok: false,
          reasonCode: 'FILL_VERIFICATION_FAILED',
          reason: 'Page script rejected or reverted the inserted value.',
        });
        continue;
      }

      outcomes.push({
        candidateId: instruction.candidateId,
        ok: true,
        verifiedValue: el.value,
        reasonCode: null,
        reason: 'Filled and verified.',
      });
    }
  } finally {
    hooks?.onFillingChange?.(false);
  }

  const filledCount = outcomes.filter((o) => o.ok).length;
  const failedCount = outcomes.length - filledCount;

  // PRD: FormSaathi NEVER triggers form.submit() or clicks submit buttons.
  return {
    attemptedCount: outcomes.length,
    filledCount,
    failedCount,
    outcomes,
    formSubmitted: false,
  };
}
