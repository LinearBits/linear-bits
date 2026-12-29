import { REQUEST_TIMEOUT_MS, type ResponseSchema } from '@linearbits/shared/api';
import { parseRetryAfterMs } from '@linearbits/shared/errors';

/** One replay is enough; feature providers must not stack their own retry loops on top. */
export const MAX_GET_RETRIES = 1;
const DEDUPE_GET_OPTIONS = new Set([
  'method',
  'headers',
  'credentials',
  'auth',
  'retry',
  'cache',
  'mode',
  'redirect',
  'timeoutMs',
]);

/** Exponential backoff with full jitter so retried GETs don't stampede a flaky backend. */
export function retryBackoffMs(attempt: number): number {
  const base = 250 * 2 ** attempt; // 250ms, then 500ms
  return base + Math.random() * base;
}

export function retryAfterHeaderMs(response: Response): number | undefined {
  return parseRetryAfterMs(response.headers.get('Retry-After'));
}

export function retryDelayMs(response: Response, attempt: number): number {
  const wait = retryAfterHeaderMs(response);
  return wait === undefined ? retryBackoffMs(attempt) : Math.min(wait, 5_000);
}

/** Resolves early when the caller aborts, so the next attempt reports the cancellation at once. */
export function retrySleep(ms: number, signal?: AbortSignal | null): Promise<void> {
  if (signal?.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', done, { once: true });
  });
}

export function retryableReadStatus(status: number): boolean {
  return status === 408 || status === 429 || status === 502 || status === 503 || status === 504;
}

export type RequestTerminationReason = 'aborted' | 'timed-out' | 'deadline-exceeded';

export function failureDetails(value: unknown): { name: string; message: string } {
  const record =
    typeof value === 'object' && value !== null
      ? (value as { name?: unknown; message?: unknown })
      : null;
  return {
    name: typeof record?.name === 'string' ? record.name : '',
    message:
      typeof record?.message === 'string'
        ? record.message.trim()
        : typeof value === 'string'
          ? value.trim()
          : '',
  };
}

function isTimeoutFailure(value: unknown): boolean {
  const { name, message } = failureDetails(value);
  return name === 'TimeoutError' || /^(?:signal|the operation) timed out\.?$/i.test(message);
}

/** Distinguish a caller walking away from the platform's own 15s deadline. */
export function requestTerminationReason(
  err: unknown,
  callerSignal?: AbortSignal | null,
  effectiveSignal?: AbortSignal | null,
): RequestTerminationReason | null {
  const { name, message } = failureDetails(err);
  if (callerSignal?.aborted) {
    return isTimeoutFailure(callerSignal.reason) ? 'timed-out' : 'aborted';
  }
  if (isTimeoutFailure(err) || isTimeoutFailure(effectiveSignal?.reason)) {
    return 'deadline-exceeded';
  }
  if (effectiveSignal?.aborted) return 'deadline-exceeded';
  if (name === 'AbortError' || /^the user aborted a request\.?$/i.test(message)) return 'aborted';
  return null;
}

export type PlatformFetchInit<T = unknown> = RequestInit & {
  readBody?: (response: Response) => Promise<unknown>;
  auth?: boolean | undefined;
  /**
   * Validates a 2xx body at the boundary. A body that fails it returns
   * `{ ok: false, code: 'invalid-response' }` and is reported, instead of
   * reaching the caller typed as `T`. Never sent to `fetch` and not part of the
   * GET dedupe key: the shared request is parsed once, then checked per caller.
   */
  schema?: ResponseSchema<T> | undefined;
  /**
   * Disables the automatic single GET replay on 408/429/502/503/504 and
   * network errors when set to `false`. Use for queries that surface their own
   * retry control and want an immediate failure response.
   */
  retry?: boolean | undefined;
  /**
   * Overrides the shared request deadline for this call. Routes the API gives a
   * longer budget than REQUEST_TIMEOUT_MS (guest import, account export and
   * closure) must outlast it: aborting first cancels the server's work through
   * the same-origin proxy and reports a failure for a request still running.
   */
  timeoutMs?: number | undefined;
};

export function requestDeadlineMs(timeoutMs: number | undefined): number {
  return typeof timeoutMs === 'number' && Number.isFinite(timeoutMs) && timeoutMs > 0
    ? timeoutMs
    : REQUEST_TIMEOUT_MS;
}

type BootFetchStore = typeof globalThis & {
  __linearBitsConfigFetch__?: Promise<Response>;
  __linearBitsAuthMeFetch__?: Promise<Response>;
};

export function takeBootFetch(
  path: string,
  method: string,
  credentials: RequestCredentials,
  init: RequestInit,
): Promise<Response> | null {
  if (
    (path !== '/api/config/site' && path !== '/api/auth/me') ||
    method !== 'GET' ||
    credentials !== 'include' ||
    init.signal ||
    init.body ||
    init.cache === 'no-store' ||
    Array.from(new Headers(init.headers)).length > 0
  ) {
    return null;
  }
  const store = globalThis as BootFetchStore;
  const request =
    path === '/api/config/site' ? store.__linearBitsConfigFetch__ : store.__linearBitsAuthMeFetch__;
  if (path === '/api/config/site') delete store.__linearBitsConfigFetch__;
  else delete store.__linearBitsAuthMeFetch__;
  return request ?? null;
}

export type RefusalBody = {
  detail?: unknown;
  error?: unknown;
  title?: unknown;
  code?: unknown;
  reason?: unknown;
  request_id?: unknown;
  fields?: unknown;
  cost?: number;
  balance?: number;
};

export function refusalMessage(body: RefusalBody | null): string | undefined {
  if (!body || typeof body !== 'object') return undefined;
  for (const candidate of [body.detail, body.error, body.title]) {
    if (typeof candidate === 'string' && candidate.trim() !== '') return candidate;
    if (
      candidate &&
      typeof candidate === 'object' &&
      !Array.isArray(candidate) &&
      typeof (candidate as { message?: unknown }).message === 'string' &&
      (candidate as { message: string }).message.trim() !== ''
    ) {
      return (candidate as { message: string }).message;
    }
  }
  return undefined;
}

export function refusalRequestId(body: RefusalBody | null): string | undefined {
  return typeof body?.request_id === 'string' && body.request_id.trim() !== ''
    ? body.request_id
    : undefined;
}

export function refusalFields(body: RefusalBody | null): Record<string, unknown> | undefined {
  return body?.fields && typeof body.fields === 'object' && !Array.isArray(body.fields)
    ? (body.fields as Record<string, unknown>)
    : undefined;
}

export function refusalDetails(
  body: RefusalBody | null,
): { cost?: number; balance?: number } | undefined {
  if (!body) return undefined;
  const details: { cost?: number; balance?: number } = {};
  if (typeof body.cost === 'number') details.cost = body.cost;
  if (typeof body.balance === 'number') details.balance = body.balance;
  return details.cost === undefined && details.balance === undefined ? undefined : details;
}

export function buildGetDedupeKey(
  path: string,
  init: PlatformFetchInit,
  audienceKey: string,
): string | null {
  const method = (init.method ?? 'GET').toUpperCase();
  if (
    method !== 'GET' ||
    Object.entries(init).some(([key, value]) => value !== undefined && !DEDUPE_GET_OPTIONS.has(key))
  ) {
    return null;
  }
  const credentials = init.credentials ?? (init.auth === false ? 'omit' : 'include');
  const cache = init.cache ?? 'default';
  const mode = init.mode ?? 'default';
  const redirect = init.redirect ?? 'follow';
  const headers = [...new Headers(init.headers).entries()].sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify([
    path,
    credentials,
    cache,
    mode,
    redirect,
    headers,
    requestDeadlineMs(init.timeoutMs),
    init.retry !== false,
    audienceKey,
  ]);
}
