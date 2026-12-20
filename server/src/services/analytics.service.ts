import mongoose from "mongoose";
import { Endpoint } from "../models/endpoint.model.js";
import {
  WebhookEvent,
  type WebhookEventStatus,
} from "../models/webhookEvent.model.js";
import { DeliveryAttempt } from "../models/deliveryAttempt.model.js";

export type AnalyticsRange = "24h" | "7d" | "30d";

export interface AnalyticsOverviewDTO {
  range: AnalyticsRange;
  since: Date;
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
  timeline: Array<{
    bucket: Date;
    succeeded: number;
    failed: number;
    avgLatencyMs: number;
  }>;
  endpointHealth: Array<{
    endpointId: string;
    name: string;
    ingestSlug: string;
    isActive: boolean;
    totalAttempts: number;
    successRate: number;
    avgLatencyMs: number;
    dlqCount: number;
  }>;
}

const RANGE_MS_MAP: Record<AnalyticsRange, number> = {
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
};

export const getAnalyticsOverview = async (
  userId: string,
  range: AnalyticsRange
): Promise<AnalyticsOverviewDTO> => {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const since = new Date(Date.now() - RANGE_MS_MAP[range]);
  const bucketUnit = range === "24h" ? "hour" : "day";

  const [
    userEndpoints,
    eventStatusRows,
    dlqByEndpointRows,
    attemptSummaryRows,
    timelineRows,
    attemptByEndpointRows,
  ] = await Promise.all([
    // 1. User's endpoints inventory
    Endpoint.find({ userId: userObjectId })
      .select("_id name ingestSlug isActive")
      .sort({ createdAt: -1 }),

    // 2. Event status counts inside selected time range
    WebhookEvent.aggregate<{ _id: WebhookEventStatus; count: number }>([
      { $match: { userId: userObjectId, createdAt: { $gte: since } } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),

    // 3. Current all-time DLQ backlog per endpoint (actionable queue size)
    WebhookEvent.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
      { $match: { userId: userObjectId, status: "DLQ" } },
      { $group: { _id: "$endpointId", count: { $sum: 1 } } },
    ]),

    // 4. Overall attempt success rate & latency inside selected time range
    DeliveryAttempt.aggregate<{
      _id: null;
      totalAttempts: number;
      successfulAttempts: number;
      failedAttempts: number;
      avgLatencyMs: number;
      maxLatencyMs: number;
    }>([
      { $match: { userId: userObjectId, createdAt: { $gte: since } } },
      {
        $group: {
          _id: null,
          totalAttempts: { $sum: 1 },
          successfulAttempts: { $sum: { $cond: ["$success", 1, 0] } },
          failedAttempts: { $sum: { $cond: ["$success", 0, 1] } },
          avgLatencyMs: { $avg: "$durationMs" },
          maxLatencyMs: { $max: "$durationMs" },
        },
      },
    ]),

    // 5. Time-series chart buckets using $dateTrunc
    DeliveryAttempt.aggregate<{
      _id: Date;
      succeeded: number;
      failed: number;
      avgLatencyMs: number;
    }>([
      { $match: { userId: userObjectId, createdAt: { $gte: since } } },
      {
        $group: {
          _id: {
            $dateTrunc: {
              date: "$createdAt",
              unit: bucketUnit,
            },
          },
          succeeded: { $sum: { $cond: ["$success", 1, 0] } },
          failed: { $sum: { $cond: ["$success", 0, 1] } },
          avgLatencyMs: { $avg: "$durationMs" },
        },
      },
      { $sort: { _id: 1 } },
    ]),

    // 6. Per-endpoint delivery attempts breakdown inside selected time range
    DeliveryAttempt.aggregate<{
      _id: mongoose.Types.ObjectId;
      totalAttempts: number;
      successfulAttempts: number;
      avgLatencyMs: number;
    }>([
      { $match: { userId: userObjectId, createdAt: { $gte: since } } },
      {
        $group: {
          _id: "$endpointId",
          totalAttempts: { $sum: 1 },
          successfulAttempts: { $sum: { $cond: ["$success", 1, 0] } },
          avgLatencyMs: { $avg: "$durationMs" },
        },
      },
    ]),
  ]);

  // Endpoints summary
  const activeCount = userEndpoints.filter((ep) => ep.isActive).length;

  // Events status breakdown
  const byStatus: Record<WebhookEventStatus, number> = {
    PENDING: 0,
    PROCESSING: 0,
    DELIVERED: 0,
    RETRYING: 0,
    DLQ: 0,
  };
  let totalInRange = 0;
  for (const row of eventStatusRows) {
    if (row._id in byStatus) {
      byStatus[row._id] = row.count;
      totalInRange += row.count;
    }
  }

  // DLQ map per endpoint
  const dlqMap = new Map<string, number>();
  let dlqTotal = 0;
  for (const row of dlqByEndpointRows) {
    dlqMap.set(row._id.toString(), row.count);
    dlqTotal += row.count;
  }

  // Delivery summary
  const summary = attemptSummaryRows[0];
  const totalAttempts = summary?.totalAttempts ?? 0;
  const successfulAttempts = summary?.successfulAttempts ?? 0;
  const failedAttempts = summary?.failedAttempts ?? 0;
  const successRate =
    totalAttempts > 0
      ? Number(((successfulAttempts / totalAttempts) * 100).toFixed(2))
      : 0;

  // Per-endpoint attempt stats map
  const endpointAttemptMap = new Map(
    attemptByEndpointRows.map((row) => [row._id.toString(), row])
  );

  const endpointHealth = userEndpoints.map((ep) => {
    const id = ep._id.toString();
    const stats = endpointAttemptMap.get(id);
    const epTotal = stats?.totalAttempts ?? 0;
    const epSuccess = stats?.successfulAttempts ?? 0;

    return {
      endpointId: id,
      name: ep.name,
      ingestSlug: ep.ingestSlug,
      isActive: ep.isActive,
      totalAttempts: epTotal,
      successRate:
        epTotal > 0 ? Number(((epSuccess / epTotal) * 100).toFixed(2)) : 0,
      avgLatencyMs: Math.round(stats?.avgLatencyMs ?? 0),
      dlqCount: dlqMap.get(id) ?? 0,
    };
  });

  return {
    range,
    since,
    endpoints: {
      total: userEndpoints.length,
      active: activeCount,
      paused: userEndpoints.length - activeCount,
    },
    events: {
      totalInRange,
      dlqTotal,
      byStatus,
    },
    deliveries: {
      totalAttempts,
      successfulAttempts,
      failedAttempts,
      successRate,
      avgLatencyMs: Math.round(summary?.avgLatencyMs ?? 0),
      maxLatencyMs: Math.round(summary?.maxLatencyMs ?? 0),
    },
    timeline: timelineRows.map((row) => ({
      bucket: row._id,
      succeeded: row.succeeded,
      failed: row.failed,
      avgLatencyMs: Math.round(row.avgLatencyMs),
    })),
    endpointHealth,
  };
};