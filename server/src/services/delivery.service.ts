import { Endpoint, type IEndpoint } from "../models/endpoint.model.js";
import {
  WebhookEvent,
  type IWebhookEvent,
} from "../models/webhookEvent.model.js";
import { DeliveryAttempt } from "../models/deliveryAttempt.model.js";
import { computeHmacSignature } from "../utils/crypto.js";

const MAX_RESPONSE_BODY_LENGTH = 2000;
const BASE_RETRY_DELAY_MS = 10_000; // Placeholder fixed delay (upgraded to exponential backoff + jitter on Day 8)
const PAUSED_ENDPOINT_DELAY_MS = 30_000;

export interface DispatchOutcome {
  success: boolean;
  responseStatusCode: number | null;
  responseBody: string;
  durationMs: number;
  errorMessage: string | null;
}

/**
 * Atomically claims the oldest due PENDING or RETRYING event and locks it as PROCESSING.
 * Atomic findOneAndUpdate ensures multiple workers never double-deliver the same event.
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

    return {
      success,
      responseStatusCode: response.status,
      responseBody,
      durationMs,
      errorMessage: success ? null : `Destination responded with HTTP ${response.status}`,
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
    };
  } finally {
    clearTimeout(timeoutId);
  }
};

/**
 * Processes a single claimed event: delivers it, logs the DeliveryAttempt,
 * and updates the WebhookEvent status cleanly.
 */
export const processEvent = async (event: IWebhookEvent): Promise<void> => {
  const endpoint = await Endpoint.findById(event.endpointId);

  // If the user deleted the endpoint after ingestion, move event directly to DLQ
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

  // If the endpoint is paused, release the lock and postpone without burning an attempt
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

  // Persist immutable attempt log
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

  // Failure path: attemptNumber tracks total attempts (1 initial + maxRetries retries)
  const retriesRemaining = attemptNumber <= event.maxRetries;

  if (retriesRemaining) {
    const nextRetryAt = new Date(Date.now() + BASE_RETRY_DELAY_MS);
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
      `[Worker] Event ${event._id} FAILED attempt #${attemptNumber} (${outcome.errorMessage}). Retrying at ${nextRetryAt.toISOString()}`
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
      `[Worker] Event ${event._id} exhausted retries -> moved to DLQ (${outcome.errorMessage})`
    );
  }
};