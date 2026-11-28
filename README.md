# Saral Form

**Saral Form** is a document-aware assistant for preparing and filling online forms. The repository combines three workstreams into one application while keeping their runtime boundaries explicit.

## Architecture

| Workstream | Code | Responsibility |
|---|---|---|
| WS1: Core platform | `frontend/`, `backend/` | React web app, FastAPI public API, authentication, profile, document vault, applications, privacy, database and persistence |
| WS2: Document intelligence | `services/intelligence/`, `apps/api/` | TypeScript parsing, OCR/document extraction, Gemini-backed mapping and a private internal HTTP service |
| WS3: Browser extension | `apps/extension/` | Chrome/Edge MV3 field detection, review-first autofill, secure session storage and authenticated API client |
| Shared contracts | `packages/contracts/` | Canonical TypeScript/Zod schemas and `spec.json` consumed by the Python backend |

FastAPI is the **only public application API**. The TypeScript intelligence service runs privately and is called by FastAPI using a shared server-to-server token. The extension communicates with FastAPI, never directly with Gemini or the private intelligence service.

The Python OCR implementation remains available as an explicit local fallback. Set both `INTELLIGENCE_SERVICE_URL` and `INTELLIGENCE_INTERNAL_TOKEN` in `backend/.env` to route document extraction and form mapping through the TypeScript intelligence service.

## Repository layout

```text
saralform/
├── apps/
│   ├── api/                  # Private TypeScript intelligence HTTP service
│   └── extension/            # Chrome / Edge browser extension
├── backend/                  # FastAPI core API and Alembic migrations
├── frontend/                 # React + Vite web application
├── packages/
│   └── contracts/            # Shared Zod contracts + Python-readable spec.json
├── services/
│   └── intelligence/         # TypeScript extraction and mapping engine
├── docs/
├── .env.example
└── package.json
```

## Local development

### 1. Install JavaScript dependencies

From the repository root:

```bash
npm install
```

The root npm workspaces include the contracts, intelligence service, internal API package, extension and web frontend.

### 2. Start the FastAPI core backend

```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS / Linux:
# source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env
python -m uvicorn app.main:app --reload --port 8000
```

On macOS/Linux, replace `copy .env.example .env` with `cp .env.example .env`.

API docs: `http://localhost:8000/api/v1/docs`.

### 3. Start the web frontend

In a second terminal, from the repository root:

```bash
npm run dev:web
```

The web app runs at `http://localhost:5173`. Set `VITE_API_BASE_URL=http://localhost:8000/api/v1` in `frontend/.env` when needed.

### 4. Start the TypeScript intelligence service

Copy the root environment template to `.env` and set a random `INTELLIGENCE_INTERNAL_TOKEN` there. Put the same token in `backend/.env`. Configure `GEMINI_API_KEY` only in the root server environment when Gemini is enabled.

Windows: `copy .env.example .env`. macOS/Linux: `cp .env.example .env`.

From the repository root:

```bash
npm run build:contracts
npm run build:intelligence
npm run build:api
npm run start:intelligence
```

The private service listens on port `3100`. Configure `INTELLIGENCE_SERVICE_URL=http://127.0.0.1:3100` in `backend/.env` and keep `CORE_API_INTERNAL_URL=http://127.0.0.1:8000`. Do not expose port 3100 publicly; production deployment should use private service networking.

When the remote URL is blank, FastAPI uses its Python intelligence implementation instead.

### 5. Build the browser extension

```bash
npm run build:extension
```

Load `apps/extension/dist` through `chrome://extensions` or `edge://extensions` with Developer mode enabled. The extension defaults to the FastAPI API at `http://localhost:8000`.

For live sign-in, open the web app's **Extension** page, generate a one-time pairing code, and enter it in the extension popup. The backend exchanges the code for an extension-scoped session.

## Quality checks

```bash
npm run typecheck
npm run lint
npm test
npm run test:python
npm run build
```

## Security boundaries

- Real credentials belong only in ignored local `.env` files or deployment secret stores.
- Never commit `.env`, API keys, JWT secrets, private document URLs, user documents or database files.
- The extension stores its short-lived access token in `chrome.storage.session`, not profile data in extension storage.
- The extension only fills eligible fields after explicit user action. It excludes password, OTP, CAPTCHA, file, radio, checkbox and feedback controls. It never submits the host form.
- FastAPI remains responsible for user authentication, document ownership, signed URLs, approved profile data and persistence.
- The internal Node service accepts requests only with `INTELLIGENCE_INTERNAL_TOKEN` and only fetches documents from the configured core API origin.

## Integration status

The `integration/saralform-v1` branch is the integration workspace. Original workstream branches remain unchanged as recovery points. The code still requires a full local install/build/test cycle and deployment configuration before it should be treated as production-ready.
