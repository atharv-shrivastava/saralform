# SaralForm (FormSaathi Core Platform)
> **Document-Aware Assistant for Preparing & Filling Online Forms**

SaralForm (FormSaathi Workstream 1) implements the core web application, authenticated FastAPI backend (`/api/v1`), frozen shared contracts (`packages/contracts`), Alembic database schema, private document vault, General Profile vs Document-Specific separation, review queue, conflict resolution, application tracker with missing-document detection, extension sign-in handoff, and Privacy Centre.

---

## Architecture & Module Boundaries

- **`packages/contracts/`** — Frozen v1 canonical field keys (`spec.json`), status enums, error codes, Zod schemas, and `ProfileReader` / `DocumentStorageReader` / `IntelligenceService` interfaces.
- **`backend/app/modules/`**:
  - `auth/` — Registration, JWT login, OAuth2 token endpoint, session-backed logout, one-time browser extension handoff (`POST /api/v1/auth/extension-handoff` & `/extension-exchange`).
  - `profile/` — `GET /api/v1/me`, `GET/PATCH /api/v1/profile`, `ProfileValueAudit`, derived name-split suggestions, and conflict management (`GET /api/v1/profile/conflicts`, `POST /api/v1/profile/conflicts/:id/resolve`).
  - `documents/` — Magic-byte MIME validation (`PDF, JPG/JPEG, PNG, WEBP, DOCX, XLSX, TXT`), 20 MB & 50-page PDF limits, private user-isolated storage with short-lived HMAC-signed preview URLs, SHA-256 duplicate checksum detection, HTTP `202` async processing job lifecycle, extraction review & deliberate `promoteToProfile`, and manual candidate fallback.
  - `applications/` — User-managed application tracker (`NOT_STARTED` .. `ABANDONED`), curated reference checklists, and live missing-document evaluation against the vault.
  - `privacy/` — Permissions summary, PII-free `audit_events`, active session revocation, JSON data export, and confirmed account/storage deletion.
  - `intelligence/` — `SqlAlchemyProfileReader`, `LocalDocumentStorageReader`, `Workstream2StubIntelligenceService`, and `POST /api/v1/intelligence/form-map` mounting point for Workstream 2.
- **`frontend/`** — Responsive React 18 + TypeScript + Vite + Tailwind web application covering Landing, Sign in/Sign up/Forgot Password, Dashboard Overview, General Profile, Private Document Vault, Document Review Queue, Conflicts, Applications, Extension Onboarding, and Privacy Centre.

---

## Quick Start

### 1. Database Migration & Backend
```bash
cd backend
.\venv\Scripts\alembic.exe upgrade head
.\venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```
API docs: `http://localhost:8000/api/v1/docs`

### 2. Frontend Web App
```bash
npm run dev
```
Web app: `http://localhost:5173`

### 3. Tests & Builds
```bash
npm run test:contracts
npm run build
cd backend && .\venv\Scripts\pytest.exe -v
```

See [docs/API_CONTRACT.md](docs/API_CONTRACT.md) and [docs/INTEGRATION_NOTES.md](docs/INTEGRATION_NOTES.md) for Workstream 2 & Workstream 3 integration details.
