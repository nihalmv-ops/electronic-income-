import type {
  AdminUser,
  ForgotPasswordResponseData,
  LoginRequest,
  LoginResponseData,
  ResetPasswordRequest,
} from '../types/auth.types';
import { apiRequest } from './apiClient';

export const authService = {
  async login(credentials: LoginRequest): Promise<AdminUser> {
    const response = await apiRequest<LoginResponseData>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
      skipAuthRedirect: true,
    });
    return response.data.admin;
  },

  async logout(): Promise<void> {
    await apiRequest<null>('/api/v1/auth/logout', {
      method: 'POST',
      skipAuthRedirect: true,
    });
  },

  async getCurrentAdmin(): Promise<AdminUser> {
    const response = await apiRequest<{ admin: AdminUser }>('/api/v1/auth/me', {
      method: 'GET',
      skipAuthRedirect: true,
    });
    return response.data.admin;
  },

  async requestPasswordReset(email: string): Promise<{
    message: string;
    data: ForgotPasswordResponseData;
  }> {
    const response = await apiRequest<ForgotPasswordResponseData>('/api/v1/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
      skipAuthRedirect: true,
    });
    return {
      message: response.message || 'Reset instructions generated.',
      data: response.data,
    };
  },

  async resetPassword(payload: ResetPasswordRequest): Promise<string> {
    const response = await apiRequest<null>('/api/v1/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
      skipAuthRedirect: true,
    });
    return response.message || 'Password reset successful.';
  },
};
