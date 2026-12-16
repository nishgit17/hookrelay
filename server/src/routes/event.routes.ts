import { Router } from "express";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { 
    handleListEvents,
    handleGetEventStats,
    handleGetEvent,
} from "../controllers/event.controller.js"

const router = Router();

router.use(requireAuth);

router.get("/", handleListEvents);
router.get("/stats", handleGetEventStats);
router.get("/:id", handleGetEvent);

export default router;