import type { NextFunction, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { User } from '../models';
import type { AuthenticatedRequest, JwtAdminPayload } from '../types/api.types';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';

export const requireAdminAuth = asyncHandler(
  async (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    const bearerToken =
      authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const cookieToken =
      typeof req.cookies?.[env.COOKIE_NAME] === 'string'
        ? req.cookies[env.COOKIE_NAME].trim()
        : '';

    const token = bearerToken || cookieToken;
    if (!token) {
      throw new AppError('Authentication required', 401);
    }

    const decoded = jwt.verify(token, env.JWT_SECRET) as JwtAdminPayload;
    if (!decoded.sub || decoded.role !== 'admin') {
      throw new AppError('Forbidden: admin access required', 403);
    }

    const adminUser = await User.findById(decoded.sub).lean();
    if (!adminUser || !adminUser.isActive) {
      throw new AppError('Admin account not found or inactive', 401);
    }

    if ((adminUser.tokenVersion ?? 0) !== (decoded.tokenVersion ?? 0)) {
      throw new AppError('Session has been invalidated. Please log in again.', 401);
    }

    req.admin = {
      id: adminUser._id.toString(),
      email: adminUser.email,
      name: adminUser.name,
      role: 'admin',
    };

    next();
  }
);
