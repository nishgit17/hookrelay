import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import { env } from "../config/env.js";
import {
  claimNextDueEvent,
  processEvent,
  recoverStaleLocks,
} from "../services/delivery.service.js";

const STALE_SWEEP_INTERVAL_MS = 30_000;

let isShuttingDown = false;
let activeJobPromise: Promise<void> | null = null;
let lastSweepAt = 0;

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

const maybeRecoverStaleLocks = async (): Promise<void> => {
  const now = Date.now();
  if (now - lastSweepAt < STALE_SWEEP_INTERVAL_MS) return;
  lastSweepAt = now;
  await recoverStaleLocks();
};

const runWorkerLoop = async (): Promise<void> => {
  console.log(
    `[Worker] Delivery engine started (poll: ${env.WORKER_POLL_INTERVAL_MS}ms, lockTimeout: ${env.WORKER_LOCK_TIMEOUT_MS}ms, baseBackoff: ${env.WORKER_BASE_RETRY_DELAY_MS}ms)`
  );

  // Run an immediate crash-recovery sweep on boot
  await maybeRecoverStaleLocks();

  while (!isShuttingDown) {
    try {
      await maybeRecoverStaleLocks();

      const event = await claimNextDueEvent();

      if (event) {
        activeJobPromise = processEvent(event);
        await activeJobPromise;
        activeJobPromise = null;
        continue;
      }
    } catch (error) {
      activeJobPromise = null;
      const message = error instanceof Error ? error.message : "Unknown error";
      console.error(`[Worker] Loop error: ${message}`);
    }

    if (!isShuttingDown) {
      await sleep(env.WORKER_POLL_INTERVAL_MS);
    }
  }
};

const shutdown = async (signal: string): Promise<void> => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`\n[Worker] ${signal} received. Finishing active delivery...`);

  if (activeJobPromise) {
    await activeJobPromise.catch(() => { });
  }

  await mongoose.connection.close();
  console.log("[Worker] MongoDB connection closed. Exiting cleanly.");
  process.exit(0);
};

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});
process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});

const startWorker = async (): Promise<void> => {
  await connectDB();
  await runWorkerLoop();
};

void startWorker();