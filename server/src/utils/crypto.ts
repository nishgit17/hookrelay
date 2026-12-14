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
 */
export const generateSigningSecret = (): string => {
  return `whsec_${crypto.randomBytes(32).toString("hex")}`;
};

/**
 * Masks a signing secret for list views.
 */
export const maskSecret = (secret: string): string => {
  if (secret.length <= 10) return "••••••••";
  const prefix = secret.startsWith("whsec_") ? "whsec_" : "";
  const lastFour = secret.slice(-4);
  return `${prefix}••••••••${lastFour}`;
};

/**
 * Computes a hex-encoded HMAC-SHA256 digest of the raw payload bytes.
 */
export const computeHmacSignature = (
  secret: string,
  payload: Buffer | string
): string => {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
};

/**
 * Verifies an inbound signature header ("sha256=<64-char-hex>") in constant time.
 */
export const verifyHmacSignature = (
  secret: string,
  rawBody: Buffer,
  signatureHeader: string
): boolean => {
  const prefix = "sha256=";
  if (!signatureHeader.startsWith(prefix)) {
    return false;
  }

  const receivedHex = signatureHeader.slice(prefix.length).trim();
  // A valid SHA-256 hex digest is always exactly 64 hex characters (32 bytes)
  if (receivedHex.length !== 64 || !/^[a-f0-9]+$/i.test(receivedHex)) {
    return false;
  }

  const expectedHex = computeHmacSignature(secret, rawBody);

  const receivedBuf = Buffer.from(receivedHex, "hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");

  // timingSafeEqual throws a RangeError if buffer lengths differ
  if (receivedBuf.length !== expectedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(receivedBuf, expectedBuf);
};