export type AnalyticsRange = "24h" | "7d" | "30d";

export type WebhookEventStatus =
  | "PENDING"
  | "PROCESSING"
  | "DELIVERED"
  | "RETRYING"
  | "DLQ";

export interface TimelineBucket {
  bucket: string;
  succeeded: number;
  failed: number;
  avgLatencyMs: number;
}

export interface EndpointHealthItem {
  endpointId: string;
  name: string;
  ingestSlug: string;
  isActive: boolean;
  totalAttempts: number;
  successRate: number;
  avgLatencyMs: number;
  dlqCount: number;
}

export interface AnalyticsOverview {
  range: AnalyticsRange;
  since: string;
  endpoints: {
    total: number;
    active: number;
    paused: number;
  };
  events: {
    totalInRange: number;
    dlqTotal: number;
    byStatus: Record<WebhookEventStatus, number>;
  };
  deliveries: {
    totalAttempts: number;
    successfulAttempts: number;
    failedAttempts: number;
    successRate: number;
    avgLatencyMs: number;
    maxLatencyMs: number;
  };
  timeline: TimelineBucket[];
  endpointHealth: EndpointHealthItem[];
}