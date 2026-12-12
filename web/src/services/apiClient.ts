export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
  errors?: Record<string, string[] | string>;
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly errors?: Record<string, string[] | string>;

  constructor(
    message: string,
    status: number,
    errors?: Record<string, string[] | string>
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.errors = errors;
  }
}

const RAW_API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, '') || '';

const API_ROOT_URL = RAW_API_BASE_URL.replace(/\/api$/i, '');

export function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_ROOT_URL}${normalizedPath}`;
}

const WEB_TOKEN_STORAGE_KEY = 'esm_web_session_token';
let inMemoryToken: string | null = null;

export function setWebAuthToken(token: string | null): void {
  inMemoryToken = token ? token.trim() : null;
  if (typeof window !== 'undefined' && window.sessionStorage) {
    if (inMemoryToken) {
      window.sessionStorage.setItem(WEB_TOKEN_STORAGE_KEY, inMemoryToken);
    } else {
      window.sessionStorage.removeItem(WEB_TOKEN_STORAGE_KEY);
    }
  }
}

export function getWebAuthToken(): string | null {
  if (inMemoryToken) return inMemoryToken;
  if (typeof window !== 'undefined' && window.sessionStorage) {
    inMemoryToken = window.sessionStorage.getItem(WEB_TOKEN_STORAGE_KEY);
  }
  return inMemoryToken;
}

export function getAuthHeaders(extraHeaders?: HeadersInit): Headers {
  const headers = new Headers(extraHeaders);
  const token = getWebAuthToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return headers;
}

let unauthorizedHandler: (() => void) | null = null;

export function registerUnauthorizedHandler(handler: () => void): () => void {
  unauthorizedHandler = handler;
  return () => {
    if (unauthorizedHandler === handler) {
      unauthorizedHandler = null;
    }
  };
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { skipAuthRedirect?: boolean } = {}
): Promise<ApiResponse<T>> {
  const { skipAuthRedirect, headers: customHeaders, ...restOptions } = options;
  const url = buildApiUrl(path);

  const isFormData = typeof FormData !== 'undefined' && restOptions.body instanceof FormData;
  const headers = getAuthHeaders(customHeaders);
  if (!isFormData && !headers.has('Content-Type') && restOptions.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    credentials: 'include',
    headers,
    ...restOptions,
  });

  let payload: ApiResponse<T> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<T>;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    if (response.status === 401 && !skipAuthRedirect) {
      setWebAuthToken(null);
      unauthorizedHandler?.();
    }
    throw new ApiClientError(
      payload?.message || `Request failed with status ${response.status}`,
      response.status,
      payload?.errors
    );
  }

  if (!payload) {
    throw new ApiClientError('Empty response from server', response.status);
  }

  return payload;
}
