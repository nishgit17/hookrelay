import type { IncomingHttpHeaders } from "node:http";
import type { IEndpoint } from "../models/endpoint.model.js";
import { WebhookEvent } from "../models/webhookEvent.model.js";

const IGNORED_HEADERS = new Set([
  "host",
  "connection",
  "content-length",
  "transfer-encoding",
  "accept-encoding",
  "authorization",
  "cookie",
]);

const sanitizeHeaders = (
  rawHeaders: IncomingHttpHeaders
): Record<string, string> => {
  const cleaned: Record<string, string> = {};

  for (const [key, value] of Object.entries(rawHeaders)) {
    const lowerKey = key.toLowerCase();
    if (IGNORED_HEADERS.has(lowerKey) || value === undefined) continue;
    cleaned[lowerKey] = Array.isArray(value) ? value.join(", ") : value;
  }

  return cleaned;
};

export interface IngestResult {
  eventId: string;
  endpointId: string;
  status: string;
  receivedAt: Date;
}

export const ingestWebhookEvent = async (
  endpoint: IEndpoint,
  rawBody: Buffer,
  payload: unknown,
  rawHeaders: IncomingHttpHeaders
): Promise<IngestResult> => {
  const sanitizedHeaders = sanitizeHeaders(rawHeaders);

  const eventTypeHeader = rawHeaders["x-hookrelay-event"];
  const eventType =
    typeof eventTypeHeader === "string" && eventTypeHeader.trim()
      ? eventTypeHeader.trim()
      : "webhook.received";

  const event = await WebhookEvent.create({
    endpointId: endpoint._id,
    userId: endpoint.userId,
    eventType,
    headers: sanitizedHeaders,
    rawBody: rawBody.toString("utf8"),
    payload,
    status: "PENDING",
    attemptCount: 0,
    maxRetries: endpoint.maxRetries,
    nextRetryAt: new Date(),
  });

  return {
    eventId: event._id.toString(),
    endpointId: endpoint._id.toString(),
    status: event.status,
    receivedAt: event.createdAt,
  };
};