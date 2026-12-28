import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { resetBackendStatus } from '@/lib/network/backendStatus';
import { NETWORK_ERROR_MESSAGE, SERVER_ERROR_MESSAGE } from '@linearbits/shared/api';
import {
  resetSessionSignalForTests,
  subscribeSessionUnauthorized,
} from '@/lib/session/sessionSignal';
import type { ErrorReportContext } from '@/lib/observability/reportError';
import { PLATFORM_STORAGE_KEYS, readText } from '@/lib/persistence/platformStorage';
import { resetCrashReporterForTests } from '@/lib/telemetry/crashReporter';
import {
  dropSupersededUnloadFlushes,
  platformAuthRequest,
  platformFetch,
  platformFetchResult,
  platformSyncRequest,
  isArcadeConfigured,
  isPlatformConfigured,
  replayOversizedUnloadFlushes,
  resetPlatformConfiguredCache,
  setPlatformFetchAudience,
  withUnsentSyncWriteStash,
} from './platformClient';

const reportError = vi.hoisted(() =>
  vi.fn<(error: unknown, context?: ErrorReportContext) => void>(),
);
// `scrubUrl` is here because the crash beacon imports it from the same module.
vi.mock('@/lib/observability/reportError', () => ({
  reportError,
  redactTelemetryText: (v: string) => v,
  scrubTelemetryStack: (v: string | undefined) => v,
  scrubUrl: (v: string) => v,
  setFirstPartyErrorSink: () => {},
}));

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('platform/api/platformClient', () => {
  beforeEach(() => {
    resetPlatformConfiguredCache();
    setPlatformFetchAudience('anon');
    delete (globalThis as typeof globalThis & { __linearBitsConfigFetch__?: Promise<Response> })
      .__linearBitsConfigFetch__;
    delete (globalThis as typeof globalThis & { __linearBitsAuthMeFetch__?: Promise<Response> })
      .__linearBitsAuthMeFetch__;
    vi.restoreAllMocks();
    reportError.mockClear();
  });

  it('isPlatformConfigured returns false when healthz fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 503 }));
    await expect(isPlatformConfigured()).resolves.toBe(false);
    expect(reportError).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining('GET /healthz') }),
      expect.objectContaining({ where: 'platform-fetch' }),
    );
  });

  it('uses the healthz arcade capability to enable learner sync', async () => {
    const runtime = createTestRuntime();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ status: 'ok', ok: true, arcade: true })),
    );

    await expect(isPlatformConfigured(runtime)).resolves.toBe(true);
    await expect(isArcadeConfigured(runtime)).resolves.toBe(true);
  });

  it('asks pad, not Learn, for the arcade capability when the API is same-origin', async () => {
    vi.stubEnv('VITE_API_SERVER_URL', 'https://linearbits.com');
    vi.stubGlobal('location', {
      hostname: 'linearbits.com',
      protocol: 'https:',
      origin: 'https://linearbits.com',
      href: 'https://linearbits.com/learn',
    });
    const fetchMock = vi.fn(async (url: string) =>
      url.endsWith('/api/healthz')
        ? jsonResponse({ status: 'ok', ok: true, arcade: true })
        : jsonResponse({ ok: true, release: 'r1', judge: { configured: true } }),
    );
    vi.stubGlobal('fetch', fetchMock);
    try {
      await expect(isArcadeConfigured()).resolves.toBe(true);
      expect(fetchMock).toHaveBeenCalledWith(
        'https://linearbits.com/api/healthz',
        expect.anything(),
      );
    } finally {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  });

  it('coalesces concurrent healthz probes into one request', async () => {
    const runtime = createTestRuntime();
    let answer!: (response: Response) => void;
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const first = isPlatformConfigured(runtime);
    const second = isArcadeConfigured(runtime);
    answer(jsonResponse({ status: 'ok', ok: true, arcade: true }));

    await expect(first).resolves.toBe(true);
    await expect(second).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('platformFetch returns null on network error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await expect(platformFetch('/api/test')).resolves.toBeNull();
  });

  it('platformFetch returns parsed JSON on success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ ok: true })));
    await expect(platformFetch<{ ok: boolean }>('/api/test', { auth: false })).resolves.toEqual({
      ok: true,
    });
  });

  it('coalesces identical in-flight GETs after parsing', async () => {
    const runtime = createTestRuntime();
    let release!: (response: Response) => void;
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const first = platformFetchResult<{ ok: boolean }>('/api/config/site', {}, runtime);
    const second = platformFetchResult<{ ok: boolean }>('/api/config/site', {}, runtime);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    release(jsonResponse({ ok: true }));

    await expect(Promise.all([first, second])).resolves.toEqual([
      { ok: true, status: 200, data: { ok: true } },
      { ok: true, status: 200, data: { ok: true } },
    ]);
  });

  it('does not coalesce GETs with different cache directives', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => jsonResponse({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await Promise.all([
      platformFetchResult('/api/config/site'),
      platformFetchResult('/api/config/site', { cache: 'reload' }),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({ cache: 'reload' });
  });

  it('does not coalesce in-flight GETs across auth audiences', async () => {
    let releaseGuest!: (response: Response) => void;
    let releaseUser!: (response: Response) => void;
    let calls = 0;
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          calls += 1;
          if (calls === 1) releaseGuest = resolve;
          else releaseUser = resolve;
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    setPlatformFetchAudience('guest:g1');
    const guest = platformFetchResult<{ ok: boolean }>('/api/content/catalog');
    setPlatformFetchAudience('user:u1');
    const signedIn = platformFetchResult<{ ok: boolean }>('/api/content/catalog');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    releaseGuest(jsonResponse({ ok: true }));
    releaseUser(jsonResponse({ ok: true }));
    await Promise.all([guest, signedIn]);
    setPlatformFetchAudience('anon');
  });

  it('does not coalesce in-flight GETs across same-user session replacements', async () => {
    const releases: Array<(response: Response) => void> = [];
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          releases.push(resolve);
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    setPlatformFetchAudience('user:u1');
    const oldSession = platformFetchResult<{ ok: boolean }>('/api/content/catalog');
    setPlatformFetchAudience('user:u1');
    const replacementSession = platformFetchResult<{ ok: boolean }>('/api/content/catalog');

    expect(fetchMock).toHaveBeenCalledTimes(2);
    releases[0]?.(jsonResponse({ ok: true }));
    releases[1]?.(jsonResponse({ ok: true }));
    await Promise.all([oldSession, replacementSession]);
  });

  it('fails an authenticated GET closed when its session changes before completion', async () => {
    let release!: (response: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            release = resolve;
          }),
      ),
    );
    setPlatformFetchAudience('user:u1');
    const oldSession = platformFetchResult<{ private: string }>('/api/private');

    setPlatformFetchAudience('user:u2');
    release(jsonResponse({ private: 'u1 data' }));

    await expect(oldSession).resolves.toEqual({
      ok: false,
      status: 0,
      error: 'Request audience changed',
      reason: 'audience-changed',
    });
  });

  it('aborts an active credentialed GET when its audience changes', async () => {
    const runtime = createTestRuntime();
    const requestSignals: AbortSignal[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init: RequestInit) => {
        const signal = init.signal as AbortSignal;
        requestSignals.push(signal);
        return new Promise<Response>((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        });
      }),
    );
    setPlatformFetchAudience('user:u1', { runtime });
    const pending = platformFetchResult('/api/private', {}, runtime);
    expect(requestSignals[0]?.aborted).toBe(false);

    setPlatformFetchAudience('user:u2', { runtime });
    expect(requestSignals[0]?.aborted).toBe(true);
    await expect(pending).resolves.toMatchObject({
      ok: false,
      reason: 'audience-changed',
    });
  });

  it('cancels the unread response body when an authenticated GET changes audience', async () => {
    const cancel = vi.fn();
    const response = new Response(new ReadableStream({ cancel }));
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementationOnce(async () => {
        setPlatformFetchAudience('user:u2');
        return response;
      }),
    );
    setPlatformFetchAudience('user:u1');

    await expect(
      platformFetchResult('/api/content/items/backtracking-checkpoint'),
    ).resolves.toMatchObject({
      ok: false,
      reason: 'audience-changed',
    });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(response.bodyUsed).toBe(true);
  });

  it('hands a refused write the wait its 429 asked for', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: 'too many checkpoint attempts, try again shortly' }), {
          status: 429,
          headers: { 'Retry-After': '7' },
        }),
      ),
    );

    await expect(
      platformFetchResult('/api/learning/grade-checkpoint', { method: 'POST', body: '{}' }),
    ).resolves.toMatchObject({ ok: false, status: 429, retryAfterMs: 7_000 });
  });

  it('hands a refusal its machine-readable code', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: 'this problem changed; reload it and submit again',
            code: 'content-version-stale',
            currentVersion: 'v4',
          }),
          { status: 409 },
        ),
      ),
    );

    await expect(
      platformFetchResult('/api/learning/run-challenges', { method: 'POST', body: '{}' }),
    ).resolves.toMatchObject({ ok: false, status: 409, code: 'content-version-stale' });
  });

  it('reads top-level RFC 7807 Problem detail, code, fields, and request_id', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            type: 'https://linearbits.com/errors/validation_error',
            title: 'Unprocessable Entity',
            status: 422,
            detail: 'display name is required',
            code: 'validation_error',
            fields: { display_name: 'required' },
            request_id: 'req-learn-422',
          }),
          { status: 422, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );

    await expect(
      platformFetchResult('/api/profiles/me', { method: 'PATCH', body: '{}' }),
    ).resolves.toEqual({
      ok: false,
      status: 422,
      error: 'display name is required',
      code: 'validation_error',
      fields: { display_name: 'required' },
      requestId: 'req-learn-422',
    });
  });

  it('cancels a retryable response body before issuing the next GET', async () => {
    const cancel = vi.fn();
    const response = new Response(new ReadableStream({ cancel }), {
      status: 503,
      headers: { 'Retry-After': '0' },
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response)
      .mockImplementationOnce(async () => {
        expect(cancel).toHaveBeenCalledTimes(1);
        return jsonResponse({ ready: true });
      });
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      platformFetchResult('/api/content/items/backtracking-checkpoint'),
    ).resolves.toEqual({
      ok: true,
      status: 200,
      data: { ready: true },
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('stops waiting out the retry backoff when the caller aborts', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('{}', { status: 503, headers: { 'Retry-After': '5' } }));
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();
    const pending = platformFetchResult('/api/content/items/slow', { signal: controller.signal });
    await new Promise((resolve) => setTimeout(resolve, 10));
    const startedAt = Date.now();
    controller.abort();

    await expect(pending).resolves.toMatchObject({ ok: false, status: 0, reason: 'aborted' });
    expect(Date.now() - startedAt).toBeLessThan(1_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('stops waiting out retry backoff when the audience changes', async () => {
    const runtime = createTestRuntime();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('{}', { status: 503, headers: { 'Retry-After': '5' } }));
    vi.stubGlobal('fetch', fetchMock);
    setPlatformFetchAudience('user:u1', { runtime });
    const pending = platformFetchResult('/api/private', {}, runtime);
    await new Promise((resolve) => setTimeout(resolve, 10));
    const startedAt = Date.now();
    setPlatformFetchAudience('user:u2', { runtime });

    await expect(pending).resolves.toMatchObject({ ok: false, reason: 'audience-changed' });
    expect(Date.now() - startedAt).toBeLessThan(1_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not replay a transient authenticated GET under a replacement session', async () => {
    const fetchMock = vi.fn().mockImplementationOnce(async () => {
      setPlatformFetchAudience('user:u2');
      return jsonResponse({ error: 'warming' }, 503);
    });
    vi.stubGlobal('fetch', fetchMock);
    setPlatformFetchAudience('user:u1');

    await expect(platformFetchResult('/api/private')).resolves.toEqual({
      ok: false,
      status: 0,
      error: 'Request audience changed',
      reason: 'audience-changed',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps explicitly anonymous GETs independent of session changes', async () => {
    let release!: (response: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            release = resolve;
          }),
      ),
    );
    setPlatformFetchAudience('user:u1');
    const publicRead = platformFetchResult<{ public: true }>('/api/public', { auth: false });

    setPlatformFetchAudience('user:u2');
    release(jsonResponse({ public: true }));

    await expect(publicRead).resolves.toEqual({
      ok: true,
      status: 200,
      data: { public: true },
    });
  });

  it.each([
    { label: 'success', response: () => jsonResponse({ saved: true }) },
    { label: 'error', response: () => jsonResponse({ error: 'forbidden' }, 403) },
  ])('fails an authenticated POST $label closed after an account switch', async ({ response }) => {
    let release!: (response: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            release = resolve;
          }),
      ),
    );
    setPlatformFetchAudience('user:u1');
    const oldAccount = platformFetchResult('/api/private', { method: 'POST', body: '{}' });

    setPlatformFetchAudience('user:u2');
    release(response());

    await expect(oldAccount).resolves.toEqual({
      ok: false,
      status: 0,
      error: 'Request audience changed',
      reason: 'audience-changed',
    });
  });

  it('accepts an authenticated POST after a same-account audience version bump', async () => {
    let release!: (response: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            release = resolve;
          }),
      ),
    );
    setPlatformFetchAudience('user:u1');
    const request = platformFetchResult<{ saved: true }>('/api/private', {
      method: 'POST',
      body: '{}',
    });

    setPlatformFetchAudience('user:u1');
    release(jsonResponse({ saved: true }));

    await expect(request).resolves.toEqual({
      ok: true,
      status: 200,
      data: { saved: true },
    });
  });

  it('rejects an in-flight POST across an ABA sign-out and re-sign-in cycle', async () => {
    let release!: (response: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            release = resolve;
          }),
      ),
    );
    setPlatformFetchAudience('user:u1');
    const request = platformFetchResult<{ saved: true }>('/api/private', {
      method: 'POST',
      body: '{}',
    });

    setPlatformFetchAudience('anon');
    setPlatformFetchAudience('user:u1');
    release(jsonResponse({ saved: true }));

    await expect(request).resolves.toEqual({
      ok: false,
      status: 0,
      error: 'Request audience changed',
      reason: 'audience-changed',
    });
  });

  it('fails a rejected authenticated POST closed after an account switch', async () => {
    let reject!: (error: Error) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((_resolve, rejectRequest) => {
            reject = rejectRequest;
          }),
      ),
    );
    setPlatformFetchAudience('user:u1');
    const oldAccount = platformFetchResult('/api/private', { method: 'POST', body: '{}' });

    setPlatformFetchAudience('user:u2');
    reject(new Error('connection closed'));

    await expect(oldAccount).resolves.toEqual({
      ok: false,
      status: 0,
      error: 'Request audience changed',
      reason: 'audience-changed',
    });
  });

  it('guards same-origin credentialed POSTs across account switches', async () => {
    let release!: (response: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            release = resolve;
          }),
      ),
    );
    setPlatformFetchAudience('user:u1');
    const oldAccount = platformFetchResult('/api/private', {
      method: 'POST',
      body: '{}',
      credentials: 'same-origin',
    });

    setPlatformFetchAudience('user:u2');
    release(jsonResponse({ saved: true }));

    await expect(oldAccount).resolves.toEqual({
      ok: false,
      status: 0,
      error: 'Request audience changed',
      reason: 'audience-changed',
    });
  });

  it('consumes the one-shot boot site-config request', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    (
      globalThis as typeof globalThis & { __linearBitsConfigFetch__?: Promise<Response> }
    ).__linearBitsConfigFetch__ = Promise.resolve(jsonResponse({ featureFlags: {} }));

    await expect(platformFetchResult('/api/config/site')).resolves.toEqual({
      ok: true,
      status: 200,
      data: { featureFlags: {} },
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(
      (globalThis as typeof globalThis & { __linearBitsConfigFetch__?: Promise<Response> })
        .__linearBitsConfigFetch__,
    ).toBeUndefined();
  });

  it('consumes the one-shot boot identity request before using fetch normally', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(null, 204));
    vi.stubGlobal('fetch', fetchMock);
    (
      globalThis as typeof globalThis & { __linearBitsAuthMeFetch__?: Promise<Response> }
    ).__linearBitsAuthMeFetch__ = Promise.resolve(
      jsonResponse({ id: 'guest-1', is_anonymous: true }),
    );

    await expect(platformFetchResult('/api/auth/me')).resolves.toEqual({
      ok: true,
      status: 200,
      data: { id: 'guest-1', is_anonymous: true },
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(
      (globalThis as typeof globalThis & { __linearBitsAuthMeFetch__?: Promise<Response> })
        .__linearBitsAuthMeFetch__,
    ).toBeUndefined();

    await expect(platformFetchResult('/api/auth/me')).resolves.toEqual({
      ok: true,
      status: 204,
      data: null,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries a failed boot identity request through the normal fetch path', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(null, 204));
    vi.stubGlobal('fetch', fetchMock);
    (
      globalThis as typeof globalThis & { __linearBitsAuthMeFetch__?: Promise<Response> }
    ).__linearBitsAuthMeFetch__ = Promise.reject(new TypeError('Failed to fetch'));

    await expect(platformFetchResult('/api/auth/me')).resolves.toEqual({
      ok: true,
      status: 204,
      data: null,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('treats a boot identity deadline as terminal', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    (
      globalThis as typeof globalThis & { __linearBitsAuthMeFetch__?: Promise<Response> }
    ).__linearBitsAuthMeFetch__ = Promise.reject(
      new DOMException('signal timed out', 'TimeoutError'),
    );

    await expect(platformFetchResult('/api/auth/me')).resolves.toEqual({
      ok: false,
      status: 0,
      error: NETWORK_ERROR_MESSAGE,
      reason: 'deadline-exceeded',
    });
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/api/auth/me'))).toBe(false);
  });

  it('retries a transient GET only once and honors the successful replay', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: 'warming' }, 503))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(platformFetchResult('/api/content/catalog', { auth: false })).resolves.toEqual({
      ok: true,
      status: 200,
      data: { ok: true },
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('platformFetchResult distinguishes a 5xx error from an empty result', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ error: 'boom' }, 500)));
    // The server's own 5xx text is for operators; learners get the shared line.
    await expect(platformFetchResult('/api/test', { auth: false })).resolves.toEqual({
      ok: false,
      status: 500,
      error: SERVER_ERROR_MESSAGE,
    });
  });

  it('platformFetchResult treats 204 as an ok empty result', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(null, 204)));
    await expect(platformFetchResult('/api/test', { auth: false })).resolves.toEqual({
      ok: true,
      status: 204,
      data: null,
    });
  });

  it('platformFetchResult returns ok data on success and ok:false on network error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ n: 1 })));
    await expect(platformFetchResult<{ n: number }>('/api/test', { auth: false })).resolves.toEqual(
      {
        ok: true,
        status: 200,
        data: { n: 1 },
      },
    );
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const r = await platformFetchResult('/api/test', { auth: false });
    expect(r.ok).toBe(false);
  });

  it('platformSyncRequest only acknowledges successful HTTP writes', async () => {
    // A 503 also makes the outage watcher ask /healthz, which is not a write.
    const writes = [jsonResponse({ error: 'unavailable' }, 503), jsonResponse({ ok: true })];
    const fetchMock = vi.fn(async (url: string) =>
      url.endsWith('/healthz') ? jsonResponse({ status: 'ok' }) : writes.shift()!,
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      platformSyncRequest('/api/progress', { method: 'PUT', body: '{}' }),
    ).resolves.toEqual({
      ok: false,
      retryable: true,
      status: 503,
      code: 'server_error',
    });
    await expect(
      platformSyncRequest('/api/progress', { method: 'PUT', body: '{}' }),
    ).resolves.toEqual({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value: { ok: true },
    });
  });

  it('omits credentials for an anonymous request (auth:false)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({}));
    vi.stubGlobal('fetch', fetchMock);
    await platformFetch('/api/test', { auth: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[1]?.credentials).toBe('omit');
  });

  it('sends credentials for an authed request (default)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({}));
    vi.stubGlobal('fetch', fetchMock);
    await platformFetch('/api/test');
    expect(fetchMock.mock.calls[0]?.[1]?.credentials).toBe('include');
  });

  it('sends credentials for POST /api/auth/guest so Set-Cookie is stored', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse({ profile_id: 'g1', profile: { id: 'g1', is_anonymous: true } }),
      );
    vi.stubGlobal('fetch', fetchMock);
    await platformFetch('/api/auth/guest', { method: 'POST' });
    expect(fetchMock.mock.calls[0]?.[1]?.credentials).toBe('include');
  });

  it('still applies the request timeout when the caller passes a signal', async () => {
    const fetchMock = vi.fn().mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true });
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const caller = new AbortController();

    const pending = platformFetchResult('/api/test', { auth: false, signal: caller.signal });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());

    const used = fetchMock.mock.calls[0]?.[1]?.signal as AbortSignal;
    expect(used).not.toBe(caller.signal);
    expect(used.aborted).toBe(false);
    caller.abort();
    expect(used.aborted).toBe(true);
    await expect(pending).resolves.toMatchObject({ ok: false, reason: 'aborted' });
  });

  it('releases the caller signal after a request completes', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({}));
    vi.stubGlobal('fetch', fetchMock);
    const caller = new AbortController();

    await platformFetch('/api/test', { auth: false, signal: caller.signal });
    const used = fetchMock.mock.calls[0]?.[1]?.signal as AbortSignal;
    caller.abort();
    expect(used.aborted).toBe(false);
  });

  it.each([
    new DOMException('The operation timed out', 'TimeoutError'),
    new TypeError('signal timed out'),
  ])('reports the platform deadline as a backend failure: %s', async (failure) => {
    const fetchMock = vi.fn().mockRejectedValue(failure);
    vi.stubGlobal('fetch', fetchMock);

    await expect(platformFetchResult('/api/content/catalog', { auth: false })).resolves.toEqual({
      ok: false,
      status: 0,
      error: NETWORK_ERROR_MESSAGE,
      reason: 'deadline-exceeded',
    });
    expect(
      fetchMock.mock.calls.filter(([url]) => String(url).includes('/api/content/catalog')),
    ).toHaveLength(1);
    expect(reportError).toHaveBeenCalledTimes(1);
    expect(reportError.mock.calls[0]?.[1]?.extra).toMatchObject({
      path: '/api/content/catalog',
      status: 0,
    });
  });

  it.each([
    {
      label: 'a caller timeout',
      callerReason: new DOMException('Caller timed out', 'TimeoutError'),
      failure: new DOMException('The operation timed out', 'TimeoutError'),
      reason: 'timed-out',
    },
    {
      label: 'Safari abort wording',
      callerReason: new DOMException('Caller stopped', 'AbortError'),
      failure: new TypeError('The user aborted a request'),
      reason: 'aborted',
    },
  ])('keeps $label quiet', async (testCase) => {
    const caller = new AbortController();
    caller.abort(testCase.callerReason);
    const fetchMock = vi.fn().mockRejectedValue(testCase.failure);
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      platformFetchResult('/api/content/catalog', { auth: false, signal: caller.signal }),
    ).resolves.toEqual({
      ok: false,
      status: 0,
      error: testCase.failure.message,
      reason: testCase.reason,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(reportError).not.toHaveBeenCalled();
  });
});

describe('platformSyncRequest keepalive', () => {
  beforeEach(() => {
    resetPlatformConfiguredCache();
    vi.restoreAllMocks();
  });

  function okFetch() {
    // A fresh Response per call: a body can be read only once.
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(jsonResponse({})));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it('keeps keepalive for a small unload flush', async () => {
    const fetchMock = okFetch();
    await platformSyncRequest('/api/progress', {
      method: 'PUT',
      body: JSON.stringify({ problems: [] }),
      keepalive: true,
    });
    expect(fetchMock.mock.calls[0]?.[1]?.keepalive).toBe(true);
  });

  it('drops keepalive once the body passes the browser 64KiB cap', async () => {
    const fetchMock = okFetch();
    // Browsers reject a keepalive request whose body exceeds 64KiB outright, so a
    // real learner's final flush would be discarded rather than sent without it.
    const body = JSON.stringify({ problems: 'x'.repeat(70_000) });
    await platformSyncRequest('/api/progress', { method: 'PUT', body, keepalive: true });
    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.keepalive).toBeFalsy();
    expect(init?.body).toBe(body);
  });

  it('measures the keepalive budget in bytes, not characters', async () => {
    const fetchMock = okFetch();
    // 40k characters, 80k bytes: keepalive would make the browser refuse it.
    const body = JSON.stringify({ notes: 'é'.repeat(40_000) });
    await platformSyncRequest('/api/progress', { method: 'PUT', body, keepalive: true });
    expect(fetchMock.mock.calls[0]?.[1]?.keepalive).toBeFalsy();
  });

  it('stashes an oversized unload flush and drops it after a successful send', async () => {
    const fetchMock = okFetch();
    const body = JSON.stringify({ problems: 'x'.repeat(70_000) });
    const { PLATFORM_STORAGE_KEYS, readText } = await import('@/lib/persistence/platformStorage');
    await platformSyncRequest('/api/progress', { method: 'PUT', body, keepalive: true });
    expect(readText(PLATFORM_STORAGE_KEYS.PENDING_UNLOAD_FLUSHES)).toBeNull();
    expect(fetchMock).toHaveBeenCalled();
  });

  it('replays a stashed unload flush only for the account that wrote it', async () => {
    localStorage.clear();
    const { PLATFORM_STORAGE_KEYS, readText } = await import('@/lib/persistence/platformStorage');
    const body = JSON.stringify({ problems: 'x'.repeat(70_000) });
    setPlatformFetchAudience('user:a');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await platformSyncRequest('/api/progress', { method: 'PUT', body, keepalive: true });
    expect(readText(PLATFORM_STORAGE_KEYS.PENDING_UNLOAD_FLUSHES)).not.toBeNull();

    // Account B signs in on this browser. Replaying A's whole progress PUT with
    // B's cookie would write A's learner state into B's account.
    setPlatformFetchAudience('user:b');
    const fetchMock = okFetch();
    await replayOversizedUnloadFlushes();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(readText(PLATFORM_STORAGE_KEYS.PENDING_UNLOAD_FLUSHES)).toBeNull();
  });

  it('drops a stashed flush that a newer acknowledged write replaced', async () => {
    localStorage.clear();
    const { PLATFORM_STORAGE_KEYS, readText } = await import('@/lib/persistence/platformStorage');
    setPlatformFetchAudience('user:a');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const path = '/api/interviews/s1?return=minimal';
    await platformSyncRequest(path, {
      method: 'PATCH',
      body: JSON.stringify({ canvas: 'x'.repeat(70_000) }),
      keepalive: true,
    });
    await platformSyncRequest('/api/progress', {
      method: 'PUT',
      body: JSON.stringify({ problems: 'y'.repeat(70_000) }),
      keepalive: true,
    });
    dropSupersededUnloadFlushes(path, (body) => 'canvas' in JSON.parse(body));
    const stashed = JSON.parse(readText(PLATFORM_STORAGE_KEYS.PENDING_UNLOAD_FLUSHES) ?? '[]');
    // Only the other path's flush is left to replay.
    expect(stashed.map((row: { path: string }) => row.path)).toEqual(['/api/progress']);
  });

  it('keeps every unsent flush when a replay fails part way', async () => {
    localStorage.clear();
    const { PLATFORM_STORAGE_KEYS, readText } = await import('@/lib/persistence/platformStorage');
    setPlatformFetchAudience('user:a');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    for (const tag of ['first', 'second']) {
      const body = JSON.stringify({ tag, problems: 'x'.repeat(70_000) });
      await platformSyncRequest('/api/progress', { method: 'PUT', body, keepalive: true });
    }

    // Still offline: the first replay fails, and the second must not be dropped.
    await replayOversizedUnloadFlushes();
    const stashed = JSON.parse(readText(PLATFORM_STORAGE_KEYS.PENDING_UNLOAD_FLUSHES) ?? '[]');
    expect(stashed).toHaveLength(2);

    const fetchMock = okFetch();
    await replayOversizedUnloadFlushes();
    const replayed = fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/api/progress'));
    expect(replayed.map(([, init]) => JSON.parse(String(init?.body)).tag)).toEqual([
      'first',
      'second',
    ]);
    expect(readText(PLATFORM_STORAGE_KEYS.PENDING_UNLOAD_FLUSHES)).toBeNull();
  });

  it('stashes the writes a forced sign-out could not send and replays them for the same account', async () => {
    localStorage.clear();
    const { PLATFORM_STORAGE_KEYS, readText } = await import('@/lib/persistence/platformStorage');
    const body = JSON.stringify({ notes: [{ id: 'two-sum', body: 'last edit' }] });
    setPlatformFetchAudience('user:a');
    // The flush before sign-out keeps failing: offline, so no row is acknowledged.
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const result = await withUnsentSyncWriteStash(() =>
      platformSyncRequest('/api/notes', { method: 'PUT', body }),
    );
    expect(result.ok).toBe(false);
    const stashed = JSON.parse(readText(PLATFORM_STORAGE_KEYS.PENDING_UNLOAD_FLUSHES) ?? '[]');
    expect(stashed).toEqual([
      expect.objectContaining({ path: '/api/notes', body, owner: 'user:a' }),
    ]);

    // Outside the stash window an ordinary small write is never stashed.
    await platformSyncRequest('/api/notes', { method: 'PUT', body: '{"notes":[]}' });
    expect(JSON.parse(readText(PLATFORM_STORAGE_KEYS.PENDING_UNLOAD_FLUSHES) ?? '[]')).toHaveLength(
      1,
    );

    // Same account signs in again with the network back: the body lands.
    setPlatformFetchAudience('anon');
    setPlatformFetchAudience('user:a');
    const fetchMock = okFetch();
    await replayOversizedUnloadFlushes();
    const replayed = fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/api/notes'));
    expect(replayed.map(([, init]) => [init?.method, init?.body])).toEqual([['PUT', body]]);
    expect(readText(PLATFORM_STORAGE_KEYS.PENDING_UNLOAD_FLUSHES)).toBeNull();
  });

  it('preserves the stash through overlapping cleanups and closes it after both finish', async () => {
    localStorage.clear();
    setPlatformFetchAudience('user:a');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    let finishFirst!: () => void;
    let finishSecond!: () => void;
    const first = withUnsentSyncWriteStash(
      () =>
        new Promise<void>((resolve) => {
          finishFirst = resolve;
        }),
    );
    const second = withUnsentSyncWriteStash(
      () =>
        new Promise<void>((resolve) => {
          finishSecond = resolve;
        }),
    );

    finishFirst();
    await first;
    const body = '{"notes":["during cleanup"]}';
    await platformSyncRequest('/api/notes', { method: 'PUT', body });
    finishSecond();
    await second;
    await platformSyncRequest('/api/notes', { method: 'PUT', body: '{"notes":[]}' });

    expect(JSON.parse(readText(PLATFORM_STORAGE_KEYS.PENDING_UNLOAD_FLUSHES) ?? '[]')).toEqual([
      expect.objectContaining({ body, owner: 'user:a' }),
    ]);
  });

  it('shares concurrent replays so each stashed write is sent once', async () => {
    localStorage.clear();
    setPlatformFetchAudience('user:a');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await withUnsentSyncWriteStash(() =>
      platformSyncRequest('/api/notes', { method: 'PUT', body: '{"notes":["unfinished"]}' }),
    );

    const fetchMock = okFetch();
    await Promise.all([replayOversizedUnloadFlushes(), replayOversizedUnloadFlushes()]);

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(readText(PLATFORM_STORAGE_KEYS.PENDING_UNLOAD_FLUSHES)).toBeNull();
  });

  it('recovers bookmarks and tags without replaying disabled personalization writes', async () => {
    localStorage.clear();
    setPlatformFetchAudience('user:a');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await withUnsentSyncWriteStash(async () => {
      for (const path of ['/api/notes', '/api/bookmarks', '/api/problem-tags']) {
        await platformSyncRequest(path, { method: 'PUT', body: '{}' });
      }
    });

    const fetchMock = okFetch();
    await replayOversizedUnloadFlushes('marks');

    expect(fetchMock.mock.calls.map(([url]) => new URL(String(url)).pathname)).toEqual([
      '/api/bookmarks',
      '/api/problem-tags',
    ]);
    expect(JSON.parse(readText(PLATFORM_STORAGE_KEYS.PENDING_UNLOAD_FLUSHES) ?? '[]')).toEqual([
      expect.objectContaining({ path: '/api/notes' }),
    ]);
  });

  it('resends the Idempotency-Key of a stashed guest import on replay', async () => {
    localStorage.clear();
    const { PLATFORM_STORAGE_KEYS, readText } = await import('@/lib/persistence/platformStorage');
    const body = JSON.stringify({ bookmarks: ['two-sum'] });
    setPlatformFetchAudience('user:a');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await withUnsentSyncWriteStash(() =>
      platformSyncRequest('/api/learning/guest-import', {
        method: 'POST',
        body,
        headers: { 'Idempotency-Key': 'import-1', 'X-Other': 'not kept' },
      }),
    );

    setPlatformFetchAudience('anon');
    setPlatformFetchAudience('user:a');
    const fetchMock = okFetch();
    await replayOversizedUnloadFlushes();
    const [[, init] = []] = fetchMock.mock.calls.filter(([url]) =>
      String(url).endsWith('/api/learning/guest-import'),
    );
    const sent = new Headers(init?.headers);
    expect(sent.get('Idempotency-Key')).toBe('import-1');
    expect(sent.get('X-Other')).toBeNull();
    expect(readText(PLATFORM_STORAGE_KEYS.PENDING_UNLOAD_FLUSHES)).toBeNull();
  });

  it('never replays a forced sign-out stash under a different account', async () => {
    localStorage.clear();
    const { PLATFORM_STORAGE_KEYS, readText } = await import('@/lib/persistence/platformStorage');
    const body = JSON.stringify({ drafts: [{ id: 'two-sum', code: 'private solution' }] });
    setPlatformFetchAudience('user:a');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await withUnsentSyncWriteStash(() =>
      platformSyncRequest('/api/drafts', { method: 'PUT', body }),
    );
    expect(readText(PLATFORM_STORAGE_KEYS.PENDING_UNLOAD_FLUSHES)).not.toBeNull();

    setPlatformFetchAudience('user:b');
    const fetchMock = okFetch();
    await replayOversizedUnloadFlushes();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(readText(PLATFORM_STORAGE_KEYS.PENDING_UNLOAD_FLUSHES)).toBeNull();
  });

  it('stashes a retried body once and keeps distinct bodies in order', async () => {
    localStorage.clear();
    const { PLATFORM_STORAGE_KEYS, readText } = await import('@/lib/persistence/platformStorage');
    setPlatformFetchAudience('user:a');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await withUnsentSyncWriteStash(async () => {
      await platformSyncRequest('/api/notes', { method: 'PUT', body: '{"notes":[1]}' });
      await platformSyncRequest('/api/notes', { method: 'PUT', body: '{"notes":[1]}' });
      await platformSyncRequest('/api/notes', { method: 'PUT', body: '{"notes":[1,2]}' });
      await platformSyncRequest('/api/progress/attempts', { method: 'POST', body: '{"a":1}' });
    });
    const stashed = JSON.parse(readText(PLATFORM_STORAGE_KEYS.PENDING_UNLOAD_FLUSHES) ?? '[]');
    expect(stashed.map((row: { path: string; body: string }) => [row.path, row.body])).toEqual([
      ['/api/notes', '{"notes":[1]}'],
      ['/api/notes', '{"notes":[1,2]}'],
      ['/api/progress/attempts', '{"a":1}'],
    ]);
  });

  it('sheds the oldest stashed flushes rather than the newest when storage is full', async () => {
    localStorage.clear();
    const { PLATFORM_STORAGE_KEYS, readText } = await import('@/lib/persistence/platformStorage');
    setPlatformFetchAudience('user:a');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const send = (tag: string) =>
      platformSyncRequest('/api/progress', {
        method: 'PUT',
        body: JSON.stringify({ tag, problems: 'x'.repeat(70_000) }),
        keepalive: true,
      });
    await send('first');
    await send('second');
    const setItem = localStorage.setItem.bind(localStorage);
    const quota = vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (value.length > 150_000) throw new DOMException('full', 'QuotaExceededError');
      setItem(key, value);
    });
    try {
      await send('third');
    } finally {
      quota.mockRestore();
    }
    const stashed = JSON.parse(readText(PLATFORM_STORAGE_KEYS.PENDING_UNLOAD_FLUSHES) ?? '[]');
    expect(stashed.map((row: { body: string }) => JSON.parse(row.body).tag)).toEqual([
      'second',
      'third',
    ]);
  });

  it('counts bytes, not characters, so multi-byte content still trips the cap', async () => {
    const fetchMock = okFetch();
    const body = JSON.stringify({ notes: '★'.repeat(30_000) });
    expect(body.length).toBeLessThan(61_440);
    await platformSyncRequest('/api/notes', { method: 'PUT', body, keepalive: true });
    expect(fetchMock.mock.calls[0]?.[1]?.keepalive).toBeFalsy();
  });

  describe('replaying the stash of oversized unload flushes', () => {
    const STASH = PLATFORM_STORAGE_KEYS.PENDING_UNLOAD_FLUSHES;

    beforeEach(() => {
      localStorage.clear();
      setPlatformFetchAudience('user:A');
    });

    afterEach(() => {
      setPlatformFetchAudience('anon');
      localStorage.clear();
    });

    /** The tab closes mid-request: the fetch never settles, so only the stash survives. */
    function unloadWithOversizedPut(path: string): void {
      vi.stubGlobal(
        'fetch',
        vi.fn(() => new Promise<Response>(() => {})),
      );
      const body = JSON.stringify({ path, payload: 'private '.repeat(10_000) });
      void platformSyncRequest(path, { method: 'PUT', body, keepalive: true });
    }

    function stashedPaths(): string[] {
      const rows = JSON.parse(readText(STASH) ?? '[]') as { path: string }[];
      return rows.map((row) => row.path);
    }

    /** A fresh Response per call: a body can only be read once. */
    function stubFetch(status = 200) {
      const fetchMock = vi.fn<typeof fetch>(async () =>
        jsonResponse(status === 200 ? {} : { error: 'down' }, status),
      );
      vi.stubGlobal('fetch', fetchMock);
      return fetchMock;
    }

    /** API requests only: a 5xx also sends a /healthz probe of its own. */
    function requestedPaths(fetchMock: ReturnType<typeof stubFetch>): string[] {
      return fetchMock.mock.calls
        .map(([url]) => new URL(String(url)).pathname)
        .filter((path) => path.startsWith('/api/'));
    }

    it("never replays another account's stash under the account that signs in next", async () => {
      unloadWithOversizedPut('/api/drafts');
      expect(stashedPaths()).toEqual(['/api/drafts']);

      setPlatformFetchAudience('user:B');
      const fetchMock = stubFetch();
      await replayOversizedUnloadFlushes();

      expect(fetchMock).not.toHaveBeenCalled();
      expect(readText(STASH)).toBeNull();
    });

    it('replays the stash for the account that wrote it, then clears it', async () => {
      unloadWithOversizedPut('/api/drafts');

      const fetchMock = stubFetch();
      await replayOversizedUnloadFlushes();

      expect(requestedPaths(fetchMock)).toEqual(['/api/drafts']);
      expect(readText(STASH)).toBeNull();
    });

    it('never replays a row that records no owner', async () => {
      // Written before owners were recorded: it cannot be tied to any account.
      localStorage.setItem(
        STASH,
        JSON.stringify([{ path: '/api/drafts', method: 'PUT', body: '{}', at: 1 }]),
      );

      const fetchMock = stubFetch();
      await replayOversizedUnloadFlushes();

      expect(fetchMock).not.toHaveBeenCalled();
      expect(readText(STASH)).toBeNull();
    });

    it('drops another account’s rows as soon as a different account signs in, sync or not', () => {
      // A Free account never turns learning sync on, so replay never runs for it.
      localStorage.setItem(
        STASH,
        JSON.stringify([
          {
            path: '/api/notes',
            method: 'PUT',
            body: '{"private":1}',
            at: Date.now(),
            owner: 'user:A',
          },
        ]),
      );

      setPlatformFetchAudience('guest:g1');
      expect(readText(STASH)).not.toBeNull();

      setPlatformFetchAudience('user:B');
      expect(readText(STASH)).toBeNull();
    });

    it('expires stashed bodies after a week even while no account signs in', () => {
      const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000 - 1;
      localStorage.setItem(
        STASH,
        JSON.stringify([
          { path: '/api/notes', method: 'PUT', body: '{"old":1}', at: weekAgo, owner: 'user:A' },
          {
            path: '/api/drafts',
            method: 'PUT',
            body: '{"new":1}',
            at: Date.now(),
            owner: 'user:A',
          },
        ]),
      );

      setPlatformFetchAudience('anon');

      expect(stashedPaths()).toEqual(['/api/drafts']);
    });

    it('ignores stash rows that are not request records', async () => {
      localStorage.setItem(STASH, JSON.stringify([null, 'x', { path: 7 }]));

      const fetchMock = stubFetch();
      await expect(replayOversizedUnloadFlushes()).resolves.toBeUndefined();

      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('stops immediately if the audience changes mid-replay so User A’s rows never fire under User B', async () => {
      for (const path of ['/api/drafts', '/api/notes']) unloadWithOversizedPut(path);
      expect(stashedPaths()).toEqual(['/api/drafts', '/api/notes']);

      const fetchMock = vi.fn<typeof fetch>(async (url) => {
        if (new URL(String(url)).pathname === '/api/drafts') {
          setPlatformFetchAudience('user:B');
        }
        return jsonResponse({});
      });
      vi.stubGlobal('fetch', fetchMock);

      await replayOversizedUnloadFlushes();

      expect(requestedPaths(fetchMock)).toEqual(['/api/drafts']);
    });

    it('keeps the failed row and every row after it when a replay fails', async () => {
      const paths = ['/api/drafts', '/api/notes', '/api/progress'];
      for (const path of paths) unloadWithOversizedPut(path);
      expect(stashedPaths()).toEqual(paths);

      const failing = stubFetch(503);
      await replayOversizedUnloadFlushes();
      // Stops at the first failure, and loses none of the rows it never reached.
      expect(requestedPaths(failing)).toEqual(['/api/drafts']);
      expect(stashedPaths()).toEqual(paths);

      // The next replay takes the whole stash up again, in the original order.
      const fetchMock = stubFetch();
      await replayOversizedUnloadFlushes();
      expect(requestedPaths(fetchMock)).toEqual(paths);
      expect(readText(STASH)).toBeNull();
    });

    it('drops a row the server rejects for good and still sends the rows behind it', async () => {
      const paths = ['/api/drafts', '/api/notes', '/api/progress'];
      for (const path of paths) unloadWithOversizedPut(path);

      // A 413 (or 400) answers the same body the same way forever: left in
      // place it blocked every later row on every sign-in.
      const fetchMock = vi.fn<typeof fetch>(async (url) =>
        new URL(String(url)).pathname === '/api/drafts'
          ? jsonResponse({ error: 'request body too large' }, 413)
          : jsonResponse({}),
      );
      vi.stubGlobal('fetch', fetchMock);
      await replayOversizedUnloadFlushes();

      expect(requestedPaths(fetchMock)).toEqual(paths);
      expect(readText(STASH)).toBeNull();
    });

    it('drops an ended interview’s board copy (409) and still sends the rows behind it', async () => {
      const paths = ['/api/interviews/s1', '/api/notes'];
      for (const path of paths) unloadWithOversizedPut(path);

      const fetchMock = vi.fn<typeof fetch>(async (url) =>
        new URL(String(url)).pathname.startsWith('/api/interviews/')
          ? jsonResponse({ error: 'interview ended' }, 409)
          : jsonResponse({}),
      );
      vi.stubGlobal('fetch', fetchMock);
      await replayOversizedUnloadFlushes();

      expect(requestedPaths(fetchMock)).toEqual(paths);
      expect(readText(STASH)).toBeNull();
    });

    describe('an interview board PATCH', () => {
      const BOARD = '/api/interviews/s1?return=minimal';
      const STASHED_AT = Date.parse('2026-10-20T10:00:00Z');

      // Inside the stash's 7-day lifetime.
      beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(Date.parse('2026-10-24T10:00:00Z'));
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      function stashBoardThenNotes(body = '{"canvas":"old"}'): void {
        localStorage.setItem(
          STASH,
          JSON.stringify([
            {
              path: BOARD,
              method: 'PATCH',
              body,
              at: STASHED_AT,
              owner: 'user:A',
            },
            {
              path: '/api/notes',
              method: 'PUT',
              body: '{"notes":[]}',
              at: STASHED_AT,
              owner: 'user:A',
            },
          ]),
        );
      }

      function stubSession(updatedAt: string | null, status = 200) {
        const fetchMock = vi.fn<typeof fetch>(async (url, init) => {
          const { pathname } = new URL(String(url));
          if (pathname === '/api/interviews/s1' && (init?.method ?? 'GET') === 'GET') {
            return status === 200
              ? jsonResponse({ id: 's1', updatedAt })
              : jsonResponse({ error: 'down' }, status);
          }
          return jsonResponse({});
        });
        vi.stubGlobal('fetch', fetchMock);
        return fetchMock;
      }

      function patches(fetchMock: ReturnType<typeof stubSession>): number {
        return fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH').length;
      }

      it('is dropped when the board was saved again after the stash, and the rest still go', async () => {
        stashBoardThenNotes();
        // The host kept working on this board from another device.
        const fetchMock = stubSession('2026-10-23T09:00:00Z');
        await replayOversizedUnloadFlushes();

        expect(patches(fetchMock)).toBe(0);
        expect(requestedPaths(fetchMock)).toEqual(['/api/interviews/s1', '/api/notes']);
        expect(readText(STASH)).toBeNull();
      });

      it('is replayed when nothing has written the board since the stash', async () => {
        stashBoardThenNotes();
        const currentVersion = '2026-10-20T09:59:58.123456Z';
        const fetchMock = stubSession(currentVersion);
        await replayOversizedUnloadFlushes();

        expect(patches(fetchMock)).toBe(1);
        const sent = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
        expect(JSON.parse(String(sent?.[1]?.body))).toEqual({
          canvas: 'old',
          expectedUpdatedAt: currentVersion,
        });
        expect(readText(STASH)).toBeNull();
      });

      it('reuses the original version of a versioned patch without fetching the full board', async () => {
        const body = JSON.stringify({ canvas: 'old', expectedUpdatedAt: '2026-10-20T09:59:58Z' });
        stashBoardThenNotes(body);
        const fetchMock = vi.fn<typeof fetch>(async (_url, init) =>
          init?.method === 'PATCH'
            ? jsonResponse({ error: 'version changed' }, 409)
            : jsonResponse({}),
        );
        vi.stubGlobal('fetch', fetchMock);

        await replayOversizedUnloadFlushes();

        expect(fetchMock.mock.calls.map(([, init]) => init?.method)).toEqual(['PATCH', 'PUT']);
        expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(body);
        expect(readText(STASH)).toBeNull();
      });

      it('is dropped when the session no longer exists, and the rest still go', async () => {
        stashBoardThenNotes();
        const fetchMock = stubSession(null, 404);
        await replayOversizedUnloadFlushes();

        expect(patches(fetchMock)).toBe(0);
        expect(requestedPaths(fetchMock)).toEqual(['/api/interviews/s1', '/api/notes']);
        expect(readText(STASH)).toBeNull();
      });

      it('stays stashed while the session cannot be read', async () => {
        stashBoardThenNotes();
        const fetchMock = stubSession(null, 503);
        await replayOversizedUnloadFlushes();

        expect(patches(fetchMock)).toBe(0);
        expect(stashedPaths()).toEqual([BOARD, '/api/notes']);
      });
    });

    it('keeps the stash when the session is dead, so the owner can replay after signing in', async () => {
      const paths = ['/api/drafts', '/api/notes'];
      for (const path of paths) unloadWithOversizedPut(path);

      const fetchMock = stubFetch(401);
      await replayOversizedUnloadFlushes();

      expect(requestedPaths(fetchMock)).toEqual(['/api/drafts']);
      expect(stashedPaths()).toEqual(paths);
    });
  });
});

describe('platformFetchResult error reporting', () => {
  beforeEach(() => {
    resetPlatformConfiguredCache();
    vi.restoreAllMocks();
    reportError.mockClear();
    resetCrashReporterForTests();
  });

  it('reports a 5xx with the path and status but never the response body', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ error: 'db down' }, 503)));

    await platformFetchResult('/api/learning/progress', { method: 'POST', body: '{"notes":"x"}' });

    expect(reportError).toHaveBeenCalledTimes(1);
    const [error, context] = reportError.mock.calls[0] ?? [];
    expect((error as Error).message).toMatch(/503/);
    expect(context?.where).toBe('platform-fetch');
    expect(context?.extra).toMatchObject({ path: '/api/learning/progress', status: 503 });
    expect(context?.extra).not.toHaveProperty('detail');
    expect(JSON.stringify(reportError.mock.calls[0])).not.toContain('db down');
    expect(JSON.stringify(reportError.mock.calls[0])).not.toContain('notes');
  });

  it('never sends request query data in outage telemetry', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ error: 'db down' }, 500)));

    await platformFetchResult(
      '/api/admin/memory-rooms/room-1/annotations?reason=private-audit-reason',
      { method: 'DELETE' },
    );

    expect(reportError).toHaveBeenCalledTimes(1);
    const [error, context] = reportError.mock.calls[0] ?? [];
    expect((error as Error).message).toBe(
      'Platform request failed (500): DELETE /api/admin/memory-rooms/room-1/annotations',
    );
    expect(context?.extra?.path).toBe('/api/admin/memory-rooms/room-1/annotations');
    expect(JSON.stringify(reportError.mock.calls[0])).not.toContain('private-audit-reason');
  });

  it('stays quiet for client errors, which are expected control flow', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ error: 'nope' }, 401)));
    await platformFetchResult('/api/me', { auth: false });
    expect(reportError).not.toHaveBeenCalled();
  });

  it('reports a plain-text 404 as the 404 it is, without a retry or a report', async () => {
    // Go's default mux answers an unrouted path with `404 page not found`, not
    // JSON. Parsing that used to throw *inside* the try, so a route the backend
    // had simply not deployed yet surfaced as "network failure", replayed the
    // GET, and filed a crash report against a backend that was answering fine.
    vi.stubGlobal('navigator', { onLine: true });
    const fetchMock = vi.fn().mockImplementation(
      () =>
        new Response('404 page not found\n', {
          status: 404,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await platformFetchResult('/api/memory-room-annotations');

    expect(res).toEqual({ ok: false, status: 404, error: 'Request failed (404)' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(reportError).not.toHaveBeenCalled();
  });

  it('keeps the token cost and balance on a payment refusal', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse({ error: 'insufficient tokens', cost: 4, balance: 1 }, 402),
        ),
    );

    const res = await platformFetchResult('/api/learning/tokens/spend', {
      method: 'POST',
      body: '{}',
    });

    expect(res).toEqual({
      ok: false,
      status: 402,
      error: 'insufficient tokens',
      details: { cost: 4, balance: 1 },
    });
  });

  it('stays quiet while the browser reports itself offline', async () => {
    // Every request fails when the learner is on a train; that is not an
    // incident and would drown real backend failures.
    vi.stubGlobal('navigator', { onLine: false });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await platformFetchResult('/api/me', { auth: false });
    expect(reportError).not.toHaveBeenCalled();
  });

  it('keeps an ambiguous client transport failure out of outage telemetry', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await platformFetchResult('/api/me', { auth: false });
    expect(reportError).not.toHaveBeenCalled();
  });

  it('keeps a burst of failed boot requests out of outage telemetry', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await platformFetchResult('/api/auth/providers', { auth: false });
    await platformFetchResult('/api/config/site');
    await platformFetchResult('/api/auth/me');

    expect(reportError).not.toHaveBeenCalled();
  });

  it('also posts the failure to the first-party crash beacon', async () => {
    // No build configures a Sentry DSN, so the beacon is the only live sink.
    resetCrashReporterForTests('https://errors.test/report');
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: 'db down' }, 503));
    vi.stubGlobal('fetch', fetchMock);

    await platformFetchResult('/api/learning/progress', { method: 'POST', body: '{}' });

    const beaconCall = fetchMock.mock.calls.find(([url]) => url === 'https://errors.test/report');
    expect(beaconCall).toBeDefined();
    expect(String(beaconCall?.[1]?.body)).toContain('platform-fetch');
    resetCrashReporterForTests();
  });
});

describe('platformFetchResult session-expiry signal', () => {
  beforeEach(() => {
    resetPlatformConfiguredCache();
    resetSessionSignalForTests();
    vi.restoreAllMocks();
  });

  it.each(['include', 'same-origin'] as const)(
    'publishes a 401 with %s credentials',
    async (credentials) => {
      const heard = vi.fn();
      subscribeSessionUnauthorized(heard);
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({}, 401)));

      await platformFetchResult('/api/learning/progress', {
        method: 'POST',
        body: '{}',
        credentials,
      });

      expect(heard).toHaveBeenCalledWith('/api/learning/progress');
    },
  );

  it('uses include credentials by default for session signaling', async () => {
    const heard = vi.fn();
    subscribeSessionUnauthorized(heard);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({}, 401)));

    await platformFetchResult('/api/learning/progress', { method: 'POST', body: '{}' });

    expect(heard).toHaveBeenCalledWith('/api/learning/progress');
  });

  it('stays silent for an explicitly anonymous request', async () => {
    // `auth: false` never sends the cookie, so its 401 says nothing about the
    // session — publishing it would log out every guest reading public data.
    const heard = vi.fn();
    subscribeSessionUnauthorized(heard);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({}, 401)));

    await platformFetchResult('/api/auth/providers', { auth: false });

    expect(heard).not.toHaveBeenCalled();
  });

  it('stays silent for other failures', async () => {
    const heard = vi.fn();
    subscribeSessionUnauthorized(heard);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({}, 403)));

    await platformFetchResult('/api/learning/progress', { method: 'POST', body: '{}' });

    expect(heard).not.toHaveBeenCalled();
  });

  it('signals an account suspension on a protected request without re-signaling /me', async () => {
    const heard = vi.fn();
    subscribeSessionUnauthorized(heard);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ error: 'account suspended' }, 403)),
    );

    await platformFetchResult('/api/learning/progress', { method: 'POST', body: '{}' });
    await platformFetchResult('/api/auth/me');

    expect(heard).toHaveBeenCalledTimes(1);
    expect(heard).toHaveBeenCalledWith('/api/learning/progress');
  });
});

describe('platformFetchResult request deadline', () => {
  /** A fetch that answers after `ms`, or rejects with the signal's reason when aborted first. */
  function fetchAnsweringAfter(ms: number) {
    return vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((resolve, reject) => {
          const timer = setTimeout(() => resolve(jsonResponse({ ok: true })), ms);
          init?.signal?.addEventListener(
            'abort',
            () => {
              clearTimeout(timer);
              reject(init.signal?.reason);
            },
            { once: true },
          );
        }),
    );
  }

  beforeEach(() => {
    resetPlatformConfiguredCache();
    setPlatformFetchAudience('anon');
    reportError.mockClear();
    resetBackendStatus(currentAppRuntime());
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('ends a request at the shared 15 s deadline by default', async () => {
    vi.stubGlobal('fetch', fetchAnsweringAfter(20_000));
    const pending = platformFetchResult('/api/learning/guest-import', {
      method: 'POST',
      body: '{}',
    });
    await vi.advanceTimersByTimeAsync(15_000);
    await expect(pending).resolves.toMatchObject({
      ok: false,
      status: 0,
      reason: 'deadline-exceeded',
    });
  });

  it('lets a route the API gives a longer budget outlast the shared deadline', async () => {
    const fetchMock = fetchAnsweringAfter(40_000);
    vi.stubGlobal('fetch', fetchMock);
    const pending = platformFetchResult('/api/learning/guest-import', {
      method: 'POST',
      body: '{}',
      timeoutMs: 65_000,
    });
    let settled = false;
    void pending.then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(15_000);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(25_000);
    await expect(pending).resolves.toEqual({ ok: true, status: 200, data: { ok: true } });
    // The option is the client's; it never reaches fetch.
    const init = fetchMock.mock.calls[0]?.[1] as Record<string, unknown> | undefined;
    expect(init && 'timeoutMs' in init).toBe(false);
  });

  it('still ends a longer-budget request at its own deadline', async () => {
    vi.stubGlobal('fetch', fetchAnsweringAfter(90_000));
    const pending = platformFetchResult('/api/profiles/me/export', { timeoutMs: 80_000 });
    await vi.advanceTimersByTimeAsync(80_000);
    await expect(pending).resolves.toMatchObject({
      ok: false,
      status: 0,
      reason: 'deadline-exceeded',
    });
  });

  it('carries the longer budget through sync and auth requests', async () => {
    vi.stubGlobal('fetch', fetchAnsweringAfter(30_000));
    const sync = platformSyncRequest('/api/learning/guest-import', {
      method: 'POST',
      body: '{}',
      timeoutMs: 65_000,
    });
    const auth = platformAuthRequest('/api/profiles/me/delete', {
      method: 'POST',
      body: '{}',
      timeoutMs: 80_000,
    });
    await vi.advanceTimersByTimeAsync(30_000);
    await expect(sync).resolves.toMatchObject({ ok: true, code: 'synced' });
    await expect(auth).resolves.toEqual({ ok: true, data: { ok: true } });
  });

  it('does not share an in-flight read across different deadlines', async () => {
    const fetchMock = fetchAnsweringAfter(1_000);
    vi.stubGlobal('fetch', fetchMock);
    const short = platformFetchResult('/api/profiles/me/export');
    const long = platformFetchResult('/api/profiles/me/export', { timeoutMs: 80_000 });
    await vi.advanceTimersByTimeAsync(1_000);
    await Promise.all([short, long]);
    const exports = fetchMock.mock.calls.filter(([url]) => url.endsWith('/api/profiles/me/export'));
    expect(exports).toHaveLength(2);
  });
});
