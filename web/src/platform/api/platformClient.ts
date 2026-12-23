import {
  EMPTY_RESPONSE_ERROR_MESSAGE,
  NETWORK_ERROR_MESSAGE,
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
import {
  MAX_GET_RETRIES,
  buildGetDedupeKey,
  failureDetails,
  refusalDetails,
  requestDeadlineMs,
  requestTerminationReason,
  retryAfterHeaderMs,
  retryBackoffMs,
  retryDelayMs,
  retrySleep,
  retryableReadStatus,
  takeBootFetch,
  type PlatformFetchInit,
  type RefusalBody,
  type RequestTerminationReason,
} from './platformFetchHelpers';

export type { PlatformFetchInit };

/**
 * Platform REST client for the Go backend /api/* routes (Postgres-backed when
 * DATABASE_URL is set). Degrades gracefully when the backend has no database.
 */

let platformAvailable: boolean | null = null;
let platformCheckedAt = 0;

/** Short TTL so a brief backend blip does not freeze auth/sync for half a minute. */
const PLATFORM_FAILURE_TTL_MS = 5_000;
const PLATFORM_SUCCESS_TTL_MS = 5 * 60_000;

const inFlightGets = new Map<string, Promise<PlatformResult<unknown>>>();
const DEADLINE_FAILURE_REPORT_COOLDOWN_MS = 30_000;
let lastDeadlineFailureReportedAt: number | null = null;
/**
 * A backgrounded or frozen tab stalls its fetches and timers together; on
 * resume the 15s deadline fires at once though the server never ran slow.
 */
const RESUMED_DEADLINE_GRACE_MS = 60_000;
let lastResumedAt: number | null = null;
if (typeof document !== 'undefined') {
  const markResumed = () => {
    if (document.visibilityState === 'visible') lastResumedAt = Date.now();
  };
  document.addEventListener('visibilitychange', markResumed);
  document.addEventListener('resume', markResumed);
}

function pageWasRecentlyAway(now: number): boolean {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return true;
  return lastResumedAt !== null && now - lastResumedAt < RESUMED_DEADLINE_GRACE_MS;
}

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

export type PlatformResult<T> =
  | { ok: true; status: number; data: T | null }
  | {
      ok: false;
      status: number;
      error: string;
      reason?: 'audience-changed' | RequestTerminationReason;
      details?: { cost?: number; balance?: number };
      usageLimit?: UsageLimitDenial;
      retryAfterMs?: number;
      code?: string;
    };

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
  const credentials = requestInit.credentials ?? (auth === false ? 'omit' : 'include');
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
      const lastAttempt = attempt === maxAttempts - 1;
      const terminationReason = requestTerminationReason(err, requestInit.signal, effectiveSignal);
      if (terminationReason || lastAttempt) {
        const callerCancelled =
          terminationReason === 'aborted' || terminationReason === 'timed-out';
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
  return { ok: false, status: 0, error: NETWORK_ERROR_MESSAGE };
}

/** Coalesce identical boot reads so providers share one parsed response. */
export function platformFetchResult<T>(
  path: string,
  init: PlatformFetchInit = {},
): Promise<PlatformResult<T>> {
  const key = buildGetDedupeKey(path, init, getPlatformFetchAudienceKey());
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
    return { ok: false, error: result.status === 0 ? NETWORK_ERROR_MESSAGE : result.error };
  }
  return { ok: true, data: (result.data ?? ({} as T)) as T };
}
