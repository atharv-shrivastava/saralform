import { randomUUID, timingSafeEqual } from "node:crypto";
import express, { type NextFunction, type Request, type Response } from "express";
import {
  FormMappingRequestSchema,
  type ApprovedProfileValue,
  type ProfileReader
} from "@formsaathi/contracts";
import { createIntelligenceService } from "@formsaathi/intelligence";

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "2mb" }));

const internalToken = process.env.INTELLIGENCE_INTERNAL_TOKEN?.trim() ?? "";
const coreApiOrigin = new URL(
  process.env.CORE_API_INTERNAL_URL ?? "http://127.0.0.1:8000"
).origin;

if (!internalToken || internalToken.length < 32) {
  throw new Error("INTELLIGENCE_INTERNAL_TOKEN must be configured with at least 32 characters.");
}

function requireInternalToken(req: Request, res: Response, next: NextFunction): void {
  const supplied = req.header("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const left = Buffer.from(supplied);
  const right = Buffer.from(internalToken);
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    res.status(401).json({
      error: { code: "UNAUTHENTICATED", message: "Internal service authentication required.", details: [] },
      requestId: randomUUID()
    });
    return;
  }
  next();
}

function makeProfileReader(values: unknown): ProfileReader {
  const approvedValues = (Array.isArray(values) ? values : []) as ApprovedProfileValue[];
  return {
    async getApprovedValues(userId: string, keys?: string[]) {
      if (!userId) return [];
      return approvedValues.filter((item) => {
        const approved =
          item.verificationStatus === "USER_VERIFIED" ||
          item.verificationStatus === "DOCUMENT_VERIFIED";
        return approved && (!keys || keys.includes(item.canonicalKey));
      });
    }
  };
}

function sendFailure(res: Response, code: string, message: string, status = 400): void {
  res.status(status).json({
    error: { code, message, details: [] },
    requestId: randomUUID()
  });
}

app.get("/internal/health", requireInternalToken, async (_req, res) => {
  res.status(200).json({
    data: { status: "ok", module: "typescript-intelligence" },
    requestId: randomUUID()
  });
});

app.post("/internal/form-map", requireInternalToken, async (req, res, next) => {
  try {
    const userId = typeof req.body?.userId === "string" ? req.body.userId.trim() : "";
    if (!userId) {
      sendFailure(res, "VALIDATION_ERROR", "userId is required.");
      return;
    }
    const parsed = FormMappingRequestSchema.safeParse({
      page: req.body?.page,
      fields: req.body?.fields
    });
    if (!parsed.success) {
      sendFailure(res, "VALIDATION_ERROR", "Invalid form mapping payload.");
      return;
    }
    const service = createIntelligenceService({
      profileReader: makeProfileReader(req.body?.approvedValues)
    });
    const result = await service.mapFormFields(
      { userId, page: parsed.data.page, fields: parsed.data.fields },
      randomUUID()
    );
    res.status(200).json({ data: result, requestId: randomUUID() });
  } catch (error) {
    next(error);
  }
});

app.post("/internal/extract", requireInternalToken, async (req, res, next) => {
  try {
    const userId = typeof req.body?.userId === "string" ? req.body.userId.trim() : "";
    const documentId = typeof req.body?.documentId === "string" ? req.body.documentId.trim() : "";
    const mimeType = typeof req.body?.mimeType === "string" ? req.body.mimeType : "";
    const privateReadUrl = typeof req.body?.privateReadUrl === "string" ? req.body.privateReadUrl : "";
    if (!userId || !documentId || !mimeType || !privateReadUrl) {
      sendFailure(res, "VALIDATION_ERROR", "userId, documentId, mimeType and privateReadUrl are required.");
      return;
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(privateReadUrl);
    } catch {
      sendFailure(res, "VALIDATION_ERROR", "privateReadUrl must be an absolute URL.");
      return;
    }
    if (
      (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") ||
      parsedUrl.origin !== coreApiOrigin
    ) {
      sendFailure(res, "FORBIDDEN", "Document fetch origin is not the configured core API.");
      return;
    }

    const service = createIntelligenceService({
      profileReader: makeProfileReader(req.body?.approvedValues)
    });
    const result = await service.extractDocument({
      userId,
      documentId,
      mimeType,
      privateReadUrl
    });
    res.status(200).json({ data: result, requestId: randomUUID() });
  } catch (error) {
    next(error);
  }
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const requestId = randomUUID();
  res.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "Intelligence processing failed.", details: [] },
    requestId
  });
  if (process.env.NODE_ENV !== "production" && error instanceof Error) {
    process.stderr.write("[" + requestId + "] " + error.name + ": " + error.message + "\n");
  }
});

const port = Number.parseInt(process.env.PORT ?? "3100", 10) || 3100;
app.listen(port, "0.0.0.0", () => {
  process.stdout.write("Private SaralForm intelligence service listening on " + port + "\n");
});
