/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Breadcrumb, ErrorEvent } from '@sentry/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';

const init = vi.fn();
const captureException = vi.fn();
const setTag = vi.fn();
const setContext = vi.fn();
const withScope = vi.fn((run: (scope: unknown) => void) => run({ setTag, setContext }));

vi.mock('@sentry/react', () => ({ init, captureException, withScope }));

/** The DSN is read once at module scope, so each case needs a fresh module. */
async function loadModule(dsn: string | undefined) {
  vi.resetModules();
  if (dsn === undefined) vi.stubEnv('VITE_SENTRY_DSN', '');
  else vi.stubEnv('VITE_SENTRY_DSN', dsn);
  return import('./reportError');
}

let runtime: AppRuntime;

beforeEach(() => {
  runtime = createTestRuntime();
  init.mockClear();
  captureException.mockClear();
  setTag.mockClear();
  setContext.mockClear();
  withScope.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
  window.dispatchEvent(new Event('linearbits:first-party-sink-reset'));
});

describe('error monitoring without a DSN', () => {
  it('accepts a valid DSN when Array.prototype.at is unavailable', async () => {
    const observability = await loadModule(undefined);
    const descriptor = Object.getOwnPropertyDescriptor(Array.prototype, 'at');
    Object.defineProperty(Array.prototype, 'at', { configurable: true, value: undefined });
    let valid: string | null = null;
    try {
      valid = observability.validBrowserSentryDsn('https://key@sentry.example/42');
    } finally {
      if (descriptor) Object.defineProperty(Array.prototype, 'at', descriptor);
      else delete (Array.prototype as unknown as Record<string, unknown>).at;
    }

    expect(valid).toBe('https://key@sentry.example/42');
  });

  it('never loads or initialises the SDK', async () => {
    const observability = await loadModule(undefined);
    expect(observability.isErrorMonitoringEnabled()).toBe(false);

    observability.initErrorMonitoring(undefined, runtime);
    observability.reportError(new Error('boom'), undefined, runtime);
    await Promise.resolve();
    await Promise.resolve();

    expect(init).not.toHaveBeenCalled();
    expect(captureException).not.toHaveBeenCalled();
  });

  it('fails closed for malformed or insecure browser DSNs', async () => {
    for (const dsn of [
      'http://key@errors.example/42',
      'https://errors.example/42',
      'https://key@errors.example/project',
    ]) {
      const observability = await loadModule(dsn);
      expect(observability.isErrorMonitoringEnabled()).toBe(false);
      observability.initErrorMonitoring(undefined, runtime);
    }
    await Promise.resolve();
    expect(init).not.toHaveBeenCalled();
  });
});

describe('error monitoring with a DSN', () => {
  it('stamps release and Railway environment from build metadata, with PII off', async () => {
    vi.stubEnv('VITE_BUILD_ID', 'deadbee');
    vi.stubEnv('VITE_RAILWAY_ENVIRONMENT_NAME', ' development ');
    const observability = await loadModule('https://key@sentry.example/42');
    observability.initErrorMonitoring(undefined, runtime);
    await vi.waitFor(() => expect(init).toHaveBeenCalledTimes(1));

    expect(init.mock.calls[0]?.[0]).toMatchObject({
      dsn: 'https://key@sentry.example/42',
      release: 'deadbee',
      environment: 'development',
      sendDefaultPii: false,
      tracesSampleRate: 0,
    });
  });

  it('falls back to the Vite mode when Railway build metadata is absent', async () => {
    vi.stubEnv('VITE_RAILWAY_ENVIRONMENT_NAME', '');
    const observability = await loadModule('https://key@sentry.example/42');
    observability.initErrorMonitoring(undefined, runtime);
    await vi.waitFor(() => expect(init).toHaveBeenCalledTimes(1));

    expect(init.mock.calls[0]?.[0]).toMatchObject({ environment: import.meta.env.MODE });
  });

  it('reports a production build without Railway metadata as unknown, never production', async () => {
    // A mis-built image must not blend into the real production environment.
    vi.stubEnv('VITE_RAILWAY_ENVIRONMENT_NAME', '');
    vi.stubEnv('PROD', true);
    const observability = await loadModule('https://key@sentry.example/42');
    observability.initErrorMonitoring(undefined, runtime);
    await vi.waitFor(() => expect(init).toHaveBeenCalledTimes(1));

    expect(init.mock.calls[0]?.[0]).toMatchObject({ environment: 'unknown' });
  });

  it('flushes crashes raised before the SDK chunk arrived', async () => {
    const observability = await loadModule('https://key@sentry.example/42');
    // A boot crash fires before the dynamic import resolves; dropping it would
    // lose exactly the report worth having.
    observability.reportError(new Error('boot failed'), { where: 'boot-boundary' }, runtime);
    expect(captureException).not.toHaveBeenCalled();

    await vi.waitFor(() => expect(captureException).toHaveBeenCalledTimes(1));
    expect((captureException.mock.calls[0]?.[0] as Error).message).toBe('boot failed');
    expect(setTag).toHaveBeenCalledWith('where', 'boot-boundary');
  });

  it('holds the SDK back until the deferred moment', async () => {
    const observability = await loadModule('https://key@sentry.example/42');
    let start = () => {};
    observability.initErrorMonitoring((load) => (start = load), runtime);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(init).not.toHaveBeenCalled();
    start();
    await vi.waitFor(() => expect(init).toHaveBeenCalledTimes(1));
    observability.resetErrorMonitoringForTests(runtime);
  });

  it('loads the SDK at once for an uncaught error raised before then', async () => {
    const observability = await loadModule('https://key@sentry.example/42');
    observability.initErrorMonitoring(() => {}, runtime);
    const crash = () => Object.assign(new Event('error'), { error: new Error('early crash') });
    window.dispatchEvent(crash());
    await vi.waitFor(() => expect(captureException).toHaveBeenCalledTimes(1));
    expect((captureException.mock.calls[0]?.[0] as Error).message).toBe('early crash');
    expect(setTag).toHaveBeenCalledWith('where', 'error');
    window.dispatchEvent(crash());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(captureException).toHaveBeenCalledTimes(1);
    observability.resetErrorMonitoringForTests(runtime);
  });

  it('retries a failed SDK load on the next report and flushes the backlog', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    init.mockImplementationOnce(() => {
      throw new Error('chunk failed');
    });
    const observability = await loadModule('https://key@sentry.example/42');
    observability.reportError(new Error('first'), undefined, runtime);
    await vi.waitFor(() => expect(consoleError).toHaveBeenCalledTimes(1));
    expect(captureException).not.toHaveBeenCalled();

    observability.reportError(new Error('second'), undefined, runtime);
    await vi.waitFor(() => expect(captureException).toHaveBeenCalledTimes(2));
    expect(captureException.mock.calls.map(([error]) => (error as Error).message)).toEqual([
      'first',
      'second',
    ]);
    consoleError.mockRestore();
  });

  it('stops retrying the SDK load after a few failures', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    init.mockImplementation(() => {
      throw new Error('chunk failed');
    });
    try {
      const observability = await loadModule('https://key@sentry.example/42');
      for (let i = 0; i < 6; i += 1) {
        observability.reportError(new Error(`report ${i}`), undefined, runtime);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      expect(init).toHaveBeenCalledTimes(3);
    } finally {
      init.mockReset();
      consoleError.mockRestore();
    }
  });

  it('wraps a non-Error throw so the report still has a message', async () => {
    const observability = await loadModule('https://key@sentry.example/42');
    observability.reportError('plain string failure', undefined, runtime);
    await vi.waitFor(() => expect(captureException).toHaveBeenCalledTimes(1));
    expect((captureException.mock.calls[0]?.[0] as Error).message).toBe('plain string failure');
  });

  it('drops exact external browser noise before capture', async () => {
    const observability = await loadModule('https://key@sentry.example/42');
    const external = new Error("Cannot read properties of undefined (reading 'at')");
    external.stack =
      `${external.message}\n` +
      '    at https://static.cloudflareinsights.com/beacon.min.js/v123:1:234';

    observability.reportError(external, undefined, runtime);
    await vi.waitFor(() => expect(init).toHaveBeenCalledTimes(1));
    expect(captureException).not.toHaveBeenCalled();
  });
});

describe('PII scrubbing', () => {
  it('redacts exception, tag, and context values before capture', async () => {
    const observability = await loadModule('https://key@sentry.example/42');
    observability.reportError(
      new Error('request for learner@example.com used session_9f2b7c41aa8e4d0fb6c3e5a7d1904f22'),
      {
        where: 'platform-fetch',
        tags: { panel: 'node:9f2b7c41aa8e4d0fb6c3e5a7d1904f22' },
        extra: {
          path: '/api/interview/invite/secret?token=session_9f2b7c41aa8e4d0fb6c3e5a7d1904f22',
          detail: 'owner learner@example.com',
        },
      },
      runtime,
    );
    await vi.waitFor(() => expect(captureException).toHaveBeenCalledTimes(1));

    expect((captureException.mock.calls[0]?.[0] as Error).message).toBe(
      'request for [email] used [token]',
    );
    expect(setTag).toHaveBeenCalledWith('panel', 'node:[token]');
    expect(setContext).toHaveBeenCalledWith('detail', {
      path: '/api/interview/invite/secret',
      detail: 'owner [email]',
    });
  });

  it('drops request bodies, auth headers, cookies and query strings', async () => {
    const observability = await loadModule('https://key@sentry.example/42');
    const event = {
      request: {
        url: 'https://app.example/learn/dojo?room=8F2A11&token=secret',
        headers: { Authorization: 'Bearer secret', Cookie: 'session_token=abc' },
        cookies: { session_token: 'abc' },
        query_string: 'token=secret',
        data: { email: 'learner@example.com' },
      },
      user: { id: 'user-1', ip_address: '203.0.113.9' },
    } as unknown as ErrorEvent;

    const scrubbed = observability.scrubEvent(event);

    expect(scrubbed.request?.headers).toBeUndefined();
    expect(scrubbed.request?.cookies).toBeUndefined();
    expect(scrubbed.request?.data).toBeUndefined();
    expect(scrubbed.request?.query_string).toBeUndefined();
    expect(scrubbed.request?.url).toBe('https://app.example/learn/dojo');
    expect(scrubbed.user).toBeUndefined();
  });

  it('redacts opaque identifiers embedded in request paths', async () => {
    const observability = await loadModule('https://key@sentry.example/42');
    const event = {
      request: {
        url: 'https://app.example/share/session_9f2b7c41aa8e4d0fb6c3e5a7d1904f22?view=1',
      },
    } as unknown as ErrorEvent;

    const scrubbed = observability.scrubEvent(event);

    expect(scrubbed.request?.url).toBe('https://app.example/share/[token]');
  });

  it('redacts opaque path identifiers from stack frames without dropping short chunk hashes', async () => {
    const observability = await loadModule('https://key@sentry.example/42');
    const stack = observability.scrubTelemetryStack(
      'Error: boom\n    at open (https://app.example/share/session_9f2b7c41aa8e4d0fb6c3e5a7d1904f22/assets/app-a1b2c3d4.js?room=secret:12:4)',
    );

    expect(stack).toContain('/share/[token]/assets/app-a1b2c3d4.js');
    expect(stack).not.toContain('9f2b7c41aa8e4d0fb6c3e5a7d1904f22');
    expect(stack).not.toContain('room=secret');
  });

  it('redacts opaque identifiers from structured stack-frame paths', async () => {
    const observability = await loadModule('https://key@sentry.example/42');
    const event = {
      exception: {
        values: [
          {
            stacktrace: {
              frames: [
                {
                  filename:
                    'https://app.example/share/session_9f2b7c41aa8e4d0fb6c3e5a7d1904f22/assets/app-a1b2c3d4.js?x=1',
                  abs_path:
                    'https://cdn.example/user_9f2b7c41aa8e4d0fb6c3e5a7d1904f22/app-a1b2c3d4.js#frame',
                },
              ],
            },
          },
        ],
      },
    } as unknown as ErrorEvent;

    const scrubbed = observability.scrubEvent(event);
    const frame = scrubbed.exception?.values?.[0]?.stacktrace?.frames?.[0];
    expect(frame?.filename).toBe('https://app.example/share/[token]/assets/app-a1b2c3d4.js');
    expect(frame?.abs_path).toBe('https://cdn.example/[token]/app-a1b2c3d4.js');
  });

  it('drops console breadcrumbs and scrubs urls on the rest', async () => {
    const observability = await loadModule('https://key@sentry.example/42');
    // Console breadcrumbs replay every logged argument, which here routinely
    // means whole API payloads.
    expect(
      observability.scrubBreadcrumb({
        category: 'console',
        message: 'progress payload',
      } as Breadcrumb),
    ).toBeNull();

    const fetchCrumb = observability.scrubBreadcrumb({
      category: 'fetch',
      data: {
        url: 'https://api.example/api/learning/progress?token=secret',
        body: '{"notes":"private"}',
        status_code: 500,
      },
    } as Breadcrumb);

    expect(fetchCrumb?.data?.url).toBe('https://api.example/api/learning/progress');
    expect(fetchCrumb?.data?.body).toBeUndefined();
    expect(fetchCrumb?.data?.status_code).toBe(500);

    const navigationCrumb = observability.scrubBreadcrumb({
      category: 'navigation',
      data: {
        from: '/interview?candidate=private-name',
        to: '/learn/memory-rooms?reason=private-audit-reason',
      },
    } as Breadcrumb);

    expect(String(navigationCrumb?.data?.from)).toMatch(/\/interview$/);
    expect(String(navigationCrumb?.data?.to)).toMatch(/\/learn\/memory-rooms$/);
    expect(JSON.stringify(navigationCrumb?.data)).not.toContain('private');
  });

  it('redacts non-console breadcrumb messages', async () => {
    const observability = await loadModule('https://key@sentry.example/42');
    const crumb = observability.scrubBreadcrumb({
      category: 'navigation',
      message:
        'opened /memory-rooms?reason=private-audit for learner@example.com using session_9f2b7c41aa8e4d0fb6c3e5a7d1904f22',
    } as Breadcrumb);

    expect(crumb?.message).toBe('opened /memory-rooms for [email] using [token]');
  });
});

describe('prepareErrorEvent stale chunks', () => {
  const key = '__linearPadStaleChunkReloadScheduled';
  const page: Record<string, unknown> = {};
  beforeEach(() => {
    delete page[key];
    vi.stubGlobal('window', page);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const staleEvent = (): ErrorEvent =>
    ({
      exception: {
        values: [
          {
            type: 'Error',
            value: 'Unable to preload CSS for https://linearbits.com/assets/theme-Dl8tOgeD.css',
          },
        ],
      },
    }) as ErrorEvent;

  it('drops a stale-chunk event once this page has scheduled its reload', async () => {
    const { prepareErrorEvent } = await loadModule(undefined);
    page[key] = true;
    expect(prepareErrorEvent(staleEvent())).toBeNull();
  });

  it('keeps a stale-chunk event that recovery did not take', async () => {
    const { prepareErrorEvent } = await loadModule(undefined);
    expect(prepareErrorEvent(staleEvent())).not.toBeNull();
  });

  it('keeps an unrelated error while a reload is pending', async () => {
    const { prepareErrorEvent } = await loadModule(undefined);
    page[key] = true;
    const event = { exception: { values: [{ type: 'TypeError', value: 'x is undefined' }] } };
    expect(prepareErrorEvent(event as ErrorEvent)).not.toBeNull();
  });
});

describe('prepareErrorEvent page budget', () => {
  const event = (value: string): ErrorEvent =>
    ({ exception: { values: [{ type: 'TypeError', value }] } }) as ErrorEvent;

  it('reports each distinct failure once per page', async () => {
    const { prepareErrorEvent } = await loadModule(undefined);
    expect(prepareErrorEvent(event('a is undefined'), runtime)).not.toBeNull();
    expect(prepareErrorEvent(event('a is undefined'), runtime)).toBeNull();
    expect(prepareErrorEvent(event('b is undefined'), runtime)).not.toBeNull();
  });

  it('stops at the page budget however many distinct failures follow', async () => {
    const { prepareErrorEvent } = await loadModule(undefined);
    const sent = Array.from({ length: 25 }, (_, i) =>
      prepareErrorEvent(event(`e${i}`), runtime),
    ).filter(Boolean);
    expect(sent).toHaveLength(10);
  });

  it('does not spend budget on filtered noise', async () => {
    const { prepareErrorEvent } = await loadModule(undefined);
    for (let i = 0; i < 20; i++) {
      prepareErrorEvent(
        {
          exception: { values: [{ type: 'Error', value: 'ResizeObserver loop limit exceeded' }] },
        } as ErrorEvent,
        runtime,
      );
    }
    expect(prepareErrorEvent(event('real failure'), runtime)).not.toBeNull();
  });
});

it('reports handled errors to the first-party sink without a Sentry DSN', async () => {
  const observability = await loadModule(undefined);
  const ownSink = vi.fn();
  observability.setFirstPartyErrorSink(ownSink);
  const failure = new Error('handled failure');
  observability.reportError(failure, { where: 'api-client' });
  expect(ownSink).toHaveBeenCalledWith(failure, { where: 'api-client' });
  expect(captureException).not.toHaveBeenCalled();
});
