import { Router } from "express";
import { requireAuth } from "../middlewares/auth.middleware.js";
import {
    handleListEvents,
    handleGetEventStats,
    handleGetEvent,
    handleGetEventAttempts,
    handleReplayEvent,
    handleBulkReplayDlq,
} from "../controllers/event.controller.js"

const router = Router();

router.use(requireAuth);

router.get("/", handleListEvents);
router.get("/stats", handleGetEventStats);
router.post("/dlq/replay", handleBulkReplayDlq);
router.get("/:id", handleGetEvent);
router.get("/:id/attempts", handleGetEventAttempts);
router.post("/:id/replay", handleReplayEvent);

export default router;