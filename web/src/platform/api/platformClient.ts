import {
  EMPTY_RESPONSE_ERROR_MESSAGE,
  NETWORK_ERROR_MESSAGE,
  REQUEST_TIMEOUT_MS,
  SERVER_ERROR_MESSAGE,
  apiUrl,
  isServerFailureStatus,
  parseJsonText,
  readJson,
  requestAbortScope,
} from '@linearbits/shared/api';
import { publishSessionUnauthorized } from '@/lib/session/sessionSignal';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import {
  backendHealthProbePath,
  reportBackendFailure,
  reportBackendReachable,
} from '@/lib/network/backendStatus';
import { createPlatformSync, prunePendingUnloadFlushes } from './platformSync';
import { parseUsageLimitDenial, type UsageLimitDenial } from './usageLimitApi';

/**
 * Platform REST client for the Go backend /api/* routes (Postgres-backed when
 * DATABASE_URL is set). Degrades gracefully when the backend has no database.
 *
 * The URL, timeout and JSON-parsing primitives are shared with
 * `@linearbits/shared/api`; what stays here is what Learn genuinely needs on top:
 * retried GETs, the `auth: false` anonymous escape hatch, and a healthz check
 * that separates "API process up" from "learner sync enabled".
 */

let platformAvailable: boolean | null = null;
let platformCheckedAt = 0;

/** Short TTL so a brief backend blip does not freeze auth/sync for half a minute. */
const PLATFORM_FAILURE_TTL_MS = 5_000;
const PLATFORM_SUCCESS_TTL_MS = 5 * 60_000;

/** One replay is enough; feature providers must not stack their own retry loops on top. */
const MAX_GET_RETRIES = 1;
const DEDUPE_GET_OPTIONS = new Set([
  'method',
  'headers',
  'credentials',
  'auth',
  'cache',
  'mode',
  'redirect',
  'timeoutMs',
]);
const inFlightGets = new Map<string, Promise<PlatformResult<unknown>>>();
const DEADLINE_FAILURE_REPORT_COOLDOWN_MS = 30_000;
let lastDeadlineFailureReportedAt: number | null = null;
/**
 * A backgrounded or frozen tab stalls its fetches and timers together; on
 * resume the 15s deadline fires at once though the server never ran slow.
 * Mute deadline reports while hidden and for a grace window after the page
 * comes back, measured from the return, not from when it was hidden.
 */
const RESUMED_DEADLINE_GRACE_MS = 60_000;
let lastResumedAt: number | null = null;
if (typeof document !== 'undefined') {
  const markResumed = () => {
    if (document.visibilityState === 'visible') lastResumedAt = Date.now();
  };
  document.addEventListener('visibilitychange', markResumed);
  // Page Lifecycle: a frozen tab can thaw without a visibility change.
  document.addEventListener('resume', markResumed);
}

function pageWasRecentlyAway(now: number): boolean {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return true;
  return lastResumedAt !== null && now - lastResumedAt < RESUMED_DEADLINE_GRACE_MS;
}

/** Exponential backoff with full jitter so retried GETs don't stampede a flaky backend. */
function retryBackoffMs(attempt: number): number {
  const base = 250 * 2 ** attempt; // 250ms, then 500ms
  return base + Math.random() * base;
}

function retryAfterHeaderMs(response: Response): number | undefined {
  const value = response.headers.get('Retry-After')?.trim();
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1_000;
  const at = Date.parse(value);
  return Number.isFinite(at) ? Math.max(0, at - Date.now()) : undefined;
}

function retryDelayMs(response: Response, attempt: number): number {
  const wait = retryAfterHeaderMs(response);
  return wait === undefined ? retryBackoffMs(attempt) : Math.min(wait, 5_000);
}

/** Resolves early when the caller aborts, so the next attempt reports the cancellation at once. */
function retrySleep(ms: number, signal?: AbortSignal | null): Promise<void> {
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

function retryableReadStatus(status: number): boolean {
  return status === 408 || status === 429 || status === 502 || status === 503 || status === 504;
}

type RequestTerminationReason = 'aborted' | 'timed-out' | 'deadline-exceeded';

function failureDetails(value: unknown): { name: string; message: string } {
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
function requestTerminationReason(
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

export type PlatformFetchInit = RequestInit & {
  auth?: boolean | undefined;
  /**
   * Overrides the shared request deadline for this call. Routes the API gives a
   * longer budget than REQUEST_TIMEOUT_MS (guest import, account export and
   * closure) must outlast it: aborting first cancels the server's work through
   * the same-origin proxy and reports a failure for a request still running.
   */
  timeoutMs?: number | undefined;
};

function requestDeadlineMs(timeoutMs: number | undefined): number {
  return typeof timeoutMs === 'number' && Number.isFinite(timeoutMs) && timeoutMs > 0
    ? timeoutMs
    : REQUEST_TIMEOUT_MS;
}

type BootFetchStore = typeof globalThis & {
  __linearBitsConfigFetch__?: Promise<Response>;
  __linearBitsAuthMeFetch__?: Promise<Response>;
};

function takeBootFetch(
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

/**
 * Send a failed API call to error monitoring. Deliberately narrow: 4xx are
 * ordinary control flow (401 on every anonymous read, 409 on a stale write) and
 * ambiguous status-0 transport failures can be the learner's DNS, captive
 * portal, browser, or connection, so reporting those as backend outages buries
 * actionable 5xx and application-deadline failures.
 *
 * Only the path, method and status travel — never the request or response body.
 * Both sinks, not just Sentry: no build configures a DSN, so a backend outage
 * reported through `reportError` alone would land nowhere.
 */
function reportRequestFailure(
  path: string,
  method: string,
  status: number,
  reason?: RequestTerminationReason | null,
): void {
  if (status === 0 && reason !== 'deadline-exceeded') return;
  if (status < 500 && status !== 0) return;
  if (status === 0) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const now = Date.now();
    if (pageWasRecentlyAway(now)) return;
    if (
      lastDeadlineFailureReportedAt !== null &&
      now - lastDeadlineFailureReportedAt < DEADLINE_FAILURE_REPORT_COOLDOWN_MS
    ) {
      return;
    }
    lastDeadlineFailureReportedAt = now;
  }
  const safePath = path.split(/[?#]/)[0] ?? path;
  reportCrash(
    new Error(
      status === 0
        ? `Platform request deadline exceeded: ${method} ${safePath}`
        : `Platform request failed (${status}): ${method} ${safePath}`,
    ),
    {
      where: 'platform-fetch',
      extra: { path: safePath, method, status, ...(reason ? { reason } : {}) },
    },
  );
}

/** Audience token mixed into GET dedupe; identityVersion guards writes against ABA account swaps. */
const audienceState = { audience: 'anon', version: 0, identityVersion: 0, confirmsBoot: false };
const activeAudienceGets = new Set<AbortController>();

export function setPlatformFetchAudience(
  audience: string,
  options?: { confirmsSpeculation?: boolean },
): void {
  const next = audience.trim() || 'anon';
  const confirmsBoot =
    options?.confirmsSpeculation === true &&
    audienceState.version === 0 &&
    audienceState.audience === 'anon' &&
    next.startsWith('user:');
  if (next !== audienceState.audience) audienceState.identityVersion += 1;
  audienceState.audience = next;
  audienceState.version += 1;
  audienceState.confirmsBoot = confirmsBoot;
  for (const controller of activeAudienceGets) controller.abort();
  activeAudienceGets.clear();
  prunePendingUnloadFlushes(audienceState.audience);
}

export function getPlatformFetchAudience(): string {
  return audienceState.audience;
}

export function getPlatformFetchAudienceKey(): string {
  return `${audienceState.audience}\0${audienceState.version}${audienceState.confirmsBoot ? '\0boot' : ''}`;
}

function getPlatformWriteAudienceKey(): string {
  return `${audienceState.audience}\0${audienceState.identityVersion}`;
}

type HealthzBody = { status?: string; ok?: boolean; arcade?: boolean };

let arcadeAvailable: boolean | null = null;

/**
 * The one /healthz probe in flight. Boot fires several providers' checks in the
 * same tick; without this each sent its own probe, and whichever answered last
 * overwrote the cached verdict — a slow failure could clobber a fresh success.
 */
let healthzFlight: Promise<boolean> | null = null;

/** Whether the pad API process is reachable (healthz ok). Not the same as arcade/DB. */
export function isPlatformConfigured(): Promise<boolean> {
  if (platformAvailable !== null) {
    const ttl = platformAvailable ? PLATFORM_SUCCESS_TTL_MS : PLATFORM_FAILURE_TTL_MS;
    if (Date.now() - platformCheckedAt < ttl) return Promise.resolve(platformAvailable);
  }
  if (healthzFlight) return healthzFlight;
  const flight = probeHealthz().finally(() => {
    if (healthzFlight === flight) healthzFlight = null;
  });
  healthzFlight = flight;
  return flight;
}

async function probeHealthz(): Promise<boolean> {
  // Same-origin Learn answers `/healthz` itself, with no `arcade` capability.
  const path = backendHealthProbePath();
  const abortScope = requestAbortScope(undefined);
  try {
    const res = await fetch(apiUrl(path), { signal: abortScope.signal });
    if (!res.ok) {
      reportRequestFailure(path, 'GET', res.status);
      reportBackendFailure(path, res.status);
      platformAvailable = false;
      arcadeAvailable = false;
      platformCheckedAt = Date.now();
      return false;
    }
    const body = (await res.json()) as HealthzBody;
    const healthy = body.ok === true || body.status === 'ok';
    if (healthy) reportBackendReachable();
    else reportBackendFailure(path, 503);
    platformAvailable = healthy;
    arcadeAvailable = healthy && Boolean(body.arcade);
    platformCheckedAt = Date.now();
    return platformAvailable;
  } catch {
    reportRequestFailure(path, 'GET', 0);
    reportBackendFailure(path, 0);
    platformAvailable = false;
    arcadeAvailable = false;
    platformCheckedAt = Date.now();
    return false;
  } finally {
    abortScope.cleanup();
  }
}

/** Whether Postgres-backed learner sync (arcade) is enabled. */
export async function isArcadeConfigured(): Promise<boolean> {
  await isPlatformConfigured();
  return arcadeAvailable === true;
}

export function resetPlatformConfiguredCache(): void {
  healthzFlight = null;
  platformAvailable = null;
  arcadeAvailable = null;
  platformCheckedAt = 0;
  lastDeadlineFailureReportedAt = null;
  lastResumedAt = null;
}

/**
 * Preserves the failure mode so a caller can tell a server error (5xx) from an
 * empty body or an offline network. `platformFetch` is the lossy shorthand that
 * flattens every failure to `null`; reach for this when the board/list needs to
 * show an error state instead of a misleading "empty".
 */
export type PlatformResult<T> =
  | { ok: true; status: number; data: T | null }
  | {
      ok: false;
      status: number;
      error: string;
      reason?: 'audience-changed' | RequestTerminationReason;
      /** Numeric fields a refusal body carried, such as a token cost and balance. */
      details?: { cost?: number; balance?: number };
      /** A spent per-period allowance (402 usage_limit_reached). */
      usageLimit?: UsageLimitDenial;
      /** How long a 429 asked the caller to wait (its Retry-After). */
      retryAfterMs?: number;
      /** A machine-readable refusal code the body carried (`content-version-stale`). */
      code?: string;
    };

type RefusalBody = { error?: string; code?: unknown; cost?: number; balance?: number };
function refusalDetails(body: RefusalBody | null): { cost?: number; balance?: number } | undefined {
  if (!body) return undefined;
  const details: { cost?: number; balance?: number } = {};
  if (typeof body.cost === 'number') details.cost = body.cost;
  if (typeof body.balance === 'number') details.balance = body.balance;
  return details.cost === undefined && details.balance === undefined ? undefined : details;
}

function audienceChangedResult<T>(): PlatformResult<T> {
  return { ok: false, status: 0, error: 'Request audience changed', reason: 'audience-changed' };
}

async function performPlatformFetchResult<T>(
  path: string,
  init: PlatformFetchInit = {},
): Promise<PlatformResult<T>> {
  const method = (init.method ?? 'GET').toUpperCase();
  const credentials = init.credentials ?? (init.auth === false ? 'omit' : 'include');
  if (method !== 'GET' || credentials === 'omit') {
    return performPlatformFetchResultInner<T>(path, init, null);
  }
  const controller = new AbortController();
  const callerSignal = init.signal;
  const onCallerAbort = () => controller.abort(callerSignal?.reason);
  if (callerSignal?.aborted) onCallerAbort();
  else callerSignal?.addEventListener('abort', onCallerAbort, { once: true });
  activeAudienceGets.add(controller);
  try {
    return await performPlatformFetchResultInner<T>(path, init, controller.signal);
  } finally {
    activeAudienceGets.delete(controller);
    callerSignal?.removeEventListener('abort', onCallerAbort);
  }
}

async function performPlatformFetchResultInner<T>(
  path: string,
  init: PlatformFetchInit,
  audienceSignal: AbortSignal | null,
): Promise<PlatformResult<T>> {
  const { auth, timeoutMs, ...requestInit } = init;
  const deadlineMs = requestDeadlineMs(timeoutMs);
  const headers = new Headers(requestInit.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  // `auth: false` means an anonymous request — don't attach the session cookie.
  const credentials = requestInit.credentials ?? (auth === false ? 'omit' : 'include');
  // Only replay idempotent GETs (the default method); a write must never fire twice.
  const method = (requestInit.method ?? 'GET').toUpperCase();
  const maxAttempts = method === 'GET' ? MAX_GET_RETRIES + 1 : 1;
  const audienceKey = method === 'GET' ? getPlatformFetchAudienceKey : getPlatformWriteAudienceKey;
  const requestAudience = credentials !== 'omit' ? audienceKey() : null;
  const audienceChanged = () => requestAudience !== null && audienceKey() !== requestAudience;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (audienceChanged()) return audienceChangedResult();
    const callerSignal = requestInit.signal;
    if (attempt > 0 && callerSignal?.aborted) {
      const reason = requestTerminationReason(callerSignal.reason, callerSignal) ?? 'aborted';
      const { message } = failureDetails(callerSignal.reason);
      return { ok: false, status: 0, error: message || 'Request aborted', reason };
    }
    let effectiveSignal: AbortSignal | null = null;
    let abortScope: ReturnType<typeof requestAbortScope> | null = null;
    try {
      const bootRequest =
        attempt === 0 ? takeBootFetch(path, method, credentials, requestInit) : null;
      if (!bootRequest) {
        abortScope = requestAbortScope(audienceSignal ?? requestInit.signal, deadlineMs);
        effectiveSignal = abortScope.signal;
      }
      const res = await (bootRequest ??
        fetch(apiUrl(path), {
          ...requestInit,
          headers,
          credentials,
          signal: effectiveSignal,
        }));
      if (audienceChanged()) {
        await res.body?.cancel();
        return audienceChangedResult();
      }
      const lastAttempt = attempt === maxAttempts - 1;
      if (!lastAttempt && retryableReadStatus(res.status)) {
        await res.body?.cancel();
        if (res.status < 500) reportBackendReachable();
        abortScope?.cleanup();
        await retrySleep(retryDelayMs(res, attempt), audienceSignal ?? requestInit.signal);
        continue;
      }
      // Any answer from the process proves it is up — a 401 or 404 is the API
      // working, not an outage. Only a 5xx (or the catch below) implicates it.
      if (res.status >= 500) reportBackendFailure(path.split(/[?#]/)[0] ?? path, res.status);
      else reportBackendReachable();
      if (res.status === 204) return { ok: true, status: res.status, data: null };
      if (!res.ok) {
        const body = await readJson<RefusalBody>(res);
        if (audienceChanged()) return audienceChangedResult();
        const error = isServerFailureStatus(res.status)
          ? SERVER_ERROR_MESSAGE
          : (body?.error ?? `Request failed (${res.status})`);
        const details = refusalDetails(body);
        const usageLimit = parseUsageLimitDenial(res.status, body);
        const retryAfterMs = res.status === 429 ? retryAfterHeaderMs(res) : undefined;
        reportRequestFailure(path, method, res.status);
        // Protected requests are hints; /me is already the authoritative check.
        if (
          path !== '/api/auth/me' &&
          credentials !== 'omit' &&
          (res.status === 401 || (res.status === 403 && error === 'account suspended'))
        ) {
          publishSessionUnauthorized(path);
        }
        return {
          ok: false,
          status: res.status,
          error,
          ...(details ? { details } : {}),
          ...(usageLimit ? { usageLimit } : {}),
          ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
          ...(typeof body?.code === 'string' && body.code ? { code: body.code } : {}),
        };
      }
      // A 200/201/202 with an empty or non-JSON body used to come back as
      // `{ ok: true, data: null }`, indistinguishable from a real "nothing to
      // report" success — callers then seeded a blank draft, marked it saved,
      // and the next save wrote that blank document back over the real one.
      // Only 204 gets to mean "successful and genuinely empty."
      const text = await res.text();
      if (audienceChanged()) return audienceChangedResult();
      const data = parseJsonText<T>(text);
      if (data === null) {
        reportRequestFailure(path, method, res.status);
        return { ok: false, status: res.status, error: EMPTY_RESPONSE_ERROR_MESSAGE };
      }
      return { ok: true, status: res.status, data };
    } catch (err) {
      if (audienceChanged()) return audienceChangedResult();
      // Caller cancellation and the platform deadline are terminal; otherwise
      // back off and replay a GET until its retry budget is exhausted.
      const lastAttempt = attempt === maxAttempts - 1;
      const terminationReason = requestTerminationReason(err, requestInit.signal, effectiveSignal);
      if (terminationReason || lastAttempt) {
        const callerCancelled =
          terminationReason === 'aborted' || terminationReason === 'timed-out';
        // "Failed to fetch" / "signal timed out" are browser internals; only a
        // caller's own cancellation keeps its message (callers branch on it).
        const error = callerCancelled
          ? err instanceof Error
            ? err.message
            : 'Request aborted'
          : NETWORK_ERROR_MESSAGE;
        if (!callerCancelled) {
          reportRequestFailure(path, method, 0, terminationReason);
          reportBackendFailure(path.split(/[?#]/)[0] ?? path, 0);
        }
        return {
          ok: false,
          status: 0,
          error,
          ...(terminationReason ? { reason: terminationReason } : {}),
        };
      }
      abortScope?.cleanup();
      await retrySleep(retryBackoffMs(attempt), audienceSignal ?? requestInit.signal);
    } finally {
      abortScope?.cleanup();
    }
  }
  // Unreachable (the loop always returns) but keeps the return type total.
  return { ok: false, status: 0, error: NETWORK_ERROR_MESSAGE };
}

function getDedupeKey(path: string, init: PlatformFetchInit): string | null {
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
    getPlatformFetchAudienceKey(),
  ]);
}

/** Coalesce identical boot reads so providers share one parsed response. */
export function platformFetchResult<T>(
  path: string,
  init: PlatformFetchInit = {},
): Promise<PlatformResult<T>> {
  const key = getDedupeKey(path, init);
  if (!key) return performPlatformFetchResult<T>(path, init);
  const existing = inFlightGets.get(key);
  if (existing) return existing as Promise<PlatformResult<T>>;

  const request = performPlatformFetchResult<T>(path, init);
  inFlightGets.set(key, request as Promise<PlatformResult<unknown>>);
  void request.then(
    () => inFlightGets.delete(key),
    () => inFlightGets.delete(key),
  );
  return request;
}

export async function platformFetch<T>(
  path: string,
  init: PlatformFetchInit = {},
): Promise<T | null> {
  const result = await platformFetchResult<T>(path, init);
  if (!result.ok) {
    // Surface genuine server errors in dev instead of silently swallowing them;
    // callers that need to distinguish error-vs-empty should use platformFetchResult.
    if (import.meta.env.DEV && result.status >= 500) {
      console.warn(`platformFetch ${path} → ${result.status}: ${result.error}`);
    }
    return null;
  }
  return result.data;
}

export const {
  dropSupersededUnloadFlushes,
  platformSyncRequest,
  replayOversizedUnloadFlushes,
  withUnsentSyncWriteStash,
} = createPlatformSync({
  getAudience: getPlatformFetchAudience,
  getAudienceKey: getPlatformFetchAudienceKey,
  platformFetchResult,
});

/**
 * Auth endpoints return structured errors for popover UI. They differ from the
 * rest only in always declaring a JSON body — the Go handlers reject a bodyless
 * POST that arrives without the content type — so the request itself is the same
 * one every other call goes through.
 */
export async function platformAuthRequest<T>(
  path: string,
  init: PlatformFetchInit,
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const result = await platformFetchResult<T>(path, { ...init, headers });
  if (!result.ok) {
    // A dead connection reads as status 0; the raw fetch message ("Failed to
    // fetch") is not something to show in a sign-in popover.
    return { ok: false, error: result.status === 0 ? NETWORK_ERROR_MESSAGE : result.error };
  }
  return { ok: true, data: (result.data ?? ({} as T)) as T };
}
