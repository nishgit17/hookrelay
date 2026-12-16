import { Router } from "express";
import {
  resolveEndpoint,
  verifyWebhookSignature,
} from "../middlewares/ingest.middleware.js";
import { rateLimitEndpoint } from "../middlewares/rateLimit.middleware.js";
import { handleIngestWebhook } from "../controllers/ingest.controller.js";

const router = Router();

// Public ingestion pipeline:
// 1. Find active endpoint -> 2. Verify HMAC -> 3. Enforce per-endpoint rate limit -> 4. Persist & 202
router.post(
  "/:slug",
  resolveEndpoint,
  verifyWebhookSignature,
  rateLimitEndpoint,
  handleIngestWebhook
);

export default router;