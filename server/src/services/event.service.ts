import mongoose, { type Types } from "mongoose";
import {
  WebhookEvent,
  type WebhookEventStatus,
} from "../models/webhookEvent.model.js";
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

  // Run count and paginated fetch concurrently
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
  // Note: MongoDB aggregation $match does NOT auto-cast strings to ObjectId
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