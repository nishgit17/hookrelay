import { env } from "../config/env.js"

/**
 * Determines whether a failed delivery should be retried or sent straight to DLQ.
 *
 * Retryable:
 * - null status (network errors, DNS failures, connection refused, timeouts)
 * - 408 Request Timeout
 * - 429 Too Many Requests (downstream rate limit)
 * - 5xx Server Errors (500, 502, 503, 504, etc.)
 *
 * Non-retryable (permanent failures -> immediate DLQ):
 * - Other 4xx errors (400, 401, 403, 404, 410, 422) and unexpected 3xx codes
 */
export const isRetryableFailure = (statusCode: number | null): boolean => {
    if (statusCode === null) return true;
    if (statusCode >= 500) return true;
    if (statusCode === 408 || statusCode === 429) return true;
    return false;
}

/**
 * Parses an HTTP Retry-After header (either delta-seconds like "15" or an HTTP-date)
 * into milliseconds. Returns null if absent or invalid.
 */
export const parseRetryAfterMs = (headerValue: string | null): number | null => {
    if (!headerValue) return null;
    const trimmed = headerValue.trim();

    //Format 1: integer seconds(eg : "30")
    if(/^\d+$/.test(trimmed)) {
        const seconds = Number(trimmed);
        return seconds > 0 ? seconds*1000 : null;
    }

    // Format 2: HTTP date string (e.g., "Sat, 19 Dec 2026 12:30:00 GMT")
    const targetTimestamp = Date.parse(trimmed);
    if (!Number.isNaN(targetTimestamp)) {
        const deltaMs = targetTimestamp - Date.now();
        return deltaMs > 0 ? deltaMs : null;
    }
    return null;
};
    /**
     * Calculates the next retry delay using capped Exponential Backoff with +/-25% Jitter:
     *   exponential = min(maxDelay, baseDelay * 2^(attemptNumber - 1))
     *   jittered    = exponential * random(0.75 .. 1.25)
     *
     * If the destination returned a valid Retry-After header, respects it (up to maxDelay).
     */
    export const calculateNextRetryDelayMs = (
        attemptNumber: number,
        retryAfterMs?: number | null
    ): number => {
        const baseDelay = env.WORKER_BASE_RETRY_DELAY_MS;
        const maxDelay = env.WORKER_MAX_RETRY_DELAY_MS;

        const exponent = Math.max(0, attemptNumber - 1);
        const exponentialDelay = Math.min(maxDelay, baseDelay * Math.pow(2, exponent));

        // Bounded jitter (+/-25%) breaks synchronized retry storms while avoiding near-0ms spikes
        const jitterMultiplier = 0.75 + Math.random() * 0.5;
        const jitteredDelay = Math.round(exponentialDelay * jitterMultiplier);

        const effectiveDelay = retryAfterMs && retryAfterMs > 0 ? Math.max(jitteredDelay, retryAfterMs) : jitteredDelay;

        return Math.min(maxDelay, Math.max(1000, effectiveDelay));
    };