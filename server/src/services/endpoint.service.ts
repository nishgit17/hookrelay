import { Endpoint, type IEndpoint } from "../models/endpoint.model.js";
import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";
import {
  generateIngestSlug,
  generateSigningSecret,
  maskSecret,
} from "../utils/crypto.js";
import { validateTargetUrl } from "../utils/urlValidator.js";

export interface CreateEndpointInput {
  name: string;
  description?: string;
  targetUrl: string;
  maxRetries?: number;
  rateLimitPerMin?: number;
  timeoutMs?: number;
}

export interface UpdateEndpointInput {
  name?: string;
  description?: string;
  targetUrl?: string;
  maxRetries?: number;
  rateLimitPerMin?: number;
  timeoutMs?: number;
}

export interface EndpointDTO {
  id: string;
  name: string;
  description: string;
  ingestSlug: string;
  ingestUrl: string;
  targetUrl: string;
  signingSecret: string;
  isActive: boolean;
  maxRetries: number;
  rateLimitPerMin: number;
  timeoutMs: number;
  createdAt: Date;
  updatedAt: Date;
}

const formatEndpoint = (
  endpoint: IEndpoint,
  revealSecret: boolean
): EndpointDTO => {
  const baseUrl = env.BASE_URL.replace(/\/+$/, "");

  return {
    id: endpoint._id.toString(),
    name: endpoint.name,
    description: endpoint.description,
    ingestSlug: endpoint.ingestSlug,
    ingestUrl: `${baseUrl}/ingest/${endpoint.ingestSlug}`,
    targetUrl: endpoint.targetUrl,
    signingSecret: revealSecret
      ? endpoint.signingSecret
      : maskSecret(endpoint.signingSecret),
    isActive: endpoint.isActive,
    maxRetries: endpoint.maxRetries,
    rateLimitPerMin: endpoint.rateLimitPerMin,
    timeoutMs: endpoint.timeoutMs,
    createdAt: endpoint.createdAt,
    updatedAt: endpoint.updatedAt,
  };
};

export const createEndpoint = async (
  userId: string,
  input: CreateEndpointInput
): Promise<EndpointDTO> => {
  validateTargetUrl(input.targetUrl);

  const endpoint = await Endpoint.create({
    userId,
    name: input.name,
    description: input.description ?? "",
    targetUrl: input.targetUrl,
    ingestSlug: generateIngestSlug(),
    signingSecret: generateSigningSecret(),
    maxRetries: input.maxRetries ?? 5,
    rateLimitPerMin: input.rateLimitPerMin ?? 60,
    timeoutMs: input.timeoutMs ?? 5000,
  });

  return formatEndpoint(endpoint, true);
};

export const getUserEndpoints = async (
  userId: string
): Promise<EndpointDTO[]> => {
  const endpoints = await Endpoint.find({ userId }).sort({ createdAt: -1 });
  return endpoints.map((ep) => formatEndpoint(ep, false));
};

export const getEndpointById = async (
  userId: string,
  endpointId: string
): Promise<EndpointDTO> => {
  const endpoint = await Endpoint.findOne({ _id: endpointId, userId });
  if (!endpoint) {
    throw new ApiError(404, "Endpoint not found");
  }

  return formatEndpoint(endpoint, true);
};

export const updateEndpoint = async (
  userId: string,
  endpointId: string,
  input: UpdateEndpointInput
): Promise<EndpointDTO> => {
  if (input.targetUrl !== undefined) {
    validateTargetUrl(input.targetUrl);
  }

  // Explicit allowlist prevents mass-assignment of protected fields (userId, ingestSlug, signingSecret)
  const updates: Partial<
    Pick<
      IEndpoint,
      "name" | "description" | "targetUrl" | "maxRetries" | "rateLimitPerMin" | "timeoutMs"
    >
  > = {};

  if (input.name !== undefined) updates.name = input.name;
  if (input.description !== undefined) updates.description = input.description;
  if (input.targetUrl !== undefined) updates.targetUrl = input.targetUrl;
  if (input.maxRetries !== undefined) updates.maxRetries = input.maxRetries;
  if (input.rateLimitPerMin !== undefined) updates.rateLimitPerMin = input.rateLimitPerMin;
  if (input.timeoutMs !== undefined) updates.timeoutMs = input.timeoutMs;

  const endpoint = await Endpoint.findOneAndUpdate(
    { _id: endpointId, userId },
    { $set: updates },
    { new: true, runValidators: true }
  );

  if (!endpoint) {
    throw new ApiError(404, "Endpoint not found");
  }

  return formatEndpoint(endpoint, false);
};

export const toggleEndpointStatus = async (
  userId: string,
  endpointId: string,
  explicitState?: boolean
): Promise<EndpointDTO> => {
  const endpoint = await Endpoint.findOne({ _id: endpointId, userId });
  if (!endpoint) {
    throw new ApiError(404, "Endpoint not found");
  }

  endpoint.isActive =
    explicitState !== undefined ? explicitState : !endpoint.isActive;
  await endpoint.save();

  return formatEndpoint(endpoint, false);
};

export const rotateEndpointSecret = async (
  userId: string,
  endpointId: string
): Promise<EndpointDTO> => {
  const newSecret = generateSigningSecret();

  const endpoint = await Endpoint.findOneAndUpdate(
    { _id: endpointId, userId },
    { $set: { signingSecret: newSecret } },
    { new: true }
  );

  if (!endpoint) {
    throw new ApiError(404, "Endpoint not found");
  }

  // Reveal the brand-new secret so the user can update their webhook consumer immediately
  return formatEndpoint(endpoint, true);
};

export const deleteEndpoint = async (
  userId: string,
  endpointId: string
): Promise<void> => {
  const deleted = await Endpoint.findOneAndDelete({ _id: endpointId, userId });
  if (!deleted) {
    throw new ApiError(404, "Endpoint not found");
  }
};