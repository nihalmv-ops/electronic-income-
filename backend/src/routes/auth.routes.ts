import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  forgotPasswordController,
  loginController,
  logoutController,
  meController,
  resetPasswordController,
} from '../controllers/auth.controller';
import { requireAdminAuth } from '../middlewares/auth.middleware';
import { validateRequest } from '../middlewares/validateRequest';
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
} from '../validations/auth.validation';

export const authRouter = Router();

const authAttemptLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again in 15 minutes.',
  },
});

authRouter.post('/login', authAttemptLimiter, validateRequest({ body: loginSchema }), loginController);
authRouter.post('/logout', logoutController);
authRouter.get('/me', requireAdminAuth, meController);
authRouter.post(
  '/forgot-password',
  authAttemptLimiter,
  validateRequest({ body: forgotPasswordSchema }),
  forgotPasswordController
);
authRouter.post(
  '/reset-password',
  authAttemptLimiter,
  validateRequest({ body: resetPasswordSchema }),
  resetPasswordController
);
