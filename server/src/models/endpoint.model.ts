import mongoose, { Schema, Document, Model, Types } from "mongoose";

export interface IEndpoint extends Document {
    userId: Types.ObjectId;
    name: string;
    description: string;
    ingestSlug: string;
    targetUrl: string;
    signingSecret: string;
    isActive: boolean;
    maxRetries: number;
    rateLimitPerMin: number;
    timeoutMs: number;
    createdAt: Date;
    updatedAt: Date;
}

const endpointSchema = new Schema<IEndpoint>(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: "User",
            required: [true, "Owner userId is required"],
            index: true,
        },
        name: {
            type: String,
            required: [true, "Endpoint name is required"],
            trim: true,
            minLength: [2, "Name must be at least 2 characters"],
            maxLength: [80, "Name cannot exceed 80 characters"],
        },
        description: {
            type: String,
            required: [true, "Endpoint name is required"],
            trim: true,
            minLength: [2, "Name must be at least 2 characters"],
            maxLength: [80, "Name cannot exceed 80 characters"],
        },
        ingestSlug: {
            type: String,
            required: true,
            unique: true,
            index: true,
        },
        targetUrl: {
            type: String,
            required: [true, "Target URL is required"],
            trim: true,
        },
        signingSecret: {
            type: String,
            required: true,
        },
        isActive: {
            type: Boolean,
            default: true,
        },
        maxRetries: {
            type: Number,
            default: 5,
            min: [0, "maxRetries cannot be negative"],
            max: [10, "maxRetries cannot exceed 10"],
        },
        rateLimitPerMin: {
            type: Number,
            default: 60,
            min: [1, "Rate limit must be at least 1 req/min"],
            max: [1000, "Rate limit cannot exceed 1000 req/min"],
        },
        timeoutMs: {
            type: Number,
            default: 5000,
            min: [1000, "Timeout must be at least 1000ms"],
            max: [30000, "Timeout cannot exceed 30000ms"],
        },
    },
    { timestamps: true }
);

// Compound index for fast dashboard listing: "fetch this user's endpoints, newest first"
endpointSchema.index({ userId: 1, createdAt: -1 });

export const Endpoint: Model<IEndpoint> = mongoose.model<IEndpoint>(
    "Endpoint",
    endpointSchema
);