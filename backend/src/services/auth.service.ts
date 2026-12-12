import crypto from 'crypto';
import type { CookieOptions } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { User, type UserDocument } from '../models';
import type { JwtAdminPayload } from '../types/api.types';
import { AppError } from '../utils/AppError';
import type {
  ForgotPasswordInput,
  LoginInput,
  ResetPasswordInput,
  SignupInput,
} from '../validations/auth.validation';

export interface PublicAdminProfile {
  id: string;
  name: string;
  email: string;
  role: 'admin';
  lastLoginAt?: Date;
  createdAt: Date;
}

function toPublicAdmin(user: UserDocument): PublicAdminProfile {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

function parseDurationMs(duration: string): number {
  const match = /^(\d+)([smhd])$/i.exec(duration.trim());
  if (!match) {
    return 7 * 24 * 60 * 60 * 1000;
  }
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return value * (multipliers[unit] ?? 24 * 60 * 60 * 1000);
}

export function getAuthCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.isProduction,
    // Cross-domain Vercel web <-> Render API requires SameSite=None over HTTPS in production
    sameSite: env.isProduction ? 'none' : 'lax',
    path: '/',
    maxAge: parseDurationMs(env.JWT_EXPIRES_IN),
  };
}

export function signAdminToken(user: UserDocument): string {
  const payload: JwtAdminPayload = {
    sub: user._id.toString(),
    email: user.email,
    role: user.role,
    tokenVersion: user.tokenVersion ?? 0,
  };

  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

function hashResetToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function getSignupStatus(): Promise<{
  adminExists: boolean;
  allowSignup: boolean;
}> {
  const existing = await User.exists({});
  return { adminExists: Boolean(existing), allowSignup: true };
}

export async function signupAdmin(input: SignupInput): Promise<{
  token: string;
  admin: PublicAdminProfile;
}> {
  const normalizedEmail = input.email.toLowerCase().trim();
  const existingByEmail = await User.exists({ email: normalizedEmail });
  if (existingByEmail) {
    throw new AppError(
      'An account with this email is already registered. Please sign in instead.',
      409
    );
  }

  // Ensure legacy single-admin unique index is removed from existing MongoDB deployments
  await User.collection.dropIndex('singletonKey_1').catch(() => undefined);

  try {
    const adminUser = await User.create({
      name: input.name.trim(),
      email: normalizedEmail,
      passwordHash: input.password,
      role: 'admin',
      isActive: true,
      lastLoginAt: new Date(),
    });

    const token = signAdminToken(adminUser);
    return {
      token,
      admin: toPublicAdmin(adminUser),
    };
  } catch (error: unknown) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: number }).code === 11000
    ) {
      throw new AppError(
        'An account with this email is already registered. Please sign in instead.',
        409
      );
    }
    throw error;
  }
}

export async function loginAdmin(input: LoginInput): Promise<{
  token: string;
  admin: PublicAdminProfile;
}> {
  const adminUser = await User.findOne({ email: input.email }).select('+passwordHash');

  if (!adminUser) {
    throw new AppError('Invalid email or password', 401);
  }

  if (!adminUser.isActive) {
    throw new AppError('Admin account is disabled', 403);
  }

  const isPasswordValid = await adminUser.comparePassword(input.password);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password', 401);
  }

  adminUser.lastLoginAt = new Date();
  await adminUser.save();

  const token = signAdminToken(adminUser);
  return {
    token,
    admin: toPublicAdmin(adminUser),
  };
}

export async function getAdminProfileById(adminId: string): Promise<PublicAdminProfile> {
  const adminUser = await User.findById(adminId);
  if (!adminUser || !adminUser.isActive) {
    throw new AppError('Admin account not found or inactive', 401);
  }
  return toPublicAdmin(adminUser);
}

export async function requestPasswordReset(input: ForgotPasswordInput): Promise<{
  message: string;
  expiresInMinutes: number;
  devResetToken?: string;
}> {
  const genericMessage =
    'If an admin account matches that email, a password reset code has been generated.';
  const expiresInMinutes = 15;

  const adminUser = await User.findOne({ email: input.email, isActive: true });
  if (!adminUser) {
    return { message: genericMessage, expiresInMinutes };
  }

  const rawToken = crypto.randomBytes(24).toString('hex');
  adminUser.resetPasswordTokenHash = hashResetToken(rawToken);
  adminUser.resetPasswordExpiresAt = new Date(Date.now() + expiresInMinutes * 60 * 1000);
  await adminUser.save();

  console.info(
    `[Auth] Password reset requested for ${adminUser.email}. Token expires in ${expiresInMinutes}m.`
  );
  if (!env.isProduction) {
    console.info(`[Auth][Dev] Password reset token: ${rawToken}`);
  }

  return {
    message: genericMessage,
    expiresInMinutes,
    ...(env.isDevelopment ? { devResetToken: rawToken } : {}),
  };
}

export async function resetAdminPassword(input: ResetPasswordInput): Promise<void> {
  const tokenHash = hashResetToken(input.token);

  const adminUser = await User.findOne({
    resetPasswordTokenHash: tokenHash,
    resetPasswordExpiresAt: { $gt: new Date() },
    isActive: true,
  }).select('+passwordHash +resetPasswordTokenHash +resetPasswordExpiresAt');

  if (!adminUser) {
    throw new AppError('Password reset token is invalid or has expired', 400);
  }

  adminUser.passwordHash = input.newPassword;
  adminUser.resetPasswordTokenHash = undefined;
  adminUser.resetPasswordExpiresAt = undefined;
  adminUser.tokenVersion = (adminUser.tokenVersion ?? 0) + 1;
  await adminUser.save();
}
