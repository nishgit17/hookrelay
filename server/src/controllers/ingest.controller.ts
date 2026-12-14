import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ingestWebhookEvent } from "../services/ingest.service.js";

export const handleIngestWebhook = asyncHandler(async (req, res) => {
  if (!req.endpoint || !req.rawBody) {
    throw new ApiError(500, "Ingestion context incomplete");
  }

  const result = await ingestWebhookEvent(
    req.endpoint,
    req.rawBody,
    req.body,
    req.headers
  );

  // 202 Accepted: received and queued for asynchronous delivery
  res.status(202).json({
    success: true,
    message: "Webhook accepted for delivery",
    data: result,
  });
});