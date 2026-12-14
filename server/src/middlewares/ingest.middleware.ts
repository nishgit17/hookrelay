import type { RequestHandler } from "express";
import { Endpoint } from "../models/endpoint.model.js";
import { ApiError } from "../utils/ApiError.js";
import { verifyHmacSignature } from "../utils/crypto.js";

/**
 * Looks up the target Endpoint by public :slug and verifies it is active.
 */
export const resolveEndpoint: RequestHandler = async (req, _res, next) => {
  try {
    const { slug } = req.params;
    if (typeof slug !== "string" || !slug.trim()) {
      return next(new ApiError(400, "Invalid ingest slug"));
    }

    const endpoint = await Endpoint.findOne({ ingestSlug: slug });
    if (!endpoint) {
      return next(new ApiError(404, "Webhook endpoint not found"));
    }

    if (!endpoint.isActive) {
      return next(
        new ApiError(403, "This webhook endpoint is currently paused")
      );
    }

    req.endpoint = endpoint;
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Verifies the X-HookRelay-Signature header against req.rawBody using
 * the resolved endpoint's signingSecret in constant time.
 */
export const verifyWebhookSignature: RequestHandler = (req, _res, next) => {
  if (!req.endpoint) {
    return next(new ApiError(500, "Endpoint context missing before verification"));
  }

  const signatureHeader = req.headers["x-hookrelay-signature"];
  if (typeof signatureHeader !== "string" || !signatureHeader.trim()) {
    return next(new ApiError(401, "Missing X-HookRelay-Signature header"));
  }

  if (!req.rawBody || req.rawBody.length === 0) {
    return next(new ApiError(400, "Webhook request body cannot be empty"));
  }

  const isValid = verifyHmacSignature(
    req.endpoint.signingSecret,
    req.rawBody,
    signatureHeader
  );

  if (!isValid) {
    return next(new ApiError(401, "Invalid webhook signature"));
  }

  next();
};