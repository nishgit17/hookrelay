import type { ErrorRequestHandler } from "express";
import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError.js";
import { env } from "../config/env.js";

interface MongoDuplicateKeyError extends Error {
  code?: number;
  keyValue?: Record<string, unknown>;
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  let error: ApiError;

  if (err instanceof ApiError) {
    error = err;
  } else if (err instanceof mongoose.Error.CastError) {
    error = new ApiError(400, `Invalid ${err.path}: ${String(err.value)}`);
  } else if (err instanceof mongoose.Error.ValidationError) {
    const messages = Object.values(err.errors).map((val) => val.message);
    error = new ApiError(400, "Validation failed", messages);
  } else if ((err as MongoDuplicateKeyError).code === 11000) {
    const keyValue = (err as MongoDuplicateKeyError).keyValue ?? {};
    const field = Object.keys(keyValue)[0] ?? "Field";
    error = new ApiError(409, `${field} already exists`);
  } else {
    const message =
      err instanceof Error ? err.message : "Internal Server Error";
    error = new ApiError(500, message);
  }

  res.status(error.statusCode).json({
    success: false,
    message: error.message,
    errors: error.errors,
    ...(env.NODE_ENV === "development" && { stack: error.stack }),
  });
};
