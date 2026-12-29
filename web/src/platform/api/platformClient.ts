import {
  EMPTY_RESPONSE_ERROR_MESSAGE,
  INVALID_RESPONSE_CODE,
  INVALID_RESPONSE_ERROR_MESSAGE,
  NETWORK_ERROR_MESSAGE,
  SERVER_ERROR_MESSAGE,
  apiUrl,
  checkResponse,
  isServerFailureStatus,
  parseJsonText,
  readJson,
  requestAbortScope,
  type ResponseSchema,
} from '@linearbits/shared/api';
import { publishSessionUnauthorized } from '@/lib/session/sessionSignal';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import {
  backendHealthProbePath,
  reportBackendFailure,
  reportBackendReachable,
} from '@/lib/network/backendStatus';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { createPlatformSync, prunePendingUnloadFlushes } from './platformSync';
import { parseUsageLimitDenial, type UsageLimitDenial } from './usageLimitApi';
import {
  MAX_GET_RETRIES,
  buildGetDedupeKey,
  failureDetails,
  refusalDetails,
  refusalFields,
  refusalMessage,
  refusalRequestId,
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

/** Short TTL so a brief backend blip does not freeze auth/sync for half a minute. */
const PLATFORM_FAILURE_TTL_MS = 5_000;
const PLATFORM_SUCCESS_TTL_MS = 5 * 60_000;
const DEADLINE_FAILURE_REPORT_COOLDOWN_MS = 30_000;
/**
 * A backgrounded or frozen tab stalls its fetches and timers together; on
 * resume the 15s deadline fires at once though the server never ran slow.
 */
const RESUMED_DEADLINE_GRACE_MS = 60_000;

interface PlatformClientRuntimeState {
  platformAvailable: boolean | null;
  arcadeAvailable: boolean | null;
  platformCheckedAt: number;
  healthzFlight: Promise<boolean> | null;
  readonly inFlightGets: Map<string, Promise<PlatformResult<unknown>>>;
  lastDeadlineFailureReportedAt: number | null;
  lastResumedAt: number | null;
  readonly activeAudienceGets: Set<AbortController>;
}

const PLATFORM_CLIENT_TOKEN = createRuntimeToken<PlatformClientRuntimeState>(
  'platform/api/platformClient',
);

function clientStateFor(runtime: AppRuntime): PlatformClientRuntimeState {
  return runtime.get(PLATFORM_CLIENT_TOKEN, (rt) => {
    const state: PlatformClientRuntimeState = {
      platformAvailable: null,
      arcadeAvailable: null,
      platformCheckedAt: 0,
      healthzFlight: null,
      inFlightGets: new Map(),
      lastDeadlineFailureReportedAt: null,
      lastResumedAt: null,
      activeAudienceGets: new Set(),
    };
    if (typeof document !== 'undefined') {
      const markResumed = () => {
        if (document.visibilityState === 'visible') state.lastResumedAt = Date.now();
      };
      document.addEventListener('visibilitychange', markResumed);
      document.addEventListener('resume', markResumed);
    }
    rt.onAccountReset(() => {
      for (const controller of state.activeAudienceGets) controller.abort();
      state.activeAudienceGets.clear();
      state.inFlightGets.clear();
    });
    return state;
  });
}

function pageWasRecentlyAway(now: number, state?: PlatformClientRuntimeState): boolean {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return true;
  const lastResumedAt = state?.lastResumedAt ?? null;
  return lastResumedAt !== null && now - lastResumedAt < RESUMED_DEADLINE_GRACE_MS;
}

function reportRequestFailure(
  path: string,
  method: string,
  status: number,
  reason?: RequestTerminationReason | null,
  state?: PlatformClientRuntimeState,
): void {
  if (status === 0 && reason !== 'deadline-exceeded') return;
  if (status < 500 && status !== 0) return;
  if (status === 0) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const now = Date.now();
    if (pageWasRecentlyAway(now, state)) return;
    if (
      state &&
      state.lastDeadlineFailureReportedAt !== null &&
      now - state.lastDeadlineFailureReportedAt < DEADLINE_FAILURE_REPORT_COOLDOWN_MS
    ) {
      return;
    }
    if (state) state.lastDeadlineFailureReportedAt = now;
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

export function setPlatformFetchAudience(
  audience: string,
  options?: { confirmsSpeculation?: boolean; runtime?: AppRuntime },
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
  const state = clientStateFor(options?.runtime ?? currentAppRuntime());
  for (const controller of state.activeAudienceGets) controller.abort();
  state.activeAudienceGets.clear();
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

/** Whether the pad API process is reachable (healthz ok). Not the same as arcade/DB. */
export function isPlatformConfigured(runtime: AppRuntime = currentAppRuntime()): Promise<boolean> {
  const state = clientStateFor(runtime);
  if (state.platformAvailable !== null) {
    const ttl = state.platformAvailable ? PLATFORM_SUCCESS_TTL_MS : PLATFORM_FAILURE_TTL_MS;
    if (Date.now() - state.platformCheckedAt < ttl) return Promise.resolve(state.platformAvailable);
  }
  if (state.healthzFlight) return state.healthzFlight;
  const flight = probeHealthz(state)
    .then((result) => {
      state.platformAvailable = result.platformAvailable;
      state.arcadeAvailable = result.arcadeAvailable;
      state.platformCheckedAt = Date.now();
      return result.platformAvailable;
    })
    .finally(() => {
      if (state.healthzFlight === flight) state.healthzFlight = null;
    });
  state.healthzFlight = flight;
  return flight;
}

async function probeHealthz(
  state?: PlatformClientRuntimeState,
): Promise<{ platformAvailable: boolean; arcadeAvailable: boolean }> {
  const path = backendHealthProbePath();
  const abortScope = requestAbortScope(undefined);
  try {
    const res = await fetch(apiUrl(path), { signal: abortScope.signal });
    if (!res.ok) {
      reportRequestFailure(path, 'GET', res.status, null, state);
      reportBackendFailure(path, res.status);
      return { platformAvailable: false, arcadeAvailable: false };
    }
    const body = (await res.json()) as HealthzBody;
    const healthy = body.ok === true || body.status === 'ok';
    if (healthy) reportBackendReachable();
    else reportBackendFailure(path, 503);
    return { platformAvailable: healthy, arcadeAvailable: healthy && Boolean(body.arcade) };
  } catch {
    reportRequestFailure(path, 'GET', 0, null, state);
    reportBackendFailure(path, 0);
    return { platformAvailable: false, arcadeAvailable: false };
  } finally {
    abortScope.cleanup();
  }
}

/** Whether Postgres-backed learner sync (arcade) is enabled. */
export async function isArcadeConfigured(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<boolean> {
  await isPlatformConfigured(runtime);
  return clientStateFor(runtime).arcadeAvailable === true;
}

export function resetPlatformConfiguredCache(runtime: AppRuntime = currentAppRuntime()): void {
  const state = clientStateFor(runtime);
  state.healthzFlight = null;
  state.platformAvailable = null;
  state.arcadeAvailable = null;
  state.platformCheckedAt = 0;
  state.lastDeadlineFailureReportedAt = null;
  state.lastResumedAt = null;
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
      requestId?: string;
      fields?: Record<string, unknown>;
      /** A 503's own sentence from the refusal body; `error` is replaced for every 5xx. */
      bodyMessage?: string;
    };

/**
 * The words the server wrote for the reader, for callers that show them instead
 * of their own copy: a 4xx, a deliberate 501, or a 503 that says why. Any other
 * 5xx body is written for operators and yields `undefined`.
 */
export function platformRefusalWords(
  failure: Extract<PlatformResult<unknown>, { ok: false }>,
): string | undefined {
  if (failure.status < 400) return undefined;
  if (failure.status === 503) return failure.bodyMessage;
  if (failure.status >= 500 && failure.status !== 501) return undefined;
  return failure.error.startsWith('Request failed (') ? undefined : failure.error;
}

function audienceChangedResult<T>(): PlatformResult<T> {
  return { ok: false, status: 0, error: 'Request audience changed', reason: 'audience-changed' };
}

async function performPlatformFetchResult<T>(
  path: string,
  init: PlatformFetchInit = {},
  state?: PlatformClientRuntimeState,
): Promise<PlatformResult<T>> {
  const method = (init.method ?? 'GET').toUpperCase();
  const credentials = init.credentials ?? (init.auth === false ? 'omit' : 'include');
  if (method !== 'GET' || credentials === 'omit' || !state) {
    return performPlatformFetchResultInner<T>(path, init, null, state);
  }
  const controller = new AbortController();
  const callerSignal = init.signal;
  const onCallerAbort = () => controller.abort(callerSignal?.reason);
  if (callerSignal?.aborted) onCallerAbort();
  else callerSignal?.addEventListener('abort', onCallerAbort, { once: true });
  state.activeAudienceGets.add(controller);
  try {
    return await performPlatformFetchResultInner<T>(path, init, controller.signal, state);
  } finally {
    state.activeAudienceGets.delete(controller);
    callerSignal?.removeEventListener('abort', onCallerAbort);
  }
}

/** FormData and Blob bodies carry their own boundary or type; forcing JSON would corrupt them. */
function isSelfDescribingBody(body: BodyInit): boolean {
  return (
    (typeof FormData !== 'undefined' && body instanceof FormData) ||
    (typeof Blob !== 'undefined' && body instanceof Blob) ||
    (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams)
  );
}

async function performPlatformFetchResultInner<T>(
  path: string,
  init: PlatformFetchInit,
  audienceSignal: AbortSignal | null,
  state?: PlatformClientRuntimeState,
): Promise<PlatformResult<T>> {
  const { auth, retry, timeoutMs, readBody, ...requestInit } = init;
  const deadlineMs = requestDeadlineMs(timeoutMs);
  const headers = new Headers(requestInit.headers);
  if (!headers.has('Content-Type') && init.body && !isSelfDescribingBody(init.body)) {
    headers.set('Content-Type', 'application/json');
  }
  const credentials = requestInit.credentials ?? (auth === false ? 'omit' : 'include');
  const method = (requestInit.method ?? 'GET').toUpperCase();
  const maxAttempts = method === 'GET' && retry !== false ? MAX_GET_RETRIES + 1 : 1;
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
        const bodyMessage = refusalMessage(body);
        // A 503 may say why (maintenance, a dependency); `error` is masked, so keep the words aside.
        const keepBodyMessage = res.status === 503 ? bodyMessage : undefined;
        const error = isServerFailureStatus(res.status)
          ? SERVER_ERROR_MESSAGE
          : (bodyMessage ?? `Request failed (${res.status})`);
        const details = refusalDetails(body);
        const usageLimit = parseUsageLimitDenial(res.status, body);
        const retryAfterMs = res.status === 429 ? retryAfterHeaderMs(res) : undefined;
        const requestId = refusalRequestId(body);
        const fields = refusalFields(body);
        reportRequestFailure(path, method, res.status, null, state);
        if (
          path !== '/api/auth/me' &&
          credentials !== 'omit' &&
          (res.status === 401 || (res.status === 403 && error === 'account suspended'))
        ) {
          publishSessionUnauthorized(path);
        }
        const nestedCode =
          body?.error && typeof body.error === 'object' && !Array.isArray(body.error)
            ? (body.error as { code?: unknown }).code
            : undefined;
        const code =
          typeof body?.code === 'string' && body.code
            ? body.code
            : typeof nestedCode === 'string' && nestedCode
              ? nestedCode
              : undefined;
        return {
          ok: false,
          status: res.status,
          error,
          ...(details ? { details } : {}),
          ...(usageLimit ? { usageLimit } : {}),
          ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
          ...(code ? { code } : {}),
          ...(requestId ? { requestId } : {}),
          ...(fields ? { fields } : {}),
          ...(keepBodyMessage ? { bodyMessage: keepBodyMessage } : {}),
        };
      }
      if (readBody) {
        const data = (await readBody(res)) as T;
        if (audienceChanged()) return audienceChangedResult();
        return { ok: true, status: res.status, data };
      }
      const text = await res.text();
      if (audienceChanged()) return audienceChangedResult();
      const data = parseJsonText<T>(text);
      if (data === null) {
        reportRequestFailure(path, method, res.status, null, state);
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
          reportRequestFailure(path, method, 0, terminationReason, state);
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

/**
 * Fails a successful result whose body does not satisfy `schema`. The failure is
 * a normal typed result (never a throw) and is reported so a drifting endpoint
 * shows up in telemetry instead of as an `undefined` dereference in a screen.
 */
function applyResponseSchema<T>(
  result: PlatformResult<unknown>,
  schema: ResponseSchema<T>,
  path: string,
  method: string,
): PlatformResult<T> {
  if (!result.ok) return result;
  // A 204 carries no body to validate; callers already handle `data: null`.
  if (result.data === null) return { ok: true, status: result.status, data: null };
  const checked = checkResponse(schema, result.data);
  if (checked.ok) return { ok: true, status: result.status, data: checked.data };
  const safePath = path.split(/[?#]/)[0] ?? path;
  reportCrash(new Error(`Platform response failed schema: ${method} ${safePath}`), {
    where: 'platform-fetch',
    extra: { path: safePath, method, status: result.status, issues: checked.issues },
  });
  return {
    ok: false,
    status: result.status,
    error: INVALID_RESPONSE_ERROR_MESSAGE,
    code: INVALID_RESPONSE_CODE,
  };
}

/** Coalesce identical boot reads so providers share one parsed response. */
export function platformFetchResult<T>(
  path: string,
  init: PlatformFetchInit<T> = {},
  runtime: AppRuntime = currentAppRuntime(),
): Promise<PlatformResult<T>> {
  const { schema, ...requestInit } = init;
  const pending = platformFetchRaw<T>(path, requestInit, runtime);
  if (!schema) return pending;
  const method = (init.method ?? 'GET').toUpperCase();
  return pending.then((result) => applyResponseSchema(result, schema, path, method));
}

function platformFetchRaw<T>(
  path: string,
  init: PlatformFetchInit,
  runtime: AppRuntime,
): Promise<PlatformResult<T>> {
  const state = clientStateFor(runtime);
  const key = buildGetDedupeKey(path, init, getPlatformFetchAudienceKey());
  if (!key || !state) return performPlatformFetchResult<T>(path, init, state);
  const existing = state.inFlightGets.get(key);
  if (existing) return existing as Promise<PlatformResult<T>>;

  const request = performPlatformFetchResult<T>(path, init, state);
  state.inFlightGets.set(key, request as Promise<PlatformResult<unknown>>);
  void request.then(
    () => state.inFlightGets.delete(key),
    () => state.inFlightGets.delete(key),
  );
  return request;
}

export async function platformFetch<T>(
  path: string,
  init: PlatformFetchInit<T> = {},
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

type PlatformAuthFailure = { ok: false; error: string; code?: string };

/**
 * Auth-style request that always sends a JSON content type. With a `schema`,
 * `data` is a validated `T` (a bodiless 204 is then a failed response, since the
 * caller named a shape it needs). Without one, `data` is `null` for a 204 and an
 * unchecked `T` otherwise, so callers must handle the empty case.
 */
export function platformAuthRequest<T>(
  path: string,
  init: PlatformFetchInit<T> & { schema: ResponseSchema<T> },
): Promise<{ ok: true; data: T } | PlatformAuthFailure>;
export function platformAuthRequest<T>(
  path: string,
  init: PlatformFetchInit<T>,
): Promise<{ ok: true; data: T | null } | PlatformAuthFailure>;
export async function platformAuthRequest<T>(
  path: string,
  init: PlatformFetchInit<T>,
): Promise<{ ok: true; data: T | null } | PlatformAuthFailure> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const result = await platformFetchResult<T>(path, { ...init, headers });
  if (!result.ok) {
    return {
      ok: false,
      error: result.status === 0 ? NETWORK_ERROR_MESSAGE : result.error,
      ...(result.code ? { code: result.code } : {}),
    };
  }
  if (init.schema && result.data === null) {
    return { ok: false, error: INVALID_RESPONSE_ERROR_MESSAGE, code: INVALID_RESPONSE_CODE };
  }
  return { ok: true, data: result.data };
}
