import type { ApiErrorResponse, ApiSuccessResponse } from "../types/auth";

export const AUTH_TOKEN_KEY = "hookrelay_auth_token";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000"
).replace(/\/+$/, "");

export class ApiClientError extends Error {
  readonly statusCode: number;
  readonly errors: string[];

  constructor(statusCode: number, message: string, errors: string[] = []) {
    super(message);
    this.name = "ApiClientError";
    this.statusCode = statusCode;
    this.errors = errors;
  }
}

export const getStoredToken = (): string | null =>
  localStorage.getItem(AUTH_TOKEN_KEY);

export const setStoredToken = (token: string): void => {
  localStorage.setItem(AUTH_TOKEN_KEY, token);
};

export const clearStoredToken = (): void => {
  localStorage.removeItem(AUTH_TOKEN_KEY);
};

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  auth?: boolean;
  signal?: AbortSignal;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<ApiSuccessResponse<T>> {
  const { method = "GET", body, auth = true, signal } = options;

  const headers: Record<string, string> = {};

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (auth) {
    const token = getStoredToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw error;
    }
    throw new ApiClientError(
      0,
      "Unable to reach HookRelay API. Make sure the backend server is running."
    );
  }

  const parsed = await response.json().catch(() => null);

  if (!response.ok) {
    const errBody = parsed as ApiErrorResponse | null;
    throw new ApiClientError(
      response.status,
      errBody?.message || `Request failed with status ${response.status}`,
      errBody?.errors ?? []
    );
  }

  return parsed as ApiSuccessResponse<T>;
}

export const api = {
  get: <T>(path: string, options?: Omit<RequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "GET" }),
  post: <T>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions, "method" | "body">
  ) => apiRequest<T>(path, { ...options, method: "POST", body }),
  patch: <T>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions, "method" | "body">
  ) => apiRequest<T>(path, { ...options, method: "PATCH", body }),
  delete: <T>(
    path: string,
    options?: Omit<RequestOptions, "method" | "body">
  ) => apiRequest<T>(path, { ...options, method: "DELETE" }),
};