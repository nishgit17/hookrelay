export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface AuthPayload {
  user: User;
  token: string;
}

export interface ApiSuccessResponse<T> {
  success: true;
  message?: string;
  count?: number;
  data: T;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  errors?: string[];
}