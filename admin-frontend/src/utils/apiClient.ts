const TOKEN_KEY = 'gcs_api_token_v1';

export function getApiBase(): string {
  const base = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';
  return base.replace(/\/+$/, '');
}

export function getApiToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setApiToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    /* ignore */
  }
}

export class ApiHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function apiResponse(path: string, init: RequestInit): Promise<Response> {
  const token = getApiToken();
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (init.body && !headers.has('Content-Type') && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${getApiBase()}${path}`, { ...init, headers });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const err = (await res.json()) as { message?: string };
      if (err?.message) msg = err.message;
    } catch {
      /* ignore */
    }
    throw new ApiHttpError(res.status, msg);
  }
  return res;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  return (await apiResponse(path, init)).json();
}

export async function fetchPaymentProof(path: string, signal?: AbortSignal): Promise<Blob> {
  if (!/^\/api\/admin\/payments\/\d+\/proof(?:\/\d+)?$/.test(path)) {
    throw new Error('Alamat bukti tidak tersedia. Muat ulang data pembayaran.');
  }
  const token = getApiToken();
  if (!token) throw new ApiHttpError(401, 'Silakan masuk untuk membuka bukti.');
  const response = await apiResponse(path, { signal, cache: 'no-store', redirect: 'error' });
  const file = await response.blob();
  if (token !== getApiToken()) throw new ApiHttpError(401, 'Sesi admin sudah berubah.');
  if (!['image/jpeg', 'image/png', 'application/pdf'].includes(file.type) || !file.size) {
    throw new Error('Format bukti tidak didukung.');
  }
  return file;
}
