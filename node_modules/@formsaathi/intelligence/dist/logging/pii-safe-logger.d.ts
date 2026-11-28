export type SafeLogPrimitive = string | number | boolean | null | undefined;
export interface SafeLogMetadata {
    requestId?: string;
    event: string;
    provider?: string;
    model?: string | null;
    status?: string;
    errorCode?: string | null;
    latencyMs?: number;
    tokenCount?: number;
    count?: number;
    [key: string]: SafeLogPrimitive;
}
export interface IntelligenceLogger {
    info(entry: SafeLogMetadata): void;
    warn(entry: SafeLogMetadata): void;
    error(entry: SafeLogMetadata): void;
}
export declare function sanitizeLogEntry(entry: SafeLogMetadata): Record<string, SafeLogPrimitive>;
export declare const defaultPiiSafeLogger: IntelligenceLogger;
//# sourceMappingURL=pii-safe-logger.d.ts.map