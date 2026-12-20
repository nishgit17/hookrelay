import { z } from "zod";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { getAnalyticsOverview } from "../services/analytics.service.js";

const overviewQuerySchema = z.object({
  range: z.enum(["24h", "7d", "30d"]).default("24h"),
});

export const handleGetAnalyticsOverview = asyncHandler(async (req, res) => {
  if (!req.user) throw new ApiError(401, "Unauthorized");

  const parsed = overviewQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => issue.message);
    throw new ApiError(400, "Invalid analytics range (use 24h, 7d, or 30d)", errors);
  }

  const overview = await getAnalyticsOverview(req.user.userId, parsed.data.range);

  res.status(200).json({
    success: true,
    data: overview,
  });
});