import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env.js";
import { ApiError } from "./utils/ApiError.js";
import { errorHandler } from "./middlewares/error.middleware.js";
import authRoutes from "./routes/auth.routes.js";
import endpointRoutes from "./routes/endpoint.routes.js";
import ingestRoutes from "./routes/ingest.routes.js";
import eventRoutes from "./routes/event.routes.js";
import analyticsRoutes from "./routes/analytics.routes.js";

const app = express();

//1. Security and Logging
app.use(helmet());
app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
if (env.NODE_ENV === 'development') {
    app.use(morgan("dev"));
}

// 2. Body Parsing (preserve exact raw bytes on req.rawBody for HMAC verification)
app.use(
    express.json({
        limit: "1mb",
        verify: (req, _res, buf) => {
            (req as express.Request).rawBody = buf;
        },
    })
);
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

//3. API Routes
app.get("/api/v1/health", (_req, res) => {
    res.status(200).json({
        success: true,
        message: "HookRelay API is running",
        timeStamp: new Date().toISOString(),
    });
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/endpoints", endpointRoutes);
app.use("/api/v1/events", eventRoutes);
app.use("/api/v1/analytics", analyticsRoutes);
app.use("/ingest", ingestRoutes);

//4. Catch-all 404(compatible with both Express 4 and Express 5)
app.use((req, _res, next) => {
    next(new ApiError(404, `Route not found: ${req.originalUrl}`));
});

//5. Global Error Handler (must be registered last)
app.use(errorHandler);

export default app;