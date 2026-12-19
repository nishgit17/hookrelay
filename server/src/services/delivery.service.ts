import { Endpoint, type IEndpoint } from "../models/endpoint.model.js";
import {
  WebhookEvent,
  type IWebhookEvent,
} from "../models/webhookEvent.model.js";
import { DeliveryAttempt } from "../models/deliveryAttempt.model.js";
import { env } from "../config/env.js";
import { computeHmacSignature } from "../utils/crypto.js";
import {
  isRetryableFailure,
  parseRetryAfterMs,
  calculateNextRetryDelayMs,
} from "../utils/retryPolicy.js";

const MAX_RESPONSE_BODY_LENGTH = 2000;
const PAUSED_ENDPOINT_DELAY_MS = 30_000;

export interface DispatchOutcome {
  success: boolean;
  responseStatusCode: number | null;
  responseBody: string;
  durationMs: number;
  errorMessage: string | null;
  retryAfterMs: number | null;
}

/**
 * Releases events stuck in PROCESSING longer than WORKER_LOCK_TIMEOUT_MS
 * (e.g., after an abrupt worker crash, OOM kill, or network partition).
 */
export const recoverStaleLocks = async (): Promise<number> => {
  const now = new Date();
  const staleCutoff = new Date(now.getTime() - env.WORKER_LOCK_TIMEOUT_MS);

  const result = await WebhookEvent.updateMany(
    {
      status: "PROCESSING",
      lockedAt: { $ne: null, $lte: staleCutoff },
    },
    {
      $set: {
        status: "RETRYING",
        lockedAt: null,
        nextRetryAt: now,
        lastError: "Recovered from stale worker lock after worker timeout or crash",
      },
    }
  );

  if (result.modifiedCount > 0) {
    console.warn(
      `[Worker] Recovered ${result.modifiedCount} stale PROCESSING lock(s)`
    );
  }

  return result.modifiedCount;
};

/**
 * Atomically claims the oldest due PENDING or RETRYING event and locks it as PROCESSING.
 */
export const claimNextDueEvent = async (): Promise<IWebhookEvent | null> => {
  const now = new Date();

  return WebhookEvent.findOneAndUpdate(
    {
      status: { $in: ["PENDING", "RETRYING"] },
      nextRetryAt: { $lte: now },
    },
    {
      $set: {
        status: "PROCESSING",
        lockedAt: now,
      },
    },
    {
      sort: { nextRetryAt: 1, createdAt: 1 },
      new: true,
    }
  );
};

/**
 * Sends the signed HTTP POST request to the destination targetUrl with a strict timeout.
 */
export const dispatchWebhook = async (
  event: IWebhookEvent,
  endpoint: IEndpoint,
  attemptNumber: number
): Promise<DispatchOutcome> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), endpoint.timeoutMs);

  const timestampSec = Math.floor(Date.now() / 1000);
  const signature = computeHmacSignature(endpoint.signingSecret, event.rawBody);

  const outboundHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": "HookRelay-Worker/1.0",
    "X-HookRelay-Event": event.eventType,
    "X-HookRelay-Event-Id": event._id.toString(),
    "X-HookRelay-Delivery-Attempt": String(attemptNumber),
    "X-HookRelay-Timestamp": String(timestampSec),
    "X-HookRelay-Signature": `sha256=${signature}`,
  };

  const startMs = Date.now();

  try {
    const response = await fetch(endpoint.targetUrl, {
      method: "POST",
      headers: outboundHeaders,
      body: event.rawBody,
      signal: controller.signal,
    });

    const durationMs = Date.now() - startMs;
    const rawText = await response.text().catch(() => "");
    const responseBody = rawText.slice(0, MAX_RESPONSE_BODY_LENGTH);
    const success = response.status >= 200 && response.status < 300;
    const retryAfterMs = parseRetryAfterMs(response.headers.get("retry-after"));

    return {
      success,
      responseStatusCode: response.status,
      responseBody,
      durationMs,
      errorMessage: success
        ? null
        : `Destination responded with HTTP ${response.status}`,
      retryAfterMs,
    };
  } catch (error) {
    const durationMs = Date.now() - startMs;
    const isTimeout = error instanceof Error && error.name === "AbortError";
    const errorMessage = isTimeout
      ? `Request timed out after ${endpoint.timeoutMs}ms`
      : error instanceof Error
        ? error.message
        : "Unknown network error";

    return {
      success: false,
      responseStatusCode: null,
      responseBody: "",
      durationMs,
      errorMessage,
      retryAfterMs: null,
    };
  } finally {
    clearTimeout(timeoutId);
  }
};

/**
 * Processes a single claimed event: delivers it, logs the DeliveryAttempt,
 * and applies retryability rules + exponential backoff with jitter.
 */
export const processEvent = async (event: IWebhookEvent): Promise<void> => {
  const endpoint = await Endpoint.findById(event.endpointId);

  if (!endpoint) {
    await WebhookEvent.updateOne(
      { _id: event._id },
      {
        $set: {
          status: "DLQ",
          lockedAt: null,
          lastError: "Target endpoint no longer exists",
        },
      }
    );
    console.log(`[Worker] Event ${event._id} -> DLQ (endpoint deleted)`);
    return;
  }

  if (!endpoint.isActive) {
    await WebhookEvent.updateOne(
      { _id: event._id },
      {
        $set: {
          status: "RETRYING",
          lockedAt: null,
          nextRetryAt: new Date(Date.now() + PAUSED_ENDPOINT_DELAY_MS),
          lastError: "Delivery deferred: endpoint is paused",
        },
      }
    );
    console.log(`[Worker] Event ${event._id} deferred (endpoint paused)`);
    return;
  }

  const attemptNumber = event.attemptCount + 1;
  const outcome = await dispatchWebhook(event, endpoint, attemptNumber);

  await DeliveryAttempt.create({
    eventId: event._id,
    endpointId: endpoint._id,
    userId: event.userId,
    attemptNumber,
    requestUrl: endpoint.targetUrl,
    responseStatusCode: outcome.responseStatusCode,
    responseBody: outcome.responseBody,
    durationMs: outcome.durationMs,
    success: outcome.success,
    errorMessage: outcome.errorMessage,
  });

  if (outcome.success) {
    await WebhookEvent.updateOne(
      { _id: event._id },
      {
        $set: {
          status: "DELIVERED",
          attemptCount: attemptNumber,
          lockedAt: null,
          lastError: null,
          deliveredAt: new Date(),
        },
      }
    );
    console.log(
      `[Worker] Event ${event._id} DELIVERED (attempt #${attemptNumber}, HTTP ${outcome.responseStatusCode}, ${outcome.durationMs}ms)`
    );
    return;
  }

  const retryable = isRetryableFailure(outcome.responseStatusCode);

  if (!retryable) {
    await WebhookEvent.updateOne(
      { _id: event._id },
      {
        $set: {
          status: "DLQ",
          attemptCount: attemptNumber,
          lockedAt: null,
          lastError: `Permanent error (${outcome.errorMessage}) — moved directly to DLQ`,
        },
      }
    );
    console.log(
      `[Worker] Event ${event._id} permanent failure on attempt #${attemptNumber} (${outcome.errorMessage}) -> DLQ immediately`
    );
    return;
  }

  const retriesRemaining = attemptNumber <= event.maxRetries;

  if (retriesRemaining) {
    const delayMs = calculateNextRetryDelayMs(
      attemptNumber,
      outcome.retryAfterMs
    );
    const nextRetryAt = new Date(Date.now() + delayMs);

    await WebhookEvent.updateOne(
      { _id: event._id },
      {
        $set: {
          status: "RETRYING",
          attemptCount: attemptNumber,
          lockedAt: null,
          nextRetryAt,
          lastError: outcome.errorMessage,
        },
      }
    );
    console.log(
      `[Worker] Event ${event._id} FAILED attempt #${attemptNumber} (${outcome.errorMessage}). Backoff: ${(delayMs / 1000).toFixed(1)}s -> retry at ${nextRetryAt.toISOString()}`
    );
  } else {
    await WebhookEvent.updateOne(
      { _id: event._id },
      {
        $set: {
          status: "DLQ",
          attemptCount: attemptNumber,
          lockedAt: null,
          lastError: outcome.errorMessage,
        },
      }
    );
    console.log(
      `[Worker] Event ${event._id} exhausted ${event.maxRetries} retries -> moved to DLQ (${outcome.errorMessage})`
    );
  }
};