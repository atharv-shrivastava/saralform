# FormSaathi / SaralForm — Frozen v1 API & Integration Contract

**Contract Version:** `1.0.0`  
**Base URL Prefix:** `/api/v1`  
**Source of Truth Schema:** [`packages/contracts/spec.json`](../packages/contracts/spec.json)

---

## 1. Conventions

- **Authentication:** `Authorization: Bearer <JWT>` verified server-side on every private route. User identity (`user_id`) and session (`jti`) are always derived from the verified token and checked against `user_sessions.revoked_at`.
- **Success Envelope:**
  ```json
  {
    "data": {},
    "requestId": "req_..."
  }
  ```
- **Error Envelope:**
  ```json
  {
    "error": {
      "code": "UNAUTHENTICATED",
      "message": "Human-readable explanation",
      "details": []
    },
    "requestId": "req_..."
  }
  ```
- **Dates:** ISO 8601 UTC (`YYYY-MM-DDTHH:MM:SSZ`) for timestamps; `YYYY-MM-DD` for date-only facts.

---

## 2. Core Endpoints (Workstream 1 + Mounted Workstream 2 Stub)

| Method & Route | Owner | Purpose |
|---|---|---|
| `GET /api/v1/health` | WS1 | API, DB, storage, and Intelligence provider readiness check |
| `POST /api/v1/auth/register` | WS1 | Create isolated user, `user_profiles`, initial verified `full_name`/`email`, and session |
| `POST /api/v1/auth/login` | WS1 | Sign in with email/username + password |
| `POST /api/v1/auth/token` | WS1 | OAuth2 password-form token endpoint for OpenAPI/Swagger |
| `POST /api/v1/auth/logout` | WS1 | Revoke current Bearer session |
| `POST /api/v1/auth/forgot-password` | WS1 | Generic password-recovery request |
| `POST /api/v1/auth/extension-handoff` | WS1 | Issue 5-minute one-time extension pairing code (`AUTH-04`) |
| `POST /api/v1/auth/extension-exchange` | WS1 | Exchange pairing code for an `extension`-scoped Bearer session |
| `GET /api/v1/me` | WS1 | Authenticated user summary, profile completeness, pending review & conflict counts, upload limits |
| `GET /api/v1/profile` | WS1 | General Profile fields, canonical catalog, derived name-split suggestions, and separate `documentSpecificFacts` |
| `PATCH /api/v1/profile` | WS1 | Update General Profile fields with `USER_VERIFIED` provenance and `profile_value_audit` trail |
| `GET /api/v1/profile/conflicts` | WS1 | List `OPEN` and `RESOLVED` field conflicts |
| `POST /api/v1/profile/conflicts/:id/resolve` | WS1 | Resolve conflict (`KEEP_CURRENT`, `REPLACE_WITH_NEW`, `KEEP_DOCUMENT_SPECIFIC`, `MARK_BOTH_REVIEW`) |
| `GET /api/v1/documents` | WS1 | List user-owned documents (`?search=`, `?category=`, `?status=`) |
| `POST /api/v1/documents` | WS1 | Multipart upload (also `/upload` alias); validates magic bytes, size (20 MB), PDF pages (50); returns **HTTP 202** + `jobId` |
| `GET /api/v1/documents/:id` | WS1 | Document metadata, jobs, and short-lived signed `previewUrl` |
| `GET /api/v1/documents/:id/content` | WS1 | Stream private binary via signed `?token=` or Bearer JWT (`no-store`, `nosniff`) |
| `PATCH /api/v1/documents/:id` | WS1 | Rename or recategorise owned document |
| `POST /api/v1/documents/:id/reprocess` | WS1 | Idempotently queue a new extraction job (**HTTP 202**) |
| `DELETE /api/v1/documents/:id` | WS1 | Remove document, linked extraction records, and active storage binary |
| `GET /api/v1/documents/:id/extraction` | WS1+WS2 | Return latest extraction run and candidate `document_field_values` |
| `POST /api/v1/documents/:id/extraction/candidates` | WS1 | Manual field entry fallback when `EXTRACTION_NO_TEXT` occurs |
| `PATCH /api/v1/documents/:id/extraction/review` | WS1+WS2 | Save edits/approvals/rejections/document-only flags and deliberate `promoteToProfile` |
| `POST /api/v1/intelligence/form-map` | WS2 (WS1 stub) | Map eligible empty form controls (`READY` / `REVIEW` / `SKIPPED`); rejects `password`/`file`/`hidden`/`submit`/`radio`/`checkbox` |
| `GET /api/v1/applications/templates` | WS1 | Curated reference document checklist templates |
| `GET /api/v1/applications` | WS1 | List applications with live vault missing-document comparison |
| `POST /api/v1/applications` | WS1 | Create application tracker & checklist |
| `GET/PATCH/DELETE /api/v1/applications/:id` | WS1 | Inspect, update user-managed status/notes, or delete application |
| `POST /api/v1/applications/:id/requirements` | WS1 | Add custom checklist requirement |
| `POST /api/v1/applications/:id/documents` | WS1 | Link vault document to checklist item with `userConfirmed` |
| `GET /api/v1/privacy/overview` | WS1 | Permissions, retention caveats, sessions, and PII-free `audit_events` |
| `POST /api/v1/audit-events` | WS1 | Record allowed safe client/extension audit events (sanitizes raw PII keys) |
| `POST /api/v1/privacy/sessions/:id/revoke` | WS1 | Revoke a specific active session |
| `POST /api/v1/privacy/sessions/revoke-others` | WS1 | Revoke all sessions except the current one |
| `GET /api/v1/privacy/export` | WS1 | Download JSON export of user-owned records |
| `DELETE /api/v1/privacy/account` | WS1 | Delete account, profile, documents, extractions, jobs, apps, sessions, and active storage objects |

---

## 3. Workstream 2 Integration Interfaces

Workstream 2 plugs into Workstream 1 without creating a second backend, user table, or database client:

- **TypeScript contracts:** [`packages/contracts/src/interfaces.ts`](../packages/contracts/src/interfaces.ts)
- **Python contracts & adapters:** [`backend/app/modules/intelligence/contracts.py`](../backend/app/modules/intelligence/contracts.py)
- **Registration hook:** [`backend/app/modules/intelligence/registry.py`](../backend/app/modules/intelligence/registry.py)

```python
from app.modules.intelligence.registry import register_intelligence_service
from my_workstream2_pkg import GeminiIntelligenceService

register_intelligence_service(lambda profile_reader: GeminiIntelligenceService(profile_reader))
```

1. `SqlAlchemyProfileReader.get_approved_values(user_id, keys?)` returns **only** `USER_VERIFIED` or `DOCUMENT_VERIFIED` General Profile values.
2. `LocalDocumentStorageReader.get_owned_document_for_processing(user_id, document_id)` enforces ownership and yields a short-lived `privateReadUrl` + `storagePath`.
3. `POST /api/v1/intelligence/form-map` automatically enforces `ALLOWED_INPUT_TYPES`, rejects `EXCLUDED_INPUT_TYPES` with `UNSUPPORTED_PAGE_CONTEXT`, applies per-user rate limits, and wraps output in the standard envelope.
