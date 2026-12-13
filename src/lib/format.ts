import type { TimestampValue } from '../types/ucms';

function parseDate(ts?: TimestampValue): Date | null {
  if (!ts) return null;
  if (ts instanceof Date) return Number.isNaN(ts.getTime()) ? null : ts;
  if (typeof ts === 'string') {
    const parsed = new Date(ts);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (typeof ts === 'object' && typeof ts.toDate === 'function') {
    return ts.toDate();
  }
  return null;
}

export function formatDateTime(ts?: TimestampValue): string {
  const date = parseDate(ts);
  if (!date) return 'Just now';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatShortDate(ts?: TimestampValue): string {
  const date = parseDate(ts);
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function toMillis(ts?: TimestampValue): number {
  const date = parseDate(ts);
  return date ? date.getTime() : Date.now();
}

export function generateTrackingId(): string {
  const year = new Date().getFullYear();
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const randomBytes = new Uint8Array(6);
  crypto.getRandomValues(randomBytes);
  for (let i = 0; i < 6; i++) {
    suffix += chars[randomBytes[i] % chars.length];
  }
  return `UCMS-${year}-${suffix}`;
}

export function formatErrorMessage(
  err: unknown,
  fallback = 'Something went wrong. Please try again.',
): string {
  if (!(err instanceof Error)) return fallback;
  const raw = err.message || fallback;
  try {
    const parsed = JSON.parse(raw) as { error?: string; operationType?: string; path?: string };
    if (parsed && parsed.error) {
      return parsed.path
        ? `${parsed.error} (${parsed.operationType || 'operation'} on ${parsed.path})`
        : parsed.error;
    }
  } catch {
    // Plain error string
  }
  return raw;
}
