import type { UserProfile } from '../types/ucms';
import { apiUrl } from './apiBase';

export class ApiRequestError extends Error {
  status: number;
  code?: string;
  email?: string;
  attemptsRemaining?: number;
  retryAfterSeconds?: number;

  constructor(
    message: string,
    status: number,
    extra?: {
      code?: string;
      email?: string;
      attemptsRemaining?: number;
      retryAfterSeconds?: number;
    },
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = extra?.code;
    this.email = extra?.email;
    this.attemptsRemaining = extra?.attemptsRemaining;
    this.retryAfterSeconds = extra?.retryAfterSeconds;
  }
}

interface AuthErrorPayload {
  detail?: string;
  message?: string;
  error?: string;
  code?: string;
  email?: string;
  attemptsRemaining?: number;
  retryAfterSeconds?: number;
  resendCooldownSeconds?: number;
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
        : `Authentication service returned HTTP ${response.status}${response.statusText ? ` (${response.statusText})` : ''}. Check that the backend API is running and email environment variables are configured.`;

    const serverMessage =
      (typeof data.detail === 'string' && data.detail.trim()) ||
      (typeof data.message === 'string' && data.message.trim()) ||
      (typeof data.error === 'string' && data.error.trim()) ||
      fallbackMessage;

    throw new ApiRequestError(serverMessage, response.status, {
      code: data.code,
      email: data.email,
      attemptsRemaining: data.attemptsRemaining,
      retryAfterSeconds: data.retryAfterSeconds ?? data.resendCooldownSeconds,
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

export async function signupWithEmailOtp(input: {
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
  email: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
}> {
  return postJson('/api/auth/signup', input);
}

export async function verifyEmailOtp(input: {
  email: string;
  otp: string;
}): Promise<{
  message: string;
  verified: boolean;
  alreadyVerified?: boolean;
}> {
  return postJson('/api/auth/verify-otp', input);
}

export async function resendEmailOtp(email: string): Promise<{
  message: string;
  email: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
}> {
  return postJson('/api/auth/resend-otp', { email });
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
