import type { ErrorCode } from "@formsaathi/contracts";

export class IntelligenceError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly retryable: boolean;
  public readonly details: unknown[];

  constructor(params: {
    code: ErrorCode;
    message: string;
    statusCode?: number;
    retryable?: boolean;
    details?: unknown[];
    cause?: unknown;
  }) {
    super(params.message, { cause: params.cause });
    this.name = "IntelligenceError";
    this.code = params.code;
    this.statusCode = params.statusCode ?? mapErrorCodeToStatus(params.code);
    this.retryable = params.retryable ?? false;
    this.details = params.details ?? [];
  }
}

export function mapErrorCodeToStatus(code: ErrorCode): number {
  switch (code) {
    case "UNAUTHENTICATED":
      return 401;
    case "FORBIDDEN":
      return 403;
    case "NOT_FOUND":
      return 404;
    case "FILE_TOO_LARGE":
      return 413;
    case "FILE_TYPE_UNSUPPORTED":
    case "VALIDATION_ERROR":
      return 400;
    case "CONFLICT":
      return 409;
    case "EXTRACTION_NO_TEXT":
    case "INVALID_AI_OUTPUT":
      return 422;
    case "RATE_LIMITED":
      return 429;
    case "AI_PROVIDER_UNAVAILABLE":
    case "API_UNAVAILABLE":
      return 503;
    case "PROCESSING_TIMEOUT":
      return 504;
    default:
      return 400;
  }
}
