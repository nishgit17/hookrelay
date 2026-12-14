import crypto from "node:crypto";

/**
 * Generates a unique, URL-safe public ingest slug.
 * Example: "ep_4f8a9c2e1b7d6a3f0e5c8b2a" (96 bits of entropy)
 */
export const generateIngestSlug = (): string => {
  return `ep_${crypto.randomBytes(12).toString("hex")}`;
};

/**
 * Generates a high-entropy HMAC signing secret (256 bits).
 * Prefixing with "whsec_" follows the Stripe/Svix convention so
 * developers and secret-scanners immediately recognize webhook secrets.
 */
export const generateSigningSecret = (): string => {
  return `whsec_${crypto.randomBytes(32).toString("hex")}`;
};

/**
 * Masks a signing secret for list views so secrets aren't exposed unnecessarily.
 * Example: "whsec_a1b2...9f0e" -> "whsec_••••••••9f0e"
 */
export const maskSecret = (secret: string): string => {
  if (secret.length <= 10) return "••••••••";
  const prefix = secret.startsWith("whsec_") ? "whsec_" : "";
  const lastFour = secret.slice(-4);
  return `${prefix}••••••••${lastFour}`;
};