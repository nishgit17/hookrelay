import "dotenv/config";

interface EnvConfig {
  PORT: number;
  NODE_ENV: "development" | "production" | "test";
  MONGO_URI: string;
  CORS_ORIGIN: string;
  JWT_SECRET: string;
  JWT_EXPIRES_IN: string;
  BASE_URL: string;
  WORKER_POLL_INTERVAL_MS: number;
  WORKER_LOCK_TIMEOUT_MS: number;
  WORKER_BASE_RETRY_DELAY_MS: number;
  WORKER_MAX_RETRY_DELAY_MS: number;
}

const getEnv = (key: string, fallback?: string): string => {
  const value = process.env[key] ?? fallback;
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
};

export const env: EnvConfig = {
  PORT: Number(getEnv("PORT", "5000")),
  NODE_ENV: getEnv("NODE_ENV", "development") as EnvConfig["NODE_ENV"],
  MONGO_URI: getEnv("MONGO_URI"),
  CORS_ORIGIN: getEnv("CORS_ORIGIN", "http://localhost:5173"),
  JWT_SECRET: getEnv("JWT_SECRET"),
  JWT_EXPIRES_IN: getEnv("JWT_EXPIRES_IN", "7d"),
  BASE_URL: getEnv("BASE_URL", "http://localhost:5000"),
  WORKER_POLL_INTERVAL_MS: Number(getEnv("WORKER_POLL_INTERVAL_MS", "2000")),
  WORKER_LOCK_TIMEOUT_MS: Number(getEnv("WORKER_LOCK_TIMEOUT_MS", "60000")),
  WORKER_BASE_RETRY_DELAY_MS: Number(
    getEnv("WORKER_BASE_RETRY_DELAY_MS", "5000")
  ),
  WORKER_MAX_RETRY_DELAY_MS: Number(
    getEnv("WORKER_MAX_RETRY_DELAY_MS", "3600000")
  ),
};