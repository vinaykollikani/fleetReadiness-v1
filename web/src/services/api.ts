import { useAuthStore } from '@/store/authStore';
import type { AuthTokens, LoginCredentials, LoginResponse, SignupPayload, SignupResponse } from '@/types/auth';

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  /** Overrides the token from the store. Rarely needed — the store is the default source. */
  accessToken?: string;
  /** Skip the `{ data }` envelope unwrap — for endpoints like list views whose
   * top-level shape (`{ data, pagination }`) IS the payload, not a wrapped resource. */
  raw?: boolean;
  /** Opts an endpoint out of the 401 refresh-and-retry (the auth endpoints themselves). */
  skipAuthRefresh?: boolean;
}

/**
 * Shared across concurrent 401s. Without this, a page that fires six queries at once
 * would attempt six refreshes; the first rotates the token and the other five present
 * an already-consumed one (refresh tokens are single-use server-side) and fail,
 * logging the user out despite a successful refresh.
 */
let refreshPromise: Promise<string | null> | null = null;

function redirectToLogin(): void {
  useAuthStore.getState().clearSession();
  if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
    window.location.href = '/login';
  }
}

async function performRefresh(): Promise<string | null> {
  const { refreshToken, user } = useAuthStore.getState();
  if (!refreshToken) {
    return null;
  }

  try {
    const res = await fetch(`${API_BASE_URL}/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });

    if (!res.ok) {
      return null;
    }

    const payload = (await res.json()) as { data: AuthTokens };
    const tokens = payload.data;
    if (!tokens?.accessToken) {
      return null;
    }

    // The refresh response carries tokens but not the user, so keep the existing one.
    const currentUser = user ?? useAuthStore.getState().user;
    if (currentUser) {
      useAuthStore.getState().setSession(currentUser, tokens.accessToken, tokens.refreshToken);
    }

    return tokens.accessToken;
  } catch {
    return null;
  }
}

/** Refreshes the access token, collapsing concurrent callers onto one in-flight request. */
async function refreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = performRefresh().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

async function executeRequest<T>(path: string, options: RequestOptions, token: string | undefined): Promise<Response> {
  const { body, headers, ...rest } = options;
  delete (rest as RequestOptions).accessToken;
  delete (rest as RequestOptions).raw;
  delete (rest as RequestOptions).skipAuthRefresh;

  // FormData (photo uploads) must keep the browser-generated multipart boundary;
  // setting Content-Type ourselves would strip it and break the upload.
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  return fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: isFormData ? (body as FormData) : body !== undefined ? JSON.stringify(body) : undefined,
  });
}

export async function request<T>(path: string, options: RequestOptions = {}, isRetry = false): Promise<T> {
  // Read the token at call time rather than at module load, so a request issued after
  // a refresh picks up the new one.
  const token = options.accessToken ?? useAuthStore.getState().accessToken ?? undefined;

  const res = await executeRequest<T>(path, options, token);

  // Access tokens last 15 minutes. On expiry, refresh once and replay the request;
  // only give up (and bounce to login) if the refresh itself fails.
  if (res.status === 401 && !isRetry && !options.skipAuthRefresh) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      return request<T>(path, { ...options, accessToken: newToken }, true);
    }
    redirectToLogin();
    throw new ApiError('Your session has expired. Please sign in again.', 401);
  }

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const payload = isJson ? await res.json().catch(() => undefined) : undefined;

  if (!res.ok) {
    const message = (payload as { error?: string } | undefined)?.error || `Request failed with status ${res.status}`;
    throw new ApiError(message, res.status);
  }

  if (options.raw) {
    return payload as T;
  }
  return (payload as { data: T } | undefined)?.data as T;
}

export const authApi = {
  login: (credentials: LoginCredentials): Promise<LoginResponse> =>
    request<LoginResponse>('/v1/auth/login', {
      method: 'POST',
      body: credentials,
      skipAuthRefresh: true,
    }),

  signup: (payload: SignupPayload): Promise<SignupResponse> =>
    request<SignupResponse>('/v1/auth/signup', {
      method: 'POST',
      body: payload,
      skipAuthRefresh: true,
    }),

  checkSlug: (slug: string): Promise<{ slug: string; available: boolean }> =>
    request<{ slug: string; available: boolean }>(`/v1/auth/slug-available?slug=${encodeURIComponent(slug)}`, {
      skipAuthRefresh: true,
    }),

  refresh: (refreshToken: string): Promise<AuthTokens> =>
    request<AuthTokens>('/v1/auth/refresh', {
      method: 'POST',
      body: { refreshToken },
      skipAuthRefresh: true,
    }),

  logout: (accessToken: string, refreshToken?: string): Promise<void> =>
    request<void>('/v1/auth/logout', {
      method: 'POST',
      accessToken,
      body: { refreshToken },
      skipAuthRefresh: true,
    }),

  forgotPassword: (email: string, organizationSlug: string): Promise<{ message: string }> =>
    request<{ message: string }>('/v1/auth/forgot-password', {
      method: 'POST',
      body: { email, organizationSlug },
      skipAuthRefresh: true,
    }),

  resetPassword: (token: string, newPassword: string): Promise<{ message: string }> =>
    request<{ message: string }>('/v1/auth/reset-password', {
      method: 'POST',
      body: { token, newPassword },
      skipAuthRefresh: true,
    }),
};
