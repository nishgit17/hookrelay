import net from "node:net";
import { env } from "../config/env.js";
import { ApiError } from "./ApiError.js";

const BLOCKED_HOSTNAMES = new Set([
  "0.0.0.0",
  "metadata.google.internal",
  "metadata.goog",
]);

const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1", "::1"]);

const isPrivateOrReservedIPv4 = (ip: string): { blocked: boolean; isLoopback: boolean } => {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return { blocked: true, isLoopback: false };
  }

  const [a, b] = parts;

  // 127.0.0.0/8 - Loopback
  if (a === 127) return { blocked: true, isLoopback: true };

  // 0.0.0.0/8 - Current network
  if (a === 0) return { blocked: true, isLoopback: false };

  // 10.0.0.0/8 - Private RFC 1918
  if (a === 10) return { blocked: true, isLoopback: false };

  // 172.16.0.0/12 - Private RFC 1918 (172.16.0.0 - 172.31.255.255)
  if (a === 172 && b >= 16 && b <= 31) return { blocked: true, isLoopback: false };

  // 192.168.0.0/16 - Private RFC 1918
  if (a === 192 && b === 168) return { blocked: true, isLoopback: false };

  // 169.254.0.0/16 - Link-local & AWS/GCP/Azure Cloud Metadata
  if (a === 169 && b === 254) return { blocked: true, isLoopback: false };

  // 100.64.0.0/10 - Carrier-Grade NAT (RFC 6598)
  if (a === 100 && b >= 64 && b <= 127) return { blocked: true, isLoopback: false };

  return { blocked: false, isLoopback: false };
};

const isPrivateOrReservedIPv6 = (ip: string): { blocked: boolean; isLoopback: boolean } => {
  const normalized = ip.toLowerCase();

  if (normalized === "::1") return { blocked: true, isLoopback: true };
  if (normalized === "::") return { blocked: true, isLoopback: false };

  // Block IPv4-mapped IPv6 addresses (e.g., ::ffff:169.254.169.254)
  if (normalized.startsWith("::ffff:")) return { blocked: true, isLoopback: false };

  // Unique local addresses (fc00::/7)
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) {
    return { blocked: true, isLoopback: false };
  }

  // Link-local addresses (fe80::/10)
  if (/^fe[89ab]/.test(normalized)) {
    return { blocked: true, isLoopback: false };
  }

  return { blocked: false, isLoopback: false };
};

export const validateTargetUrl = (rawUrl: string): void => {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new ApiError(400, "Target URL is not a valid URL");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ApiError(400, "Target URL must use http:// or https://");
  }

  if (parsed.username || parsed.password) {
    throw new ApiError(400, "Target URL must not contain embedded credentials");
  }

  // Strip IPv6 square brackets (e.g., "[::1]" -> "::1")
  const rawHost = parsed.hostname.toLowerCase();
  const hostname =
    rawHost.startsWith("[") && rawHost.endsWith("]")
      ? rawHost.slice(1, -1)
      : rawHost;

  if (BLOCKED_HOSTNAMES.has(hostname)) {
    throw new ApiError(400, "Target URL points to a restricted host");
  }

  const isDev = env.NODE_ENV === "development";

  if (LOOPBACK_HOSTNAMES.has(hostname)) {
    if (!isDev) {
      throw new ApiError(400, "Loopback target URLs are not allowed in production");
    }
    return;
  }

  const ipVersion = net.isIP(hostname);

  if (ipVersion === 4) {
    const check = isPrivateOrReservedIPv4(hostname);
    if (check.blocked && !(check.isLoopback && isDev)) {
      throw new ApiError(400, "Target URL cannot point to a private or reserved IP address");
    }
  } else if (ipVersion === 6) {
    const check = isPrivateOrReservedIPv6(hostname);
    if (check.blocked && !(check.isLoopback && isDev)) {
      throw new ApiError(400, "Target URL cannot point to a private or reserved IPv6 address");
    }
  }
};