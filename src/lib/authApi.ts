import type { UserProfile } from '../types/ucms';
import { apiUrl } from './apiBase';

export class ApiRequestError extends Error {
  status: number;
  code?: string;
  email?: string;
  retryAfterSeconds?: number;

  constructor(
    message: string,
    status: number,
    extra?: {
      code?: string;
      email?: string;
      retryAfterSeconds?: number;
    },
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = extra?.code;
    this.email = extra?.email;
    this.retryAfterSeconds = extra?.retryAfterSeconds;
  }
}

interface AuthErrorPayload {
  detail?: string;
  message?: string;
  error?: string;
  code?: string;
  email?: string;
  retryAfterSeconds?: number;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const targetUrl = apiUrl(url);
  let response: Response;
  try {
    response = await fetch(targetUrl, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiRequestError(
      'Unable to reach the authentication server. Please verify your internet connection or backend API configuration.',
      0,
      { code: 'NETWORK_ERROR' },
    );
  }

  const rawText = await response.text().catch(() => '');
  let data = {} as T & AuthErrorPayload;
  if (rawText) {
    try {
      data = JSON.parse(rawText) as T & AuthErrorPayload;
    } catch {
      // Non-JSON response (e.g., proxy HTML 404/502/500 page)
    }
  }

  if (!response.ok) {
    const fallbackMessage =
      response.status === 404
        ? `Authentication endpoint not found (HTTP 404 at ${targetUrl}). Deploy the backend /api serverless functions or configure VITE_API_BASE_URL to your running backend server.`
        : `Authentication service returned HTTP ${response.status}${response.statusText ? ` (${response.statusText})` : ''}. Check that the backend API server is running.`;

    const serverMessage =
      (typeof data.detail === 'string' && data.detail.trim()) ||
      (typeof data.message === 'string' && data.message.trim()) ||
      (typeof data.error === 'string' && data.error.trim()) ||
      fallbackMessage;

    throw new ApiRequestError(serverMessage, response.status, {
      code: data.code,
      email: data.email,
      retryAfterSeconds: data.retryAfterSeconds,
    });
  }
  return data;
}

export async function fetchSessionMe(): Promise<{
  authenticated: boolean;
  user: UserProfile | null;
}> {
  const response = await fetch(apiUrl('/api/auth/me'), {
    method: 'GET',
    credentials: 'include',
  });
  if (!response.ok) {
    return { authenticated: false, user: null };
  }
  return (await response.json()) as { authenticated: boolean; user: UserProfile | null };
}

export async function signupAccount(input: {
  fullName: string;
  email: string;
  studentId: string;
  department: string;
  program?: string;
  phone?: string;
  password: string;
  confirmPassword: string;
}): Promise<{
  message: string;
  user?: UserProfile;
}> {
  return postJson('/api/auth/signup', input);
}

export async function loginWithEmailPassword(input: {
  email: string;
  password: string;
}): Promise<{
  message: string;
  user: UserProfile;
}> {
  return postJson('/api/auth/login', input);
}

export async function logoutSession(): Promise<void> {
  await fetch(apiUrl('/api/auth/logout'), {
    method: 'POST',
    credentials: 'include',
  }).catch(() => undefined);
}
