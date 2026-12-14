import type { PortalConfigRecord, UserProfile } from '../types/ucms';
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

async function requestAuthJson<T>(
  url: string,
  method: 'POST' | 'PATCH' | 'GET',
  body?: unknown,
): Promise<T> {
  const targetUrl = apiUrl(url);
  let response: Response;
  try {
    response = await fetch(targetUrl, {
      method,
      credentials: 'include',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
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
      // Non-JSON response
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

export async function fetchPortalConfig(): Promise<PortalConfigRecord | null> {
  try {
    return await requestAuthJson<PortalConfigRecord>('/api/auth/portal-config', 'GET');
  } catch {
    return null;
  }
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
  semester?: string;
  phone?: string;
  password: string;
  confirmPassword: string;
}): Promise<{
  message: string;
  user?: UserProfile;
}> {
  return requestAuthJson('/api/auth/signup', 'POST', input);
}

export async function loginWithEmailPassword(input: {
  email: string;
  password: string;
}): Promise<{
  message: string;
  user: UserProfile;
}> {
  return requestAuthJson('/api/auth/login', 'POST', input);
}

export async function logoutSession(): Promise<void> {
  await fetch(apiUrl('/api/auth/logout'), {
    method: 'POST',
    credentials: 'include',
  }).catch(() => undefined);
}

export async function updateMyProfile(input: {
  fullName: string;
  phone: string;
  semester?: string;
  avatarUrl?: string;
  department?: string;
  program?: string;
}): Promise<{ message: string; user: UserProfile }> {
  return requestAuthJson('/api/auth/profile', 'PATCH', input);
}

export async function changeMyPassword(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<{ message: string }> {
  return requestAuthJson('/api/auth/password', 'PATCH', input);
}

export async function uploadAvatarImage(file: File): Promise<string> {
  const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);
  if (!allowedTypes.has(file.type)) {
    throw new Error('Profile picture must be a PNG, JPG, or WEBP image.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Profile picture must be 5 MB or smaller.');
  }

  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(apiUrl('/api/uploads'), {
    method: 'POST',
    credentials: 'include',
    body: formData,
  });

  const payload = (await response.json().catch(() => ({}))) as {
    url?: string;
    detail?: string;
  };
  if (!response.ok || !payload.url) {
    throw new Error(payload.detail || 'Profile picture upload failed.');
  }
  return payload.url.startsWith('/') ? apiUrl(payload.url) : payload.url;
}
