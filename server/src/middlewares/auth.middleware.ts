import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";
import { AuthUser } from "../types/express.js";

export const requireAuth: RequestHandler = (req, _res, next) => {
    const authHeader = req.headers.authorization;

    if(!authHeader || !authHeader.startsWith("Bearer ")) {
        return next(new ApiError(401, "Authentication token missing"));
    }

    const token = authHeader.split(" ")[1];
    if(!token) {
        return next(new ApiError(401, "Authentication token missing"));
    }

    try {
        const decoded = jwt.verify(token, env.JWT_SECRET) as AuthUser;
        req.user = {
            userId: decoded.userId,
            email: decoded.email,
        };
        next();
    } catch {
        next(new ApiError(401, "Invalid or expired authentication token"));
    }
};