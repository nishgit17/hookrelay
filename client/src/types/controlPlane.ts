import type { WebhookEventStatus } from "./analytics";

export interface Endpoint {
  id: string;
  name: string;
  description: string;
  ingestSlug: string;
  ingestUrl: string;
  targetUrl: string;
  signingSecret: string;
  isActive: boolean;
  maxRetries: number;
  rateLimitPerMin: number;
  timeoutMs: number;
  createdAt: string;
  updatedAt: string;
}

export interface EndpointFormInput {
  name: string;
  description?: string;
  targetUrl: string;
  maxRetries: number;
  rateLimitPerMin: number;
  timeoutMs: number;
}

export interface EventEndpointRef {
  id: string;
  name: string;
  ingestSlug: string;
  targetUrl: string;
}

export interface EventSummary {
  id: string;
  endpoint: EventEndpointRef | null;
  eventType: string;
  status: WebhookEventStatus;
  attemptCount: number;
  maxRetries: number;
  nextRetryAt: string;
  lastError: string | null;
  deliveredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EventDetail extends EventSummary {
  headers: Record<string, string>;
  payload: unknown;
  rawBody: string;
}

export interface PaginatedEvents {
  events: EventSummary[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface DeliveryAttempt {
  id: string;
  eventId: string;
  endpointId: string;
  attemptNumber: number;
  requestUrl: string;
  responseStatusCode: number | null;
  responseBody: string;
  durationMs: number;
  success: boolean;
  errorMessage: string | null;
  createdAt: string;
}

export interface BulkReplayResult {
  replayedCount: number;
  skippedCount: number;
}