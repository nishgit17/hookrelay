import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import { env } from "../config/env.js";
import {
  claimNextDueEvent,
  processEvent,
} from "../services/delivery.service.js";

let isShuttingDown = false;
let activeJobPromise: Promise<void> | null = null;

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

const runWorkerLoop = async (): Promise<void> => {
  console.log(
    `[Worker] Delivery engine started (poll interval: ${env.WORKER_POLL_INTERVAL_MS}ms)`
  );

  while (!isShuttingDown) {
    try {
      const event = await claimNextDueEvent();

      if (event) {
        activeJobPromise = processEvent(event);
        await activeJobPromise;
        activeJobPromise = null;
        // Immediately check if another due event is waiting instead of sleeping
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

  // Wait for any in-flight HTTP request to finish updating MongoDB before closing DB
  if (activeJobPromise) {
    await activeJobPromise.catch(() => {});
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