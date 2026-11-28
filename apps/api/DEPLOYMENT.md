# Standalone API host (deployment adapter)

This host makes Workstream 2's intelligence module deployable as a Node.js web service. It does **not** replace Workstream 1's account, document-vault, storage, or database backend.

## Runtime

- Node.js 22+
- Build: \`npm ci && npm run build\`
- Start: \`node apps/api/server.mjs\`
- Health: \`GET /health\`
- Intelligence health: \`GET /api/v1/intelligence/health\`
- Form mapping: \`POST /api/v1/intelligence/form-map\`

## Required environment

| Variable | Purpose |
|---|---|
| \`SUPABASE_URL\` | Supabase project URL used to verify access tokens through \`/auth/v1/user\`. |
| \`SUPABASE_ANON_KEY\` | Public/anon key used only for Supabase Auth user verification. Never put a service-role key here. |
| \`CORE_API_URL\` | Base URL of Workstream 1's deployed API. |
| \`CORE_PROFILE_PATH\` | Optional path for its approved-profile endpoint. Defaults to \`/api/v1/profile/approved-values\`. |
| \`GEMINI_API_KEY\` | Optional server-side Gemini key. Keep it in Render environment settings, never in source control or the browser. |
| \`GEMINI_MODEL\` | Optional Gemini model override. The intelligence module supplies its own default. |
| \`ALLOWED_ORIGINS\` | Comma-separated exact website/extension origins allowed by CORS. No wildcard is enabled by default. |

The approved-profile endpoint must accept the caller's Supabase Bearer token, derive the user from that verified session (never from a query/body user ID), and return either an array or \`{ "values": [...] }\` / \`{ "data": [...] }\` / \`{ "data": { "values": [...] } }\`. Each returned item must use the Workstream 2 \`ApprovedProfileValue\` shape and a \`USER_VERIFIED\` or \`DOCUMENT_VERIFIED\` verification status. The adapter filters out unverified or malformed values.

A missing profile service causes form mapping to return HTTP 503. The server does not silently map against an empty profile. A missing Supabase configuration also fails closed. Gemini is optional; deterministic aliases/RAG can still operate, and ambiguous AI-only mappings remain unresolved.

## Security and integration notes

- Supabase validates every Bearer token. The user ID is taken from the verified Supabase response, never from request JSON.
- The token is forwarded server-to-server to Workstream 1 so that the core API can enforce ownership and return only that user's approved facts.
- No service-role key, database password, or Gemini key is embedded in frontend code.
- CORS is deny-by-default when an Origin header is present. Set \`ALLOWED_ORIGINS\` to exact origins, including scheme and port where applicable.
- The 1 MB JSON request limit and intelligence module's per-user rate limiter remain enabled.
- Document extraction review endpoints are not mounted because this repository does not include Workstream 1's persistence repository.
- Before production use with real identity documents, complete Workstream 1 integration, security review, privacy review, and end-to-end tests.

## Render

Create a Node web service from this repository and branch \`deploy/standalone-intelligence-api\`:

- Region: Singapore
- Build command: \`npm ci && npm run build\`
- Start command: \`node apps/api/server.mjs\`
- Health check path: \`/health\`
- Node version: 22 or newer

Set the environment variables above in Render's Environment page. The service can start without secrets so health checks work, but authenticated form mapping will correctly return 503 until Supabase Auth and Workstream 1's profile endpoint are configured.
