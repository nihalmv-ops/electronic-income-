import type { Request, Response } from 'express';
import { env } from '../config/env';
import {
  getAdminProfileById,
  getAuthCookieOptions,
  loginAdmin,
  requestPasswordReset,
  resetAdminPassword,
} from '../services/auth.service';
import type { AuthenticatedRequest } from '../types/api.types';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import type {
  ForgotPasswordInput,
  LoginInput,
  ResetPasswordInput,
} from '../validations/auth.validation';

export const loginController = asyncHandler(async (req: Request, res: Response) => {
  const payload = req.body as LoginInput;
  const { token, admin } = await loginAdmin(payload);

  res.cookie(env.COOKIE_NAME, token, getAuthCookieOptions());

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: {
      admin,
      token,
    },
  });
});

export const logoutController = asyncHandler(async (_req: Request, res: Response) => {
  res.clearCookie(env.COOKIE_NAME, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'lax',
    path: '/',
  });

  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
    data: null,
  });
});

export const meController = asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  if (!req.admin) {
    throw new AppError('Authentication required', 401);
  }

  const admin = await getAdminProfileById(req.admin.id);

  res.status(200).json({
    success: true,
    data: { admin },
  });
});

export const forgotPasswordController = asyncHandler(async (req: Request, res: Response) => {
  const payload = req.body as ForgotPasswordInput;
  const result = await requestPasswordReset(payload);

  res.status(200).json({
    success: true,
    message: result.message,
    data: {
      expiresInMinutes: result.expiresInMinutes,
      ...(result.devResetToken ? { devResetToken: result.devResetToken } : {}),
    },
  });
});

export const resetPasswordController = asyncHandler(async (req: Request, res: Response) => {
  const payload = req.body as ResetPasswordInput;
  await resetAdminPassword(payload);

  res.clearCookie(env.COOKIE_NAME, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'lax',
    path: '/',
  });

  res.status(200).json({
    success: true,
    message: 'Password has been reset successfully. Please sign in with your new password.',
    data: null,
  });
});
