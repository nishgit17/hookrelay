import mongoose, { type Types } from "mongoose";
import {
  WebhookEvent,
  type WebhookEventStatus,
} from "../models/webhookEvent.model.js";
import { Endpoint } from "../models/endpoint.model.js";
import { DeliveryAttempt } from "../models/deliveryAttempt.model.js";
import { ApiError } from "../utils/ApiError.js";

interface PopulatedEndpointRef {
  _id: Types.ObjectId;
  name: string;
  ingestSlug: string;
  targetUrl: string;
}

export interface ListEventsFilter {
  endpointId?: string;
  status?: WebhookEventStatus;
  eventType?: string;
  page: number;
  limit: number;
}

export interface EventSummaryDTO {
  id: string;
  endpoint: {
    id: string;
    name: string;
    ingestSlug: string;
    targetUrl: string;
  } | null;
  eventType: string;
  status: WebhookEventStatus;
  attemptCount: number;
  maxRetries: number;
  nextRetryAt: Date;
  lastError: string | null;
  deliveredAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface EventDetailDTO extends EventSummaryDTO {
  headers: Record<string, string>;
  payload: unknown;
  rawBody: string;
}

export interface PaginatedEventsResponse {
  events: EventSummaryDTO[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface EventStatsDTO {
  total: number;
  byStatus: Record<WebhookEventStatus, number>;
}

export interface DeliveryAttemptDTO {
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
  createdAt: Date;
}

export interface BulkReplayResultDTO {
  replayedCount: number;
  skippedCount: number;
}

const MAX_BULK_REPLAY_BATCH = 500;

const formatEndpointRef = (ep: PopulatedEndpointRef | null) => {
  if (!ep) return null;
  return {
    id: ep._id.toString(),
    name: ep.name,
    ingestSlug: ep.ingestSlug,
    targetUrl: ep.targetUrl,
  };
};

export const listUserEvents = async (
  userId: string,
  filters: ListEventsFilter
): Promise<PaginatedEventsResponse> => {
  const query: Record<string, unknown> = { userId };

  if (filters.endpointId) {
    if (!mongoose.isValidObjectId(filters.endpointId)) {
      throw new ApiError(400, "Invalid endpointId filter");
    }
    query.endpointId = filters.endpointId;
  }

  if (filters.status) {
    query.status = filters.status;
  }

  if (filters.eventType) {
    query.eventType = filters.eventType;
  }

  const skip = (filters.page - 1) * filters.limit;

  const [total, rawEvents] = await Promise.all([
    WebhookEvent.countDocuments(query),
    WebhookEvent.find(query)
      .select("-rawBody -headers -payload")
      .populate<{ endpointId: PopulatedEndpointRef | null }>(
        "endpointId",
        "name ingestSlug targetUrl"
      )
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(filters.limit),
  ]);

  const events: EventSummaryDTO[] = rawEvents.map((ev) => ({
    id: ev._id.toString(),
    endpoint: formatEndpointRef(ev.endpointId),
    eventType: ev.eventType,
    status: ev.status,
    attemptCount: ev.attemptCount,
    maxRetries: ev.maxRetries,
    nextRetryAt: ev.nextRetryAt,
    lastError: ev.lastError,
    deliveredAt: ev.deliveredAt,
    createdAt: ev.createdAt,
    updatedAt: ev.updatedAt,
  }));

  return {
    events,
    pagination: {
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.ceil(total / filters.limit) || 1,
    },
  };
};

export const getEventById = async (
  userId: string,
  eventId: string
): Promise<EventDetailDTO> => {
  const event = await WebhookEvent.findOne({ _id: eventId, userId }).populate<{
    endpointId: PopulatedEndpointRef | null;
  }>("endpointId", "name ingestSlug targetUrl");

  if (!event) {
    throw new ApiError(404, "Webhook event not found");
  }

  return {
    id: event._id.toString(),
    endpoint: formatEndpointRef(event.endpointId),
    eventType: event.eventType,
    status: event.status,
    attemptCount: event.attemptCount,
    maxRetries: event.maxRetries,
    nextRetryAt: event.nextRetryAt,
    lastError: event.lastError,
    deliveredAt: event.deliveredAt,
    headers: event.headers,
    payload: event.payload,
    rawBody: event.rawBody,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
  };
};

export const getEventStats = async (userId: string): Promise<EventStatsDTO> => {
  const userObjectId = new mongoose.Types.ObjectId(userId);

  const results = await WebhookEvent.aggregate<{
    _id: WebhookEventStatus;
    count: number;
  }>([
    { $match: { userId: userObjectId } },
    { $group: { _id: "$status", count: { $sum: 1 } } },
  ]);

  const byStatus: Record<WebhookEventStatus, number> = {
    PENDING: 0,
    PROCESSING: 0,
    DELIVERED: 0,
    RETRYING: 0,
    DLQ: 0,
  };

  let total = 0;
  for (const row of results) {
    if (row._id in byStatus) {
      byStatus[row._id] = row.count;
      total += row.count;
    }
  }

  return { total, byStatus };
};

export const getEventAttempts = async (
  userId: string,
  eventId: string
): Promise<DeliveryAttemptDTO[]> => {
  // Confirm event exists and belongs to this user first (IDOR protection)
  const eventExists = await WebhookEvent.exists({ _id: eventId, userId });
  if (!eventExists) {
    throw new ApiError(404, "Webhook event not found");
  }

  const attempts = await DeliveryAttempt.find({ eventId, userId }).sort({
    attemptNumber: 1,
  });

  return attempts.map((a) => ({
    id: a._id.toString(),
    eventId: a.eventId.toString(),
    endpointId: a.endpointId.toString(),
    attemptNumber: a.attemptNumber,
    requestUrl: a.requestUrl,
    responseStatusCode: a.responseStatusCode,
    responseBody: a.responseBody,
    durationMs: a.durationMs,
    success: a.success,
    errorMessage: a.errorMessage,
    createdAt: a.createdAt,
  }));
};

export const replaySingleEvent = async (
  userId: string,
  eventId: string
): Promise<EventSummaryDTO> => {
  const existing = await WebhookEvent.findOne({ _id: eventId, userId });
  if (!existing) {
    throw new ApiError(404, "Webhook event not found");
  }

  if (existing.status === "PROCESSING") {
    throw new ApiError(
      409,
      "Event is currently being processed and cannot be replayed right now"
    );
  }

  const endpoint = await Endpoint.findOne({
    _id: existing.endpointId,
    userId,
  });
  if (!endpoint) {
    throw new ApiError(
      400,
      "Cannot replay event: its target endpoint has been deleted"
    );
  }

  if (!endpoint.isActive) {
    throw new ApiError(
      400,
      "Cannot replay event while its endpoint is paused. Resume the endpoint first."
    );
  }

  // Grant a fresh retry budget while preserving historical attemptNumber sequence
  const newMaxRetries = existing.attemptCount + endpoint.maxRetries;

  const updated = await WebhookEvent.findOneAndUpdate(
    { _id: eventId, userId, status: { $ne: "PROCESSING" } },
    {
      $set: {
        status: "PENDING",
        nextRetryAt: new Date(),
        lockedAt: null,
        lastError: null,
        deliveredAt: null,
        maxRetries: newMaxRetries,
      },
    },
    { new: true }
  ).populate<{ endpointId: PopulatedEndpointRef | null }>(
    "endpointId",
    "name ingestSlug targetUrl"
  );

  if (!updated) {
    throw new ApiError(
      409,
      "Event state changed concurrently; please try replaying again"
    );
  }

  return {
    id: updated._id.toString(),
    endpoint: formatEndpointRef(updated.endpointId),
    eventType: updated.eventType,
    status: updated.status,
    attemptCount: updated.attemptCount,
    maxRetries: updated.maxRetries,
    nextRetryAt: updated.nextRetryAt,
    lastError: updated.lastError,
    deliveredAt: updated.deliveredAt,
    createdAt: updated.createdAt,
    updatedAt: updated.updatedAt,
  };
};

export const replayDlqEvents = async (
  userId: string,
  endpointId?: string
): Promise<BulkReplayResultDTO> => {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const endpointFilter: Record<string, unknown> = { userId: userObjectId };

  if (endpointId) {
    if (!mongoose.isValidObjectId(endpointId)) {
      throw new ApiError(400, "Invalid endpointId");
    }
    endpointFilter._id = new mongoose.Types.ObjectId(endpointId);
  }

  const endpoints = await Endpoint.find(endpointFilter).select(
    "_id isActive maxRetries"
  );

  if (endpointId && endpoints.length === 0) {
    throw new ApiError(404, "Endpoint not found");
  }

  // Only replay DLQ events whose endpoints still exist and are active
  const activeMaxRetriesMap = new Map<string, number>();
  for (const ep of endpoints) {
    if (ep.isActive) {
      activeMaxRetriesMap.set(ep._id.toString(), ep.maxRetries);
    }
  }

  const dlqFilter: Record<string, unknown> = {
    userId: userObjectId,
    status: "DLQ",
  };
  if (endpointId) {
    dlqFilter.endpointId = new mongoose.Types.ObjectId(endpointId);
  }

  const dlqEvents = await WebhookEvent.find(dlqFilter)
    .select("_id endpointId attemptCount")
    .sort({ createdAt: 1 })
    .limit(MAX_BULK_REPLAY_BATCH);

  if (dlqEvents.length === 0) {
    return { replayedCount: 0, skippedCount: 0 };
  }

  const now = new Date();
  let skippedCount = 0;

  const bulkOps = [];
  for (const ev of dlqEvents) {
    const epMaxRetries = activeMaxRetriesMap.get(ev.endpointId.toString());
    if (epMaxRetries === undefined) {
      skippedCount++;
      continue;
    }

    bulkOps.push({
      updateOne: {
        filter: {
          _id: ev._id,
          userId: userObjectId,
          status: "DLQ" as const,
        },
        update: {
          $set: {
            status: "PENDING" as const,
            nextRetryAt: now,
            lockedAt: null,
            lastError: null,
            deliveredAt: null,
            maxRetries: ev.attemptCount + epMaxRetries,
          },
        },
      },
    });
  }

  if (bulkOps.length === 0) {
    return { replayedCount: 0, skippedCount };
  }

  const result = await WebhookEvent.bulkWrite(bulkOps, { ordered: false });

  return {
    replayedCount: result.modifiedCount,
    skippedCount,
  };
};