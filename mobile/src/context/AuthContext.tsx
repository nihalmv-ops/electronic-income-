import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { registerUnauthorizedListener } from '../services/apiClient';
import { authService } from '../services/authService';
import { tokenStorage } from '../services/tokenStorage';
import type { AdminUser, LoginRequest, SignupRequest } from '../types/auth.types';

interface AuthContextValue {
  admin: AdminUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  adminExists: boolean;
  apiBaseUrl: string;
  login: (credentials: LoginRequest) => Promise<void>;
  signup: (payload: SignupRequest) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  updateApiBaseUrl: (url: string) => Promise<string>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [adminExists, setAdminExists] = useState(true);
  const [apiBaseUrl, setApiBaseUrl] = useState('');

  const refreshSession = useCallback(async () => {
    setIsLoading(true);
    try {
      const currentUrl = await tokenStorage.getApiBaseUrl();
      setApiBaseUrl(currentUrl);

      try {
        const status = await authService.getSignupStatus();
        setAdminExists(status.adminExists);
      } catch {
        // Keep current assumption if server unreachable
      }

      const token = await tokenStorage.getToken();
      if (!token) {
        setAdmin(null);
        return;
      }

      const currentAdmin = await authService.getCurrentAdmin();
      setAdmin(currentAdmin);
    } catch {
      await tokenStorage.clearToken();
      setAdmin(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    registerUnauthorizedListener(() => {
      setAdmin(null);
    });
    return () => {
      registerUnauthorizedListener(null);
    };
  }, []);

  const login = useCallback(async (credentials: LoginRequest) => {
    const loggedIn = await authService.login(credentials);
    setAdmin(loggedIn);
    setAdminExists(true);
  }, []);

  const signup = useCallback(async (payload: SignupRequest) => {
    const created = await authService.signup(payload);
    setAdmin(created);
    setAdminExists(true);
  }, []);

  const logout = useCallback(async () => {
    await authService.logout();
    setAdmin(null);
  }, []);

  const updateApiBaseUrl = useCallback(
    async (url: string) => {
      const saved = await tokenStorage.setApiBaseUrl(url);
      setApiBaseUrl(saved);
      try {
        const status = await authService.getSignupStatus();
        setAdminExists(status.adminExists);
      } catch {
        // ignore if server offline
      }
      return saved;
    },
    []
  );

  return (
    <AuthContext.Provider
      value={{
        admin,
        isLoading,
        isAuthenticated: Boolean(admin),
        adminExists,
        apiBaseUrl,
        login,
        signup,
        logout,
        refreshSession,
        updateApiBaseUrl,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
