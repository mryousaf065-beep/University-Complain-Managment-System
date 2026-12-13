function resolveApiBaseUrl(rawValue: string | undefined): string {
  const trimmed = (rawValue || '').trim().replace(/\/+$/, '');
  if (!trimmed || trimmed.startsWith('MY_')) {
    return '';
  }

  // Reject non-URL prefixes (e.g. "yousaf") so browser requests never become relative "yousaf/api/..."
  if (!/^https?:\/\//i.test(trimmed)) {
    return '';
  }

  try {
    const parsed = new URL(trimmed);
    const isLocalTarget =
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '0.0.0.0';

    if (typeof window !== 'undefined') {
      const currentHost = window.location.hostname;
      const isCurrentLocal = currentHost === 'localhost' || currentHost === '127.0.0.1';
      if (isLocalTarget && !isCurrentLocal) {
        return '';
      }
    }

    const cleanPath = parsed.pathname.replace(/\/+$/, '').replace(/\/api$/i, '');
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return '';
  }
}

export const API_BASE_URL = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL);

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (!API_BASE_URL) return normalizedPath;
  return `${API_BASE_URL}${normalizedPath}`;
}
