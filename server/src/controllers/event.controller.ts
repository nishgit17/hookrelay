import { z } from "zod";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import {
  listUserEvents,
  getEventById,
  getEventStats,
  getEventAttempts,
  replaySingleEvent,
  replayDlqEvents,
} from "../services/event.service.js";

const listEventsQuerySchema = z.object({
  endpointId: z.string().trim().min(1).optional(),
  status: z
    .enum(["PENDING", "PROCESSING", "DELIVERED", "RETRYING", "DLQ"])
    .optional(),
  eventType: z.string().trim().min(1).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const bulkReplaySchema = z.object({
  endpointId: z.string().trim().min(1).optional(),
});

const extractIdParam = (id: string | string[] | undefined): string => {
  if (typeof id !== "string" || !id.trim()) {
    throw new ApiError(400, "Invalid event ID");
  }
  return id;
};

export const handleListEvents = asyncHandler(async (req, res) => {
  if (!req.user) throw new ApiError(401, "Unauthorized");

  const parsed = listEventsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => issue.message);
    throw new ApiError(400, "Invalid query parameters", errors);
  }

  const result = await listUserEvents(req.user.userId, parsed.data);

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const handleGetEventStats = asyncHandler(async (req, res) => {
  if (!req.user) throw new ApiError(401, "Unauthorized");

  const stats = await getEventStats(req.user.userId);

  res.status(200).json({
    success: true,
    data: { stats },
  });
});

export const handleGetEvent = asyncHandler(async (req, res) => {
  if (!req.user) throw new ApiError(401, "Unauthorized");

  const id = extractIdParam(req.params.id);
  const event = await getEventById(req.user.userId, id);

  res.status(200).json({
    success: true,
    data: { event },
  });
});

export const handleGetEventAttempts = asyncHandler(async (req, res) => {
  if (!req.user) throw new ApiError(401, "Unauthorized");

  const id = extractIdParam(req.params.id);
  const attempts = await getEventAttempts(req.user.userId, id);

  res.status(200).json({
    success: true,
    count: attempts.length,
    data: { attempts },
  });
});

export const handleReplayEvent = asyncHandler(async (req, res) => {
  if (!req.user) throw new ApiError(401, "Unauthorized");

  const id = extractIdParam(req.params.id);
  const event = await replaySingleEvent(req.user.userId, id);

  res.status(202).json({
    success: true,
    message: "Event queued for immediate replay",
    data: { event },
  });
});

export const handleBulkReplayDlq = asyncHandler(async (req, res) => {
  if (!req.user) throw new ApiError(401, "Unauthorized");

  const parsed = bulkReplaySchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => issue.message);
    throw new ApiError(400, "Validation failed", errors);
  }

  const result = await replayDlqEvents(req.user.userId, parsed.data.endpointId);

  res.status(202).json({
    success: true,
    message:
      result.replayedCount > 0
        ? `Queued ${result.replayedCount} DLQ event(s) for replay`
        : "No eligible DLQ events found to replay",
    data: result,
  });
});