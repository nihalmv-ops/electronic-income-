import type {
  AdminUser,
  ForgotPasswordResponseData,
  LoginRequest,
  LoginResponseData,
  ResetPasswordRequest,
  SignupRequest,
  SignupStatusData,
} from '../types/auth.types';
import { apiRequest } from './apiClient';
import { tokenStorage } from './tokenStorage';

export const authService = {
  async checkHealth(): Promise<{ status: string; database?: { state: string } }> {
    const response = await apiRequest<{ status: string; database?: { state: string } }>(
      '/api/v1/health',
      {
        method: 'GET',
        skipAuthHandler: true,
        skipAuthHeader: true,
      }
    );
    return response.data;
  },

  async getSignupStatus(): Promise<SignupStatusData> {
    const response = await apiRequest<SignupStatusData>('/api/v1/auth/signup-status', {
      method: 'GET',
      skipAuthHandler: true,
      skipAuthHeader: true,
    });
    return response.data;
  },

  async signup(payload: SignupRequest): Promise<AdminUser> {
    const response = await apiRequest<LoginResponseData>('/api/v1/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
      skipAuthHandler: true,
      skipAuthHeader: true,
    });
    await tokenStorage.setToken(response.data.token);
    return response.data.admin;
  },

  async login(credentials: LoginRequest): Promise<AdminUser> {
    const response = await apiRequest<LoginResponseData>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
      skipAuthHandler: true,
      skipAuthHeader: true,
    });
    await tokenStorage.setToken(response.data.token);
    return response.data.admin;
  },

  async logout(): Promise<void> {
    try {
      await apiRequest<null>('/api/v1/auth/logout', {
        method: 'POST',
        skipAuthHandler: true,
      });
    } finally {
      await tokenStorage.clearToken();
    }
  },

  async getCurrentAdmin(): Promise<AdminUser> {
    const response = await apiRequest<{ admin: AdminUser }>('/api/v1/auth/me', {
      method: 'GET',
      skipAuthHandler: true,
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
      skipAuthHandler: true,
      skipAuthHeader: true,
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
      skipAuthHandler: true,
      skipAuthHeader: true,
    });
    return response.message || 'Password reset successful.';
  },
};
