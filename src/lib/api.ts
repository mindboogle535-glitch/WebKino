export const API_BASE_URL = ((import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL || '')
  .trim()
  .replace(/\/+$/, '')
  .replace(/\/api$/i, '');

export function resolveApiUrl(url: string): string {
  if (!API_BASE_URL || !url.startsWith('/')) {
    return url;
  }
  return `${API_BASE_URL}${url}`;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const RETRYABLE_STATUSES = new Set([502, 503, 504]);
const RETRY_DELAYS_MS = [1000, 2000, 4000, 6000];

function sleepWithSignal(ms: number, signal?: AbortSignal | null): Promise<void> {
  if (!signal) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
  if (signal.aborted) {
    return Promise.reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export async function apiRequest<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'XMLHttpRequest');

  const method = (options.method || 'GET').toUpperCase();
  const canRetry = method === 'GET' || method === 'HEAD';
  const maxRetries = canRetry ? RETRY_DELAYS_MS.length : 0;
  const targetUrl = resolveApiUrl(url);

  let response: Response | null = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      response = await fetch(targetUrl, {
        ...options,
        headers,
        credentials: 'include',
        cache: options.cache ?? 'no-store',
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      if (err instanceof TypeError && attempt < maxRetries) {
        await sleepWithSignal(RETRY_DELAYS_MS[attempt], options.signal);
        continue;
      }
      if (err instanceof TypeError) {
        throw new ApiError(
          'Unable to reach the server right now. It may be waking up—please try again.',
          0
        );
      }
      throw err;
    }

    if (RETRYABLE_STATUSES.has(response.status) && attempt < maxRetries) {
      await sleepWithSignal(RETRY_DELAYS_MS[attempt], options.signal);
      continue;
    }
    break;
  }

  if (!response) {
    throw new ApiError(
      'Unable to reach the server right now. It may be waking up—please try again.',
      0
    );
  }

  if (!response.ok) {
    let errorMessage = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      if (typeof data?.error === 'string') {
        errorMessage = data.error;
      }
    } catch {
      // ignore json parse error
    }
    throw new ApiError(errorMessage, response.status);
  }

  return response.json() as Promise<T>;
}

export function getDashboardPath(role?: 'customer' | 'admin' | 'sub_admin' | null): string {
  if (role === 'admin') return '/admin';
  if (role === 'sub_admin') return '/sub-admin';
  return '/dashboard';
}

export function formatBDT(amount: number, lang: 'en' | 'bn'): string {
  const formatted = new Intl.NumberFormat(lang === 'bn' ? 'bn-BD' : 'en-US').format(amount);
  return `৳${formatted}`;
}

export function getSafeHttpUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? trimmed : null;
  } catch {
    return null;
  }
}

export function getSafeDestinationUrl(
  raw?: string | null
): { url: string; external: boolean } | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.includes('\\')) return null;
    return { url: trimmed, external: false };
  }
  const safeHttp = getSafeHttpUrl(trimmed);
  if (safeHttp) return { url: safeHttp, external: true };
  return null;
}

export const MAX_TEMPLATE_IMAGES = 5;

export function getSafeImageUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  if (
    !trimmed.includes('..') &&
    (trimmed.startsWith('/assets/') ||
      trimmed.startsWith('/src/assets/') ||
      trimmed.startsWith('/api/uploads/'))
  ) {
    return trimmed.startsWith('/api/uploads/') ? resolveApiUrl(trimmed) : trimmed;
  }
  return getSafeHttpUrl(trimmed);
}

export function getTemplateImages(
  template?: { image_url?: string | null; image_urls?: string[] | null } | null
): string[] {
  if (!template) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (raw?: string | null) => {
    const safe = getSafeImageUrl(raw);
    if (!safe || seen.has(safe) || out.length >= MAX_TEMPLATE_IMAGES) return;
    seen.add(safe);
    out.push(safe);
  };
  push(template.image_url);
  if (Array.isArray(template.image_urls)) {
    for (const u of template.image_urls) push(u);
  }
  return out;
}
