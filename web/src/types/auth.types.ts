export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: 'admin';
  lastLoginAt?: string;
  createdAt: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponseData {
  admin: AdminUser;
  token: string;
}

export interface ForgotPasswordResponseData {
  expiresInMinutes: number;
  devResetToken?: string;
}

export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
}
