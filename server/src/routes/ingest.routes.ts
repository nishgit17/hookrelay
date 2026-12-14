import { Router } from "express";
import {
  resolveEndpoint,
  verifyWebhookSignature,
} from "../middlewares/ingest.middleware.js";
import { handleIngestWebhook } from "../controllers/ingest.controller.js";

const router = Router();

// Public ingestion endpoint (secured by HMAC-SHA256, NOT user JWT)
router.post(
  "/:slug",
  resolveEndpoint,
  verifyWebhookSignature,
  handleIngestWebhook
);

export default router;