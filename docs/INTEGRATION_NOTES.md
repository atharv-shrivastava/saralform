# Workstream 1 Integration Notes — Core Platform & Web Application

## 1. Repository Discovery & Preserved Stack
- **Repository:** `saralform` (working label per PRD Page 1: *"Any alternate working label such as SaralForm should be treated as a naming decision only; it does not change the product scope or architecture."*).
- **Preserved Stack:**
  - **Frontend:** `frontend/` — React 18 + Vite + TypeScript + Tailwind CSS + React Router + React Hook Form + Zod.
  - **Backend API:** `backend/` — Python 3.15 + FastAPI + SQLAlchemy 2 + Alembic + bcrypt + python-jose (JWT).
  - **Database:** SQLite (`sqlite:///./saralform.db`) for zero-config local dev / PostgreSQL via `DATABASE_URL` + `docker-compose.yml` for production.
  - **Shared Contracts:** `packages/contracts/` — TypeScript + Zod schemas + frozen `spec.json` shared across TypeScript and Python (`backend/app/contracts/__init__.py`).

---

## 2. Database Schema & Migrations
- Single Alembic migration history in `backend/alembic/versions/0e26492943a1_core_platform_schema.py`.
- Implements all PRD Section 6.1 entities plus session/conflict/audit support:
  `users`, `user_sessions`, `extension_handoff_codes`, `user_profiles`, `profile_field_values`, `profile_value_audit`, `field_conflicts`, `documents`, `document_extractions`, `document_field_values`, `field_aliases`, `processing_jobs`, `applications`, `application_requirements`, `application_documents`, `audit_events`.

---

## 3. Environment Keys
See `.env.example` and `backend/.env.example`:
- `DATABASE_URL`
- `SECRET_KEY`, `ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `SIGNED_URL_TTL_SECONDS`
- `UPLOAD_DIR`, `MAX_FILE_SIZE_MB` (default `20`), `MAX_PDF_PAGES` (default `50`)
- `AUTH_RATE_LIMIT_PER_MIN`, `UPLOAD_RATE_LIMIT_PER_MIN`, `INTELLIGENCE_RATE_LIMIT_PER_MIN`
- `GEMINI_API_KEY`, `OPENAI_API_KEY`, `OCR_ENGINE`, `CONFIDENCE_READY_MIN`, `CONFIDENCE_REVIEW_MIN` (server-side only; never exposed to `frontend/` or extension)
- `VITE_API_BASE_URL` (defaults to `http://localhost:8000/api/v1`)

---

## 4. Extension Build Output Path (Workstream 3 Handoff)
- Browser extension onboarding is live at `/extension` in the web app (`frontend/src/pages/dashboard/ExtensionPage.tsx`).
- Expected Workstream 3 packaged output paths documented in onboarding:
  - Unpacked Chrome/Edge MV3 directory: `apps/extension/.output/chrome-mv3`
  - Versioned release ZIP: `apps/extension/.output/chrome-mv3-prod.zip`
- Extension authenticates via `POST /api/v1/auth/extension-handoff` (in web app) -> `POST /api/v1/auth/extension-exchange` (in extension).

---

## 5. Exact Build & Verification Commands

- **Build shared contracts:** `npm run build:contracts`
- **Test shared contracts:** `npm run test:contracts`
- **Run backend Alembic migration:** `cd backend && .\venv\Scripts\alembic.exe upgrade head`
- **Run backend test suite:** `cd backend && .\venv\Scripts\pytest.exe -v`
- **Type-check & build web app:** `npm run build`
- **Run backend locally:** `cd backend && .\venv\Scripts\uvicorn.exe app.main:app --reload --port 8000`
- **Run frontend locally:** `npm run dev`
