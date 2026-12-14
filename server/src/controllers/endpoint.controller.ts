import { z } from "zod";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import {
  createEndpoint,
  getUserEndpoints,
  getEndpointById,
  updateEndpoint,
  toggleEndpointStatus,
  rotateEndpointSecret,
  deleteEndpoint,
} from "../services/endpoint.service.js";

const targetUrlField = z
  .string()
  .trim()
  .url("Target URL must be a valid URL")
  .refine(
    (url) => url.startsWith("http://") || url.startsWith("https://"),
    "Target URL must use http:// or https://"
  );

const createEndpointSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(80, "Name cannot exceed 80 characters"),
  description: z
    .string()
    .trim()
    .max(300, "Description cannot exceed 300 characters")
    .optional(),
  targetUrl: targetUrlField,
  maxRetries: z.number().int().min(0).max(10).optional(),
  rateLimitPerMin: z.number().int().min(1).max(1000).optional(),
  timeoutMs: z.number().int().min(1000).max(30000).optional(),
});

const updateEndpointSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(80, "Name cannot exceed 80 characters")
      .optional(),
    description: z
      .string()
      .trim()
      .max(300, "Description cannot exceed 300 characters")
      .optional(),
    targetUrl: targetUrlField.optional(),
    maxRetries: z.number().int().min(0).max(10).optional(),
    rateLimitPerMin: z.number().int().min(1).max(1000).optional(),
    timeoutMs: z.number().int().min(1000).max(30000).optional(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one valid field must be provided to update"
  );

const toggleEndpointSchema = z.object({
  isActive: z.boolean().optional(),
});

const extractIdParam = (id: string | string[] | undefined): string => {
  if (typeof id !== "string" || !id.trim()) {
    throw new ApiError(400, "Invalid endpoint ID");
  }
  return id;
};

export const handleCreateEndpoint = asyncHandler(async (req, res) => {
  if (!req.user) throw new ApiError(401, "Unauthorized");

  const parsed = createEndpointSchema.safeParse(req.body);
  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => issue.message);
    throw new ApiError(400, "Validation failed", errors);
  }

  const endpoint = await createEndpoint(req.user.userId, parsed.data);

  res.status(201).json({
    success: true,
    message: "Endpoint created successfully",
    data: { endpoint },
  });
});

export const handleListEndpoints = asyncHandler(async (req, res) => {
  if (!req.user) throw new ApiError(401, "Unauthorized");

  const endpoints = await getUserEndpoints(req.user.userId);

  res.status(200).json({
    success: true,
    count: endpoints.length,
    data: { endpoints },
  });
});

export const handleGetEndpoint = asyncHandler(async (req, res) => {
  if (!req.user) throw new ApiError(401, "Unauthorized");

  const id = extractIdParam(req.params.id);
  const endpoint = await getEndpointById(req.user.userId, id);

  res.status(200).json({
    success: true,
    data: { endpoint },
  });
});

export const handleUpdateEndpoint = asyncHandler(async (req, res) => {
  if (!req.user) throw new ApiError(401, "Unauthorized");

  const id = extractIdParam(req.params.id);
  const parsed = updateEndpointSchema.safeParse(req.body);
  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => issue.message);
    throw new ApiError(400, "Validation failed", errors);
  }

  const endpoint = await updateEndpoint(req.user.userId, id, parsed.data);

  res.status(200).json({
    success: true,
    message: "Endpoint updated successfully",
    data: { endpoint },
  });
});

export const handleToggleEndpoint = asyncHandler(async (req, res) => {
  if (!req.user) throw new ApiError(401, "Unauthorized");

  const id = extractIdParam(req.params.id);
  const parsed = toggleEndpointSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => issue.message);
    throw new ApiError(400, "Validation failed", errors);
  }

  const endpoint = await toggleEndpointStatus(
    req.user.userId,
    id,
    parsed.data.isActive
  );

  res.status(200).json({
    success: true,
    message: `Endpoint ${endpoint.isActive ? "resumed" : "paused"} successfully`,
    data: { endpoint },
  });
});

export const handleRotateSecret = asyncHandler(async (req, res) => {
  if (!req.user) throw new ApiError(401, "Unauthorized");

  const id = extractIdParam(req.params.id);
  const endpoint = await rotateEndpointSecret(req.user.userId, id);

  res.status(200).json({
    success: true,
    message: "Signing secret rotated successfully",
    data: { endpoint },
  });
});

export const handleDeleteEndpoint = asyncHandler(async (req, res) => {
  if (!req.user) throw new ApiError(401, "Unauthorized");

  const id = extractIdParam(req.params.id);
  await deleteEndpoint(req.user.userId, id);

  res.status(200).json({
    success: true,
    message: "Endpoint deleted successfully",
  });
});