# FormSaathi Browser Extension (Workstream 3)

Chrome and Microsoft Edge **Manifest V3** browser extension for FormSaathi (PRD v1.0, Part 3 of 3).

## Ownership & Boundaries

- Owns `apps/extension/**`.
- Consumes frozen shared DTOs/schemas from `packages/contracts` (`@formsaathi/contracts`).
- Does **not** call Gemini directly, store Gemini/API keys, connect to a database/object storage, decide profile values locally in Live API mode, or submit host forms automatically.

## Permissions Rationale

- `activeTab`: Inspects and fills eligible empty fields **only** on the active tab when the user opens the FormSaathi popup. Avoids requesting `<all_urls>`.
- `scripting`: Injects `content.js` on demand into the active tab.
- `storage`: Uses `chrome.storage.session` for short-lived sign-in session state/tokens (never `chrome.storage.local` for profile data or tokens), and `chrome.storage.local` solely for non-PII API/Web App URL settings and onboarding acknowledgement.
- `host_permissions` (`http://localhost/*`, `http://127.0.0.1/*`) & `optional_host_permissions` (`https://*/*`): Required for calling the authenticated FormSaathi `/api/v1` backend and web-app auth handoff.

## Build, Verify & Package

From `formsaathi/` root:

```bash
npm install
npm run build:contracts
npm run typecheck
npm run lint
npm run test
npm run package:extension
```

- Unpacked build directory: `apps/extension/dist`
- Downloadable release ZIP: `apps/extension/dist-zip/formsaathi-extension-v1.0.0.zip`

## Load Unpacked in Chrome / Microsoft Edge

1. Run `npm run build:contracts && npm run build:extension` (or unzip `apps/extension/dist-zip/formsaathi-extension-v1.0.0.zip`).
2. Open `chrome://extensions` (Chrome) or `edge://extensions` (Edge).
3. Enable **Developer mode**.
4. Click **Load unpacked** and select `apps/extension/dist`.
5. If testing the local HTML compatibility test page via `file://`, enable **Allow access to file URLs** on the extension's details page (or serve `apps/extension/test-page/index.html` over `http://localhost`).

## Compatibility Test Page & Mock API (Gate 3)

- Open `apps/extension/test-page/index.html` in Chrome/Edge.
- Open the FormSaathi popup -> **Settings** -> select **Mock API (Gate 3)** (or connect to your live Workstream 1/2 backend in **Live API** mode).
- Click **Sign in with Mock Profile (Gate 3)** to test `READY`, `REVIEW` (ambiguous certificate name or unconfirmed `full_name` split), `SKIPPED` (`FIELD_NOT_EMPTY`, `OPTION_NOT_MATCHED`, `NO_MATCHING_PROFILE_VALUE`), React-like controlled inputs, open Shadow DOM, dynamic fields, and excluded controls (radio, checkbox, password, OTP, CAPTCHA, feedback textarea).
