import type { IEndpoint } from "../models/endpoint.model.js";

export interface AuthUser {
  userId: string;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      rawBody?: Buffer;
      endpoint?: IEndpoint;
    }
  }
}

export {};