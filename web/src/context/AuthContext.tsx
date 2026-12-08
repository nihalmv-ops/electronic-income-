import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { registerUnauthorizedHandler } from '../services/apiClient';
import { authService } from '../services/authService';
import type { AdminUser, LoginRequest, SignupRequest } from '../types/auth.types';

interface AuthContextValue {
  admin: AdminUser | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  signup: (payload: SignupRequest) => Promise<AdminUser>;
  login: (credentials: LoginRequest) => Promise<AdminUser>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const currentAdmin = await authService.getCurrentAdmin();
      setAdmin(currentAdmin);
    } catch {
      setAdmin(null);
    } finally {
      setIsInitializing(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    return registerUnauthorizedHandler(() => {
      setAdmin(null);
    });
  }, []);

  const signup = useCallback(async (payload: SignupRequest) => {
    const createdAdmin = await authService.signup(payload);
    setAdmin(createdAdmin);
    return createdAdmin;
  }, []);

  const login = useCallback(async (credentials: LoginRequest) => {
    const loggedInAdmin = await authService.login(credentials);
    setAdmin(loggedInAdmin);
    return loggedInAdmin;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      setAdmin(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      admin,
      isAuthenticated: Boolean(admin),
      isInitializing,
      signup,
      login,
      logout,
      refreshSession,
    }),
    [admin, isInitializing, signup, login, logout, refreshSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
