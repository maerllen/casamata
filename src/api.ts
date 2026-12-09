// Centralized API client holding Bearer token in memory only (never in localStorage/sessionStorage)
import {
  activateStaticFallback,
  clearStaticSession,
  handleStaticFallbackRequest,
  isStaticFallbackActive,
} from './localFallback';

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
  if (!token) {
    clearStaticSession();
  }
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export async function apiRequest<T>(
  url: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
  } = {}
): Promise<T> {
  if (isStaticFallbackActive()) {
    return handleStaticFallbackRequest<T>(url, options);
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (inMemoryToken) {
    headers['Authorization'] = `Bearer ${inMemoryToken}`;
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    // Backend server unavailable (e.g. static deployment on Hostinger)
    activateStaticFallback();
    return handleStaticFallbackRequest<T>(url, options);
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    // Static host returned HTML (e.g. SPA fallback index.html or 404 HTML page) for /api/*
    activateStaticFallback();
    return handleStaticFallbackRequest<T>(url, options);
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    activateStaticFallback();
    return handleStaticFallbackRequest<T>(url, options);
  }

  if (!res.ok) {
    // If bootstrap route itself is missing on a static proxy, fall back cleanly
    if (url === '/api/public/bootstrap' && (res.status === 404 || res.status === 405 || res.status >= 502)) {
      activateStaticFallback();
      return handleStaticFallbackRequest<T>(url, options);
    }
    const errMsg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Erro HTTP ${res.status}`;
    throw new Error(errMsg);
  }

  return data as T;
}

export function formatCurrency(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function formatDateBR(isoOrDate: string): string {
  if (!isoOrDate) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) {
    const [y, m, d] = isoOrDate.split('-');
    return `${d}/${m}/${y}`;
  }
  const dt = new Date(isoOrDate);
  if (Number.isNaN(dt.getTime())) return isoOrDate;
  return dt.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
