import { joinApiUrl, tokenStorage } from './tokenStorage';

export interface ApiSuccessResponse<T> {
  success: true;
  message?: string;
  data: T;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  details?: Array<{ field?: string; message: string }>;
}

export class ApiClientError extends Error {
  statusCode: number;
  details?: Array<{ field?: string; message: string }>;

  constructor(
    message: string,
    statusCode: number,
    details?: Array<{ field?: string; message: string }>
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

type UnauthorizedListener = () => void;
let unauthorizedListener: UnauthorizedListener | null = null;

export function registerUnauthorizedListener(listener: UnauthorizedListener | null): void {
  unauthorizedListener = listener;
}

interface RequestOptions extends RequestInit {
  skipAuthHandler?: boolean;
  skipAuthHeader?: boolean;
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<ApiSuccessResponse<T>> {
  const { skipAuthHandler = false, skipAuthHeader = false, headers: customHeaders, ...fetchOptions } =
    options;

  const baseUrl = await tokenStorage.getApiBaseUrl();
  if (!baseUrl) {
    throw new ApiClientError(
      'Backend API URL is not configured. Set EXPO_PUBLIC_API_URL or configure the Server URL on the Login screen.',
      0
    );
  }
  const requestUrl = joinApiUrl(baseUrl, endpoint);
  const token = skipAuthHeader ? null : await tokenStorage.getToken();

  const headers = new Headers(customHeaders);
  const isFormDataBody =
    typeof FormData !== 'undefined' && fetchOptions.body instanceof FormData;

  if (!isFormDataBody && !headers.has('Content-Type') && fetchOptions.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('Accept', 'application/json');

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(requestUrl, {
      ...fetchOptions,
      headers,
    });
  } catch (error) {
    const message =
      error instanceof Error && error.message
        ? `Network error (${requestUrl}): ${error.message}`
        : `Unable to reach server at ${requestUrl}`;
    throw new ApiClientError(message, 0);
  }

  let payload: ApiSuccessResponse<T> | ApiErrorResponse | null = null;
  try {
    payload = (await response.json()) as ApiSuccessResponse<T> | ApiErrorResponse;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    if (response.status === 401 && !skipAuthHandler) {
      await tokenStorage.clearToken();
      unauthorizedListener?.();
    }

    const message =
      (payload && 'message' in payload && payload.message) ||
      `Request failed with status ${response.status}`;
    const details = payload && 'details' in payload ? payload.details : undefined;
    throw new ApiClientError(message, response.status, details);
  }

  if (!payload || !payload.success) {
    throw new ApiClientError(
      (payload && 'message' in payload && payload.message) || 'Invalid server response',
      response.status
    );
  }

  return payload;
}

export async function getAuthenticatedRequestConfig(endpoint: string): Promise<{
  url: string;
  headers: Record<string, string>;
}> {
  const baseUrl = await tokenStorage.getApiBaseUrl();
  const token = await tokenStorage.getToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return {
    url: joinApiUrl(baseUrl, endpoint),
    headers,
  };
}
