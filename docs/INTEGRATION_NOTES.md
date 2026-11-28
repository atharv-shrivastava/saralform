# Saral Form Integration Notes

## Runtime ownership

- **Public HTTP API:** FastAPI in `backend/`.
- **Web client:** React/Vite in `frontend/`.
- **Internal intelligence:** Node/TypeScript service in `apps/api/src/server.ts`, using the engine in `services/intelligence/`.
- **Browser client:** MV3 extension in `apps/extension/`.
- **Contracts:** TypeScript/Zod schemas in `packages/contracts/src/`; sibling `packages/contracts/spec.json` is read by Python.

There is deliberately no direct Python import of the TypeScript package and no second public API. FastAPI validates the user's JWT and document ownership, obtains only approved profile values, creates a short-lived signed document URL, and then calls the private Node service.

## Internal endpoints

The Node service exposes only internal endpoints:

- `GET /internal/health`
- `POST /internal/form-map`
- `POST /internal/extract`

All require `Authorization: Bearer <INTELLIGENCE_INTERNAL_TOKEN>`. The token must be at least 32 characters. The extraction endpoint only accepts a URL whose origin equals `CORE_API_INTERNAL_URL`; it must never be exposed to untrusted clients.

FastAPI enables the remote adapter only when both `INTELLIGENCE_SERVICE_URL` and `INTELLIGENCE_INTERNAL_TOKEN` are configured. If both are blank, the existing Python engine remains the local development fallback. If only one is configured, the adapter fails clearly rather than silently using a different engine.

## Profile and document data flow

1. The extension sends form metadata to FastAPI using its extension-scoped bearer token.
2. FastAPI validates eligible controls and obtains approved values from its own database.
3. FastAPI calls Node with the verified user ID, form fields and approved values.
4. Node performs semantic/deterministic mapping and returns the result.
5. For document extraction, FastAPI creates an owner-bound short-lived signed document URL and passes it to Node.
6. Node fetches the private document from the configured core API origin and returns structured extraction candidates.
7. FastAPI persists the candidates as pending review. Extraction never directly promotes values into the General Profile.

## Shared contracts and compatibility

- Keep canonical field keys, status enums, error codes and input-control rules synchronized in TypeScript schemas and `spec.json`.
- `select-one` is included as a browser-facing control type; the Python API accepts it rather than rejecting HTML select elements.
- Extension audit event names (`EXTENSION_SCAN`, `EXTENSION_FILL_SAFE`, `EXTENSION_FILL_REVIEW`) are accepted by the backend safe-audit allowlist.
- Extension sign-in uses the backend's one-time `/api/v1/auth/extension-handoff` and `/api/v1/auth/extension-exchange` flow. It does not require a custom `/extension-auth` route.

## Deployment requirements

- Deploy FastAPI as the only public API.
- Deploy the Node intelligence service as a private service, not a public user-facing API.
- Set identical `INTELLIGENCE_INTERNAL_TOKEN` secrets on FastAPI and Node.
- Set `INTELLIGENCE_SERVICE_URL` on FastAPI to the Node service's private URL.
- Set `CORE_API_INTERNAL_URL` on Node to the private FastAPI origin so signed document URLs are reachable.
- Configure provider keys only on the server that executes the provider call.
- Configure CORS for the web frontend and browser extension origin explicitly. Do not use a wildcard for credentialed authenticated requests.

## Known limitations to verify

- The existing Python and TypeScript OCR implementations remain in the repository. The remote adapter routes extraction through TypeScript only when explicitly enabled; Python remains the local fallback during integration.
- Provider availability, OCR quality, file-format coverage, signed URL reachability and cross-service timeouts must be tested in the actual deployment network.
- Production use requires secret rotation, database/storage backups, privacy review and end-to-end authorization tests.
