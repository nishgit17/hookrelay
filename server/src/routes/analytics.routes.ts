import { Router } from "express";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { handleGetAnalyticsOverview } from "../controllers/analytics.controller.js";

const router = Router();

router.use(requireAuth);

router.get("/overview",handleGetAnalyticsOverview);

export default router;
