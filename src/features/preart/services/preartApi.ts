export function getPreartApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const override = localStorage.getItem('preart_api_url');
    if (override && override.trim()) {
      return override.trim().replace(/\/+$/, '');
    }
  }
  const envUrl = import.meta.env.VITE_PREART_API_URL;
  return (
    envUrl && envUrl.trim() !== ''
      ? envUrl
      : 'https://alien-relying-sbjct-selections.trycloudflare.com'
  ).replace(/\/+$/, '');
}

let onUnauthorizedHandler: (() => void) | null = null;

export function setPreartUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorizedHandler = handler;
}

export function clearPreartAuthStorage() {
  localStorage.removeItem('preart_token');
  localStorage.removeItem('preart_user');
}

export interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined | null>;
}

export async function preartRequest<T = any>(path: string, options: RequestOptions = {}): Promise<T> {
  const baseUrl = getPreartApiBaseUrl();
  const { params, headers, ...rest } = options;

  let url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
  if (params) {
    const search = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') {
        search.append(k, String(v));
      }
    }
    const qs = search.toString();
    if (qs) url += (url.includes('?') ? '&' : '?') + qs;
  }

  const token = typeof window !== 'undefined' ? localStorage.getItem('preart_token') : null;
  const mergedHeaders: Record<string, string> = {
    ...(rest.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(headers as Record<string, string>),
  };
  if (token) {
    mergedHeaders.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    ...rest,
    headers: mergedHeaders,
  });

  if (res.status === 401 || res.status === 403) {
    clearPreartAuthStorage();
    onUnauthorizedHandler?.();
    throw new Error('Session expired. Please sign in again.');
  }

  if (!res.ok) {
    let errMsg = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      errMsg = data?.message || data?.error || errMsg;
    } catch {
      // ignore parse error
    }
    throw new Error(errMsg);
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return res.json() as Promise<T>;
  }
  return res.text() as unknown as Promise<T>;
}

export const preartApi = {
  get: <T = any>(path: string, params?: RequestOptions['params']) =>
    preartRequest<T>(path, { method: 'GET', params }),
  post: <T = any>(path: string, body?: unknown, params?: RequestOptions['params']) =>
    preartRequest<T>(path, {
      method: 'POST',
      body: body instanceof FormData ? body : JSON.stringify(body ?? {}),
      params,
    }),
  put: <T = any>(path: string, body?: unknown, params?: RequestOptions['params']) =>
    preartRequest<T>(path, {
      method: 'PUT',
      body: body instanceof FormData ? body : JSON.stringify(body ?? {}),
      params,
    }),
  patch: <T = any>(path: string, body?: unknown, params?: RequestOptions['params']) =>
    preartRequest<T>(path, {
      method: 'PATCH',
      body: body instanceof FormData ? body : JSON.stringify(body ?? {}),
      params,
    }),
  delete: <T = any>(path: string, params?: RequestOptions['params']) =>
    preartRequest<T>(path, { method: 'DELETE', params }),
};
