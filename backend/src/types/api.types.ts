import type { Request } from 'express';

export interface ApiSuccessResponse<T = unknown> {
  success: true;
  message?: string;
  data: T;
  meta?: Record<string, unknown>;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  errors?: unknown;
  stack?: string;
}

export interface JwtAdminPayload {
  sub: string;
  email: string;
  role: 'admin';
  tokenVersion: number;
  iat?: number;
  exp?: number;
}

export interface AuthenticatedRequest extends Request {
  admin?: {
    id: string;
    email: string;
    name: string;
    role: 'admin';
  };
}
