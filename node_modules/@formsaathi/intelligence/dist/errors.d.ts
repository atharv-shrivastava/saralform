import type { ErrorCode } from "@formsaathi/contracts";
export declare class IntelligenceError extends Error {
    readonly code: ErrorCode;
    readonly statusCode: number;
    readonly retryable: boolean;
    readonly details: unknown[];
    constructor(params: {
        code: ErrorCode;
        message: string;
        statusCode?: number;
        retryable?: boolean;
        details?: unknown[];
        cause?: unknown;
    });
}
export declare function mapErrorCodeToStatus(code: ErrorCode): number;
//# sourceMappingURL=errors.d.ts.map