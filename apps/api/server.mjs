import "dotenv/config";
import express from "express";
import { AsyncLocalStorage } from "node:async_hooks";
import { createIntelligenceModule } from "@formsaathi/api-intelligence/intelligence";

const app = express();
const port = Number(process.env.PORT || 10000);
const requestContext = new AsyncLocalStorage();

const supabaseUrl = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || "";
const coreApiUrl = (process.env.CORE_API_URL || "").replace(/\/+$/, "");
const coreProfilePath = process.env.CORE_PROFILE_PATH || "/api/v1/profile/approved-values";
const allowedOrigins = new Set(
  (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");

  const origin = req.get("origin");
  if (origin) {
    if (!allowedOrigins.has(origin)) {
      res.status(403).json({
        success: false,
        error: { code: "ORIGIN_NOT_ALLOWED", message: "This origin is not allowed." }
      });
      return;
    }
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Request-Id");
    res.setHeader("Access-Control-Max-Age", "600");
  }

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  next();
});

app.use(express.json({ limit: "1mb", strict: true }));

function getBearerToken(req) {
  const header = req.get("authorization") || "";
  const match = /^Bearer\s+([A-Za-z0-9._~+/-]+=*)$/i.exec(header.trim());
  return match?.[1] || null;
}

function authNotConfigured(res) {
  res.status(503).json({
    success: false,
    error: {
      code: "AUTH_NOT_CONFIGURED",
      message: "Server authentication is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY."
    }
  });
}

async function authenticateSupabaseUser(req, res, next) {
  if (!supabaseUrl || !supabaseAnonKey) {
    authNotConfigured(res);
    return;
  }

  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({
      success: false,
      error: { code: "UNAUTHENTICATED", message: "A valid Supabase Bearer token is required." }
    });
    return;
  }

  try {
    const response = await fetch(new URL("/auth/v1/user", supabaseUrl), {
      method: "GET",
      headers: {
        apikey: supabaseAnonKey,
        Authorization: \`Bearer \${token}\`
      },
      signal: AbortSignal.timeout(8000)
    });

    if (!response.ok) {
      res.status(401).json({
        success: false,
        error: { code: "UNAUTHENTICATED", message: "The supplied session is invalid or expired." }
      });
      return;
    }

    const user = await response.json();
    if (!user || typeof user.id !== "string" || !user.id) {
      res.status(401).json({
        success: false,
        error: { code: "UNAUTHENTICATED", message: "The authentication provider returned an invalid user." }
      });
      return;
    }

    req.user = { id: user.id };
    requestContext.run({ accessToken: token }, next);
  } catch {
    res.status(503).json({
      success: false,
      error: { code: "AUTH_PROVIDER_UNAVAILABLE", message: "Authentication could not be verified right now." }
    });
  }
}

function requireCoreProfileSource(_req, res, next) {
  if (!coreApiUrl) {
    res.status(503).json({
      success: false,
      error: {
        code: "PROFILE_SOURCE_NOT_CONFIGURED",
        message: "The approved-profile service is not configured. Set CORE_API_URL before using form mapping."
      }
    });
    return;
  }
  next();
}

function isApprovedProfileValue(value) {
  return (
    value &&
    typeof value === "object" &&
    typeof value.canonicalKey === "string" &&
    ["USER_VERIFIED", "DOCUMENT_VERIFIED"].includes(value.verificationStatus) &&
    (typeof value.value === "string" ||
      typeof value.value === "number" ||
      typeof value.value === "boolean" ||
      value.value === null)
  );
}

const profileReader = {
  async getApprovedValues() {
    const context = requestContext.getStore();
    if (!context?.accessToken || !coreApiUrl) {
      throw new Error("Approved profile source is unavailable.");
    }

    const endpoint = new URL(coreProfilePath, \`\${coreApiUrl}/\`);
    const response = await fetch(endpoint, {
      method: "GET",
      headers: {
        Authorization: \`Bearer \${context.accessToken}\`,
        Accept: "application/json"
      },
      signal: AbortSignal.timeout(10000)
    });

    if (!response.ok) {
      throw new Error("Approved profile service request failed.");
    }

    const payload = await response.json();
    const rows = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.values)
        ? payload.values
        : Array.isArray(payload?.data)
          ? payload.data
          : Array.isArray(payload?.data?.values)
            ? payload.data.values
            : null;

    if (!rows) {
      throw new Error("Approved profile service returned an unsupported response.");
    }

    return rows.filter(isApprovedProfileValue);
  }
};

const intelligence = createIntelligenceModule({
  profileReader,
  resolveAuthenticatedUser: (req) => req.user?.id ?? null
});

app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    service: "saralform-intelligence-api",
    dependencies: {
      supabaseAuth: Boolean(supabaseUrl && supabaseAnonKey),
      approvedProfileSource: Boolean(coreApiUrl),
      gemini: Boolean(process.env.GEMINI_API_KEY)
    }
  });
});

app.use("/api/v1/intelligence/form-map", requireCoreProfileSource, authenticateSupabaseUser);
app.use("/api/v1/intelligence", intelligence.intelligenceRouter);

app.use((err, _req, res, _next) => {
  if (err?.type === "entity.too.large") {
    res.status(413).json({
      success: false,
      error: { code: "PAYLOAD_TOO_LARGE", message: "Request body exceeds the 1 MB limit." }
    });
    return;
  }
  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({
      success: false,
      error: { code: "INVALID_JSON", message: "Request body must contain valid JSON." }
    });
    return;
  }
  res.status(500).json({
    success: false,
    error: { code: "INTERNAL_ERROR", message: "An unexpected server error occurred." }
  });
});

app.listen(port, "0.0.0.0", () => {
  console.log(\`SaralForm intelligence API listening on port \${port}\`);
});
