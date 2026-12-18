import mongoose, { Schema, Document, Model, Types } from "mongoose";

export interface IDeliveryAttempt extends Document{
    eventId: Types.ObjectId;
  endpointId: Types.ObjectId;
  userId: Types.ObjectId;
  attemptNumber: number;
  requestUrl: string;
  responseStatusCode: number | null;
  responseBody: string;
  durationMs: number;
  success: boolean;
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const deliveryAttemptSchema = new Schema<IDeliveryAttempt>(
  {
    eventId: {
      type: Schema.Types.ObjectId,
      ref: "WebhookEvent",
      required: true,
      index: true,
    },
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
    attemptNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    requestUrl: {
      type: String,
      required: true,
    },
    responseStatusCode: {
      type: Number,
      default: null,
    },
    responseBody: {
      type: String,
      default: "",
    },
    durationMs: {
      type: Number,
      required: true,
      min: 0,
    },
    success: {
      type: Boolean,
      required: true,
    },
    errorMessage: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

// 1. Chronological timeline for a single event's attempt drawer
deliveryAttemptSchema.index({ eventId: 1, attemptNumber: 1 });

// 2. Fast dashboard aggregation (average latency, 24h success rate per user)
deliveryAttemptSchema.index({ userId: 1, createdAt: -1 });

export const DeliveryAttempt: Model<IDeliveryAttempt> = 
mongoose.model<IDeliveryAttempt>("DeliveryAttempt", deliveryAttemptSchema);