import mongoose, { Schema, Document, Model, Types } from "mongoose";

export type WebhookEventStatus =
  | "PENDING"
  | "PROCESSING"
  | "DELIVERED"
  | "RETRYING"
  | "DLQ";

export interface IWebhookEvent extends Document {
  endpointId: Types.ObjectId;
  userId: Types.ObjectId;
  eventType: string;
  headers: Record<string, string>;
  rawBody: string;
  payload: unknown;
  status: WebhookEventStatus;
  attemptCount: number;
  maxRetries: number;
  nextRetryAt: Date;
  lockedAt: Date | null;
  lastError: string | null;
  deliveredAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const webhookEventSchema = new Schema<IWebhookEvent>(
  {
    endpointId: {
      type: Schema.Types.ObjectId,
      ref: "Endpoint",
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    eventType: {
      type: String,
      trim: true,
      default: "webhook.received",
    },
    headers: {
      type: Schema.Types.Mixed,
      default: {},
    },
    rawBody: {
      type: String,
      required: true,
    },
    payload: {
      type: Schema.Types.Mixed,
      required: true,
    },
    status: {
      type: String,
      enum: ["PENDING", "PROCESSING", "DELIVERED", "RETRYING", "DLQ"],
      default: "PENDING",
      index: true,
    },
    attemptCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    maxRetries: {
      type: Number,
      required: true,
      min: 0,
    },
    nextRetryAt: {
      type: Date,
      default: Date.now,
    },
    lockedAt: {
      type: Date,
      default: null,
    },
    lastError: {
      type: String,
      default: null,
    },
    deliveredAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

// 1. Worker polling index: quickly claim PENDING/RETRYING events due right now
webhookEventSchema.index({ status: 1, nextRetryAt: 1 });

// 2. Dashboard feed index: fetch a user's recent events newest-first
webhookEventSchema.index({ userId: 1, createdAt: -1 });

// 3. Per-endpoint status filtering index (e.g., view DLQ events for one endpoint)
webhookEventSchema.index({ endpointId: 1, status: 1, createdAt: -1 });

// 4. Stale-lock recovery index : find PROCESSING events whose worker likely crashed
webhookEventSchema.index({ status : 1, lockedAt: 1});

export const WebhookEvent: Model<IWebhookEvent> = mongoose.model<IWebhookEvent>(
  "WebhookEvent",
  webhookEventSchema
);