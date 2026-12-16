import type { RequestHandler } from "express";
import { ApiError } from "../utils/ApiError.js";

const WINDOW_MS = 60_000; // 1-minute sliding window
const CLEANUP_INTERVAL_MS = 5*60_000 // Evict idle endpoints every 5 minutes

// Map<endpointId, sorted array of request timestamps in ms>
const requestLog = new Map<string, number[]>();

// Periodic garbage collection so deleted/idle endpoints never leak memory.
// .unref() ensures this timer never blocks Node's graceful shutdown.
const cleanupTimer = setInterval(() => {
    const cutoff = Date.now() - WINDOW_MS;
    for(const [endpointId, timestamps] of requestLog.entries()) {
        const active = timestamps.filter((ts) => ts>cutoff);
        if(active.length === 0) {
            requestLog.delete(endpointId);
        } else{
            requestLog.set(endpointId, active);
        }
    }
}, CLEANUP_INTERVAL_MS);

cleanupTimer.unref();

/**
 * Enforces each endpoint's configured `rateLimitPerMin` using a Sliding Window Log.
 * Must run AFTER resolveEndpoint (and verifyWebhookSignature).
 */

export const rateLimitEndpoint: RequestHandler = (req, res, next) => {
    if(!req.endpoint) {
        return next(new ApiError(500, "Endpoint context missing before rate limiting"));
    }

    const endpointId = req.endpoint._id.toString();
    const limit = req.endpoint.rateLimitPerMin;
    const now = Date.now();
    const windowStart = now - WINDOW_MS;

    // Keep only timestamps that fall inside the active 60-second sliding window
    const existing = requestLog.get(endpointId) ?? [];
    const recentTimestamps = existing.filter((ts) => ts>windowStart);

    if(recentTimestamps.length >= limit) {
        requestLog.set(endpointId, recentTimestamps);
        
        const oldestTimestamp = recentTimestamps[0] ?? now;
        const resetAtMs = oldestTimestamp + WINDOW_MS;
        const retryAfterSec = Math.max(1, Math.ceil((resetAtMs - now) / 1000));

        res.setHeader("X-RateLimit-Limit", String(limit));
        res.setHeader("X-RateLimit-Remaining", "0");
        res.setHeader("X-RateLimit-Reset", String(Math.ceil(resetAtMs / 1000)));
        res.setHeader("Retry-After", String(retryAfterSec));

        return next(
            new ApiError(
                429,
                `Rate limit exceeded (${limit} requests/min). Retry after ${retryAfterSec}s.`
            )
        );
    }
    recentTimestamps.push(now);
    requestLog.set(endpointId, recentTimestamps);

    const remaining = Math.max(0, limit - recentTimestamps.length);
    const nextResetMs = (recentTimestamps[0] ?? now) + WINDOW_MS;

    res.setHeader("X-RateLimit-Limit", String(limit));
  res.setHeader("X-RateLimit-Remaining", String(remaining));
  res.setHeader("X-RateLimit-Reset", String(Math.ceil(nextResetMs / 1000)));

  next();
};