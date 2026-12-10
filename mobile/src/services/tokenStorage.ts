import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const AUTH_TOKEN_KEY = 'esm_admin_jwt_token';
const API_URL_KEY = 'esm_backend_base_url';

function extractDevHostIp(): string | null {
  const rawHost =
    Constants.expoConfig?.hostUri ||
    Constants.expoGoConfig?.debuggerHost ||
    '';
  if (!rawHost) return null;
  const host = rawHost.split(':')[0]?.trim();
  if (!host || host === 'localhost' || host === '127.0.0.1' || host.endsWith('.exp.direct')) {
    return null;
  }
  return host;
}

export function getDefaultApiBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (envUrl) {
    return envUrl.replace(/\/+$/, '');
  }
  if (Platform.OS !== 'web') {
    const lanHost = extractDevHostIp();
    if (lanHost) {
      return `http://${lanHost}:5000`;
    }
  }
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:5000';
  }
  return 'http://localhost:5000';
}

let inMemoryToken: string | null = null;
let inMemoryBaseUrl: string | null = null;

async function safeGetItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage.getItem(key);
  }
  return SecureStore.getItemAsync(key);
}

async function safeSetItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function safeDeleteItem(key: string): Promise<void> {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export const tokenStorage = {
  async getToken(): Promise<string | null> {
    if (inMemoryToken) return inMemoryToken;
    const stored = await safeGetItem(AUTH_TOKEN_KEY);
    inMemoryToken = stored || null;
    return inMemoryToken;
  },

  async setToken(token: string): Promise<void> {
    const clean = token.trim();
    inMemoryToken = clean || null;
    if (clean) {
      await safeSetItem(AUTH_TOKEN_KEY, clean);
    } else {
      await safeDeleteItem(AUTH_TOKEN_KEY);
    }
  },

  async clearToken(): Promise<void> {
    inMemoryToken = null;
    await safeDeleteItem(AUTH_TOKEN_KEY);
  },

  async getApiBaseUrl(): Promise<string> {
    if (inMemoryBaseUrl) return inMemoryBaseUrl;
    const stored = await safeGetItem(API_URL_KEY);
    inMemoryBaseUrl = (stored?.trim() || getDefaultApiBaseUrl()).replace(/\/+$/, '');
    return inMemoryBaseUrl;
  },

  async setApiBaseUrl(url: string): Promise<string> {
    const normalized = url.trim().replace(/\/+$/, '');
    if (!normalized) {
      inMemoryBaseUrl = getDefaultApiBaseUrl();
      await safeDeleteItem(API_URL_KEY);
      return inMemoryBaseUrl;
    }
    inMemoryBaseUrl = normalized;
    await safeSetItem(API_URL_KEY, normalized);
    return normalized;
  },

  async resetApiBaseUrl(): Promise<string> {
    inMemoryBaseUrl = getDefaultApiBaseUrl();
    await safeDeleteItem(API_URL_KEY);
    return inMemoryBaseUrl;
  },
};
