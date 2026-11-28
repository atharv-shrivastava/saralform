# FormSaathi — Workstream 2: Document Intelligence & AI Mapping

This repository implements **Part 2 of 3 (Workstream 2)** of the FormSaathi Product Requirements Document, along with the frozen shared contracts from Sections 6, 7, and 12 (`packages/contracts`) so the intelligence module builds, typechecks, lints, and passes unit/contract tests standalone.

## Owned Scope & Boundaries

- `packages/contracts/**` — Frozen shared Zod schemas, DTOs, enums, canonical field keys (37 keys across 7 groups), API success/error envelopes, and service interfaces (`ProfileReader`, `DocumentStorageReader`, `IntelligenceService`, `ExtractionReviewRepository`, `AuditEventRecorder`).
- `services/intelligence/**` — Document parsing/OCR, byte-signature MIME detection, normalization, evidence tracking, canonical alias dictionary, regex/format validators, curated RAG retrieval, full-name splitting rules, and server-side Gemini Interactions adapter (`@google/genai`).
- `apps/api/src/modules/intelligence/**` — Mountable Express routers (`POST /api/v1/intelligence/form-map`, `GET /api/v1/intelligence/health`, `GET /api/v1/documents/:id/extraction`, `PATCH /api/v1/documents/:id/extraction/review`) with auth verification, rate limiting, and PII-safe audit hooks.

Explicitly out of scope (Workstream 1 & 3): web application (`apps/web`), browser extension (`apps/extension`), database migrations/auth provider (`packages/db`), and standalone API server entrypoints.

## Module Interface (Workstream 1 Integration)

```ts
import express from "express";
import { createIntelligenceModule } from "@formsaathi/api-intelligence/intelligence";

const app = express();
app.use(express.json());

const intelligence = createIntelligenceModule({
  profileReader,            // Workstream 1 ProfileReader implementation
  documentStorageReader,    // Workstream 1 DocumentStorageReader implementation
  extractionRepository,     // Optional Workstream 1 ExtractionReviewRepository
  resolveAuthenticatedUser, // Reads verified req.user.id (never req.body.userId)
  auditRecorder             // Optional PII-safe audit hook
});

app.use("/api/v1/intelligence", intelligence.intelligenceRouter);
if (intelligence.documentExtractionRouter) {
  app.use("/api/v1/documents", intelligence.documentExtractionRouter);
}
```

## Server Environment Keys

See `.env.example` for placeholders (never commit real secrets or place them in browser/extension code):

| Key | Purpose | Default |
|---|---|---|
| `GEMINI_API_KEY` | Server-only Gemini API credential | unset (deterministic fallback remains active) |
| `GEMINI_MODEL` | Gemini model ID for extraction/mapping | `gemini-4-hydrogen` |
| `GEMINI_TIMEOUT_MS` | Per-request Gemini timeout (ms) | `20000` |
| `GEMINI_MAX_RETRIES` | Retry count on transient/429 failures | `2` |
| `INTELLIGENCE_READY_CONFIDENCE_THRESHOLD` | Minimum confidence for `READY` | `0.90` |
| `INTELLIGENCE_REVIEW_CONFIDENCE_THRESHOLD` | Minimum confidence for `REVIEW` | `0.70` |
| `INTELLIGENCE_MAX_FILE_SIZE_BYTES` | Max uploaded document bytes | `10485760` |
| `INTELLIGENCE_MAX_PDF_PAGES` | Max allowed PDF pages | `25` |
| `INTELLIGENCE_MAX_XLSX_SHEETS` | Max allowed XLSX sheets | `10` |
| `INTELLIGENCE_MAX_XLSX_CELLS_PER_SHEET` | Max parsed cells per XLSX sheet | `5000` |
| `INTELLIGENCE_PROCESSING_TIMEOUT_MS` | Fetch/processing timeout (ms) | `30000` |
| `INTELLIGENCE_RATE_LIMIT_WINDOW_MS` | Rate-limit sliding window (ms) | `60000` |
| `INTELLIGENCE_RATE_LIMIT_MAX_REQUESTS` | Max requests per user per window | `30` |

## Commands

```bash
npm run build
npm run typecheck
npm run lint
npm test
```
