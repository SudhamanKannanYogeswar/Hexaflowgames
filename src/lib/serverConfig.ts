/**
 * Resolves REST API and WebSocket URLs for both web deployments (same-origin)
 * and native Capacitor Android/iOS store builds (via VITE_API_BASE_URL).
 */

function readConfiguredBaseUrl(): string {
  const raw = import.meta.env.VITE_API_BASE_URL;
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return '';
  }
}

const API_BASE_URL = readConfiguredBaseUrl();

export function resolveApiUrl(path: string): string {
  const safePath = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${safePath}` : safePath;
}

export function resolveWebSocketUrl(path: string): string {
  const safePath = path.startsWith('/') ? path : `/${path}`;
  if (API_BASE_URL) {
    const parsed = new URL(API_BASE_URL);
    const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProto}//${parsed.host}${safePath}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${safePath}`;
}

export function isNativeCapacitorApp(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
  };
  return typeof win.Capacitor?.isNativePlatform === 'function'
    ? win.Capacitor.isNativePlatform()
    : false;
}

export function buildPublicShareBaseUrl(): string {
  if (isNativeCapacitorApp() && API_BASE_URL) {
    return API_BASE_URL;
  }
  try {
    const url = new URL(window.location.href);
    url.search = '';
    return url.toString();
  } catch {
    return API_BASE_URL || window.location.origin;
  }
}
