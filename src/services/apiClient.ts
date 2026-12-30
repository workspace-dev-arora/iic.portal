// Typed browser client for /api/v1.
// Holds session Bearer tokens ONLY in JavaScript memory (never localStorage/sessionStorage).

let inMemoryToken: string | null = null;

export function setApiSessionToken(token: string | null): void {
  inMemoryToken = token;
}

export function getApiSessionToken(): string | null {
  return inMemoryToken;
}

function makeIdempotencyKey(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${rand}`;
}

export interface ApiErrorShape {
  code: string;
  message: string;
  details?: unknown;
  requestId?: string;
}

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly payload: ApiErrorShape
  ) {
    super(payload.message);
    this.name = 'ApiClientError';
  }
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  opts?: { idempotencyKey?: string; rawText?: boolean }
): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'fetch',
  };
  if (inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (method !== 'GET' && method !== 'HEAD') {
    headers['Idempotency-Key'] = opts?.idempotencyKey ?? makeIdempotencyKey(method.toLowerCase());
  }

  const res = await fetch(`/api/v1${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    let payload: ApiErrorShape = { code: 'HTTP_ERROR', message: `Request failed (${res.status})` };
    try {
      payload = (await res.json()) as ApiErrorShape;
    } catch {
      // keep fallback shape
    }
    throw new ApiClientError(res.status, payload);
  }

  if (opts?.rawText) {
    return (await res.text()) as unknown as T;
  }
  return (await res.json()) as T;
}

export const apiClient = {
  get: <T>(path: string) => request<T>('GET', path),
  getText: (path: string) => request<string>('GET', path, undefined, { rawText: true }),
  post: <T>(path: string, body?: unknown, idempotencyKey?: string) =>
    request<T>('POST', path, body, { idempotencyKey }),
  put: <T>(path: string, body?: unknown, idempotencyKey?: string) =>
    request<T>('PUT', path, body, { idempotencyKey }),
  patch: <T>(path: string, body?: unknown, idempotencyKey?: string) =>
    request<T>('PATCH', path, body, { idempotencyKey }),
  delete: <T>(path: string) => request<T>('DELETE', path),
};
