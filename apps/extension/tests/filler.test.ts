import { describe, expect, it, vi } from 'vitest';
import { fillCandidateFields } from '../src/content/filler';
import { scanDocument } from '../src/content/scanner';

function createDoc(html: string): Document {
  const parser = new DOMParser();
  return parser.parseFromString(`<!doctype html><html><body>${html}</body></html>`, 'text/html');
}

describe('content/filler — safe native filling and verification', () => {
  it('fills inputs with native setter, fires input/change/blur events, and never submits the form', async () => {
    const doc = createDoc(`
      <form id="f">
        <label for="first">First Name</label>
        <input id="first" name="first_name" type="text" />
        <label for="state">State</label>
        <select id="state" name="state">
          <option value="">-- Select --</option>
          <option value="Rajasthan">Rajasthan</option>
        </select>
        <button type="submit">Submit</button>
      </form>
    `);

    const form = doc.getElementById('f') as HTMLFormElement;
    const submitSpy = vi.fn((e: Event) => e.preventDefault());
    form.addEventListener('submit', submitSpy);

    const firstInput = doc.getElementById('first') as HTMLInputElement;
    const events: string[] = [];
    firstInput.addEventListener('input', () => events.push('input'));
    firstInput.addEventListener('change', () => events.push('change'));
    firstInput.addEventListener('blur', () => events.push('blur'));

    // Simulate React controlled input persisting state across rerender
    let controlledVal = '';
    firstInput.addEventListener('input', (e) => {
      controlledVal = (e.target as HTMLInputElement).value;
      firstInput.value = controlledVal;
    });

    const { scanResult, elementMap } = scanDocument(doc);
    expect(scanResult.fields).toHaveLength(2);

    const summary = await fillCandidateFields(
      [
        { candidateId: 'field-001', value: 'Asha', expectedInputType: 'text' },
        { candidateId: 'field-002', value: 'Rajasthan', expectedInputType: 'select-one' },
      ],
      elementMap
    );

    expect(summary.formSubmitted).toBe(false);
    expect(submitSpy).not.toHaveBeenCalled();
    expect(summary.filledCount).toBe(2);
    expect(summary.failedCount).toBe(0);
    expect(firstInput.value).toBe('Asha');
    expect(controlledVal).toBe('Asha');
    expect(events).toEqual(['input', 'change', 'blur']);
  });

  it('reports FILL_VERIFICATION_FAILED if a page script reverts the inserted value', async () => {
    const doc = createDoc(`
      <form>
        <label for="locked">First Name</label>
        <input id="locked" name="first_name" type="text" />
      </form>
    `);
    const locked = doc.getElementById('locked') as HTMLInputElement;
    locked.addEventListener('input', () => {
      locked.value = '';
    });

    const { elementMap } = scanDocument(doc);
    const summary = await fillCandidateFields(
      [{ candidateId: 'field-001', value: 'Asha', expectedInputType: 'text' }],
      elementMap
    );

    expect(summary.filledCount).toBe(0);
    expect(summary.failedCount).toBe(1);
    expect(summary.outcomes[0]?.reasonCode).toBe('FILL_VERIFICATION_FAILED');
  });

  it('returns OPTION_NOT_MATCHED for non-matching select and INVALID_FORMAT for bad date', async () => {
    const doc = createDoc(`
      <form>
        <label for="district">District</label>
        <select id="district" name="district">
          <option value="">-- Select --</option>
          <option value="Pune">Pune</option>
        </select>
        <label for="dob">Date of Birth</label>
        <input id="dob" name="date_of_birth" type="date" />
      </form>
    `);

    const { elementMap } = scanDocument(doc);
    const summary = await fillCandidateFields(
      [
        { candidateId: 'field-001', value: 'Jaipur', expectedInputType: 'select-one' },
        { candidateId: 'field-002', value: '14/05/1998', expectedInputType: 'date' },
      ],
      elementMap
    );

    expect(summary.filledCount).toBe(0);
    expect(summary.failedCount).toBe(2);
    expect(summary.outcomes[0]?.reasonCode).toBe('OPTION_NOT_MATCHED');
    expect(summary.outcomes[1]?.reasonCode).toBe('INVALID_FORMAT');
  });
});
