import { describe, expect, it } from 'vitest';
import { scanDocument } from '../src/content/scanner';

function createDoc(html: string): Document {
  const parser = new DOMParser();
  return parser.parseFromString(`<!doctype html><html><head><title>Test Portal</title></head><body>${html}</body></html>`, 'text/html');
}

describe('content/scanner — detection and exclusion policy', () => {
  it('detects eligible empty inputs and resolves labels and section headings', () => {
    const doc = createDoc(`
      <form>
        <fieldset>
          <legend>Personal Details</legend>
          <label for="fname">Applicant Given Name</label>
          <input id="fname" name="applicant_fname" type="text" autocomplete="given-name" required />
          <label>Email Address <input name="email" type="email" /></label>
          <input aria-label="Phone Number" name="phone" type="tel" />
          <input name="dob" type="date" aria-labelledby="dobLabel" />
          <span id="dobLabel">Date of Birth</span>
        </fieldset>
      </form>
    `);

    const { scanResult } = scanDocument(doc);
    expect(scanResult.fields).toHaveLength(4);
    expect(scanResult.fields[0]).toMatchObject({
      candidateId: 'field-001',
      label: 'Applicant Given Name',
      name: 'applicant_fname',
      inputType: 'text',
      autocomplete: 'given-name',
      required: true,
      sectionHeading: 'Personal Details',
    });
    expect(scanResult.fields[1]).toMatchObject({
      label: 'Email Address',
      inputType: 'email',
    });
    expect(scanResult.fields[2]).toMatchObject({
      label: 'Phone Number',
      inputType: 'tel',
    });
    expect(scanResult.fields[3]).toMatchObject({
      label: 'Date of Birth',
      inputType: 'date',
    });
  });

  it('excludes radio, checkbox, password, hidden, file, submit, OTP, CAPTCHA, payment, disabled, readonly, and invisible controls', () => {
    const doc = createDoc(`
      <form>
        <input type="radio" name="gender" value="M" />
        <input type="checkbox" name="agree" value="yes" />
        <input type="password" name="pwd" />
        <input type="hidden" name="csrf" value="abc" />
        <input type="file" name="upload" />
        <input type="submit" value="Submit" />
        <input type="reset" value="Reset" />
        <input type="button" value="Click" />
        <input type="text" name="otp_code" autocomplete="one-time-code" />
        <input type="text" name="captcha_value" />
        <input type="text" name="card_cvv" autocomplete="cc-csc" />
        <input type="text" name="credit_card_number" />
        <input type="text" name="disabled_name" disabled />
        <input type="text" name="readonly_name" readonly />
        <input type="text" name="hidden_field" style="display: none" />
        <div contenteditable="true">Rich text editor</div>
        <input type="text" name="first_name" aria-label="First Name" />
      </form>
    `);

    const { scanResult } = scanDocument(doc);
    expect(scanResult.fields).toHaveLength(1);
    expect(scanResult.fields[0]?.name).toBe('first_name');
    expect(scanResult.localSkipped).toHaveLength(0);
    expect(scanResult.excludedControlCount).toBeGreaterThanOrEqual(15);
  });

  it('excludes feedback/comment textareas but allows structured address textarea', () => {
    const doc = createDoc(`
      <form>
        <label for="fb">Feedback and Comments</label>
        <textarea id="fb" name="feedback"></textarea>

        <label for="notes">Additional Remarks</label>
        <textarea id="notes" name="remarks"></textarea>

        <label for="generic">Tell us about yourself</label>
        <textarea id="generic" name="bio_essay"></textarea>

        <label for="addr">Residential Address</label>
        <textarea id="addr" name="residential_address"></textarea>
      </form>
    `);

    const { scanResult } = scanDocument(doc);
    expect(scanResult.fields).toHaveLength(1);
    expect(scanResult.fields[0]).toMatchObject({
      name: 'residential_address',
      inputType: 'textarea',
      label: 'Residential Address',
    });
  });

  it('skips non-empty text and select inputs locally without sending their values', () => {
    const doc = createDoc(`
      <form>
        <label for="city">City</label>
        <input id="city" name="city" type="text" value="Jaipur" />

        <label for="state">State</label>
        <select id="state" name="state">
          <option value="">-- Select --</option>
          <option value="RJ" selected>Rajasthan</option>
        </select>

        <label for="country">Country</label>
        <select id="country" name="country">
          <option value="">-- Select --</option>
          <option value="India">India</option>
        </select>
      </form>
    `);

    const { scanResult } = scanDocument(doc);
    expect(scanResult.fields).toHaveLength(1);
    expect(scanResult.fields[0]?.name).toBe('country');
    expect(scanResult.fields[0]?.options).toEqual([{ label: 'India', value: 'India' }]);

    expect(scanResult.localSkipped).toHaveLength(2);
    expect(scanResult.localSkipped[0]).toMatchObject({
      label: 'City',
      reasonCode: 'FIELD_NOT_EMPTY',
    });
    expect(scanResult.localSkipped[1]).toMatchObject({
      label: 'State',
      reasonCode: 'FIELD_NOT_EMPTY',
    });
    // Ensure existing value "Jaipur" is never included in serialized payload
    expect(JSON.stringify(scanResult)).not.toContain('Jaipur');
  });

  it('scans open Shadow DOM and gracefully skips inaccessible iframes', () => {
    const doc = createDoc(`<div id="host"></div>`);
    const host = doc.getElementById('host')!;
    const shadow = host.attachShadow({ mode: 'open' });
    const label = doc.createElement('label');
    label.textContent = 'Postal Code';
    const input = doc.createElement('input');
    input.name = 'postal_code';
    input.type = 'text';
    label.appendChild(input);
    shadow.appendChild(label);

    // Simulate an inaccessible/cross-origin iframe whose contentDocument is null
    const iframe = doc.createElement('iframe');
    iframe.title = 'Payment Gateway Frame';
    Object.defineProperty(iframe, 'contentDocument', { get: () => null });
    doc.body.appendChild(iframe);

    const { scanResult } = scanDocument(doc);
    expect(scanResult.fields).toHaveLength(1);
    expect(scanResult.fields[0]?.name).toBe('postal_code');
    expect(scanResult.unsupportedContexts).toHaveLength(1);
    expect(scanResult.unsupportedContexts[0]).toMatchObject({
      label: 'Payment Gateway Frame',
      reasonCode: 'UNSUPPORTED_PAGE_CONTEXT',
    });
  });
});
