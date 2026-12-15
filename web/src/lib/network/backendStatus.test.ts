/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@linearbits/shared/api';
import {
  backendHealthProbePath,
  getBackendStatus,
  observeApiFetches,
  probeBackend,
  reportBackendFailure,
  reportBackendReachable,
  resetBackendStatus,
  subscribeBackendStatus,
} from './backendStatus';

function stubHealthz(ok: boolean) {
  const fetchMock = vi.fn(async () =>
    ok ? new Response('{"ok":true}', { status: 200 }) : new Response('', { status: 503 }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function stubDeadNetwork() {
  const fetchMock = vi.fn(async () => {
    throw new TypeError('Failed to fetch');
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('backendStatus', () => {
  beforeEach(() => {
    resetBackendStatus();
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
  });

  afterEach(() => {
    resetBackendStatus();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('probes /api/healthz when the API is same-origin with the page', async () => {
    vi.stubEnv('VITE_API_SERVER_URL', 'https://linearbits.com');
    vi.stubGlobal('location', {
      hostname: 'linearbits.com',
      protocol: 'https:',
      origin: 'https://linearbits.com',
    });
    expect(backendHealthProbePath()).toBe('/api/healthz');
    const fetchMock = stubHealthz(true);
    await expect(probeBackend()).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/healthz'),
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('starts healthy and treats a 4xx as proof the server is up', () => {
    expect(getBackendStatus().health).toBe('ok');
    reportBackendFailure('/api/learning/progress', 404);
    expect(getBackendStatus().health).toBe('ok');
  });

  it('treats a 501 as a feature switched off, not an outage', () => {
    const fetchMock = stubDeadNetwork();
    reportBackendFailure('/api/employer/messages', 501);
    expect(getBackendStatus()).toMatchObject({ health: 'ok', checking: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not call an outage on one failure the health probe disproves', async () => {
    const fetchMock = stubHealthz(true);
    reportBackendFailure('/api/learning/progress', 0);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await vi.waitFor(() => expect(getBackendStatus().health).toBe('ok'));
  });

  it('marks the backend down when the probe fails too', async () => {
    stubDeadNetwork();
    reportBackendFailure('/api/learning/progress', 0);
    await vi.waitFor(() => expect(getBackendStatus().health).toBe('down'));
    expect(getBackendStatus().failedProbes).toBe(1);
    expect(getBackendStatus().since).toBeGreaterThan(0);
    expect(getBackendStatus().lastError).toEqual({ path: '/api/learning/progress', status: 0 });
  });

  it('treats a 5xx as an outage and a later good response as recovery', async () => {
    stubDeadNetwork();
    reportBackendFailure('/api/learning/progress', 502);
    await vi.waitFor(() => expect(getBackendStatus().health).toBe('down'));

    reportBackendReachable();
    expect(getBackendStatus().health).toBe('ok');
    expect(getBackendStatus().failedProbes).toBe(0);
    expect(getBackendStatus().since).toBe(0);
  });

  it('keeps a success that lands while the confirming probe is still failing', async () => {
    let failProbe!: () => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((_resolve, reject) => {
            failProbe = () => reject(new TypeError('Failed to fetch'));
          }),
      ),
    );
    reportBackendFailure('/api/learning/progress', 0);
    expect(getBackendStatus().checking).toBe(true);

    reportBackendReachable();
    failProbe();
    await vi.waitFor(() => expect(getBackendStatus().checking).toBe(false));
    await Promise.resolve();
    expect(getBackendStatus().health).toBe('ok');
    expect(getBackendStatus().failedProbes).toBe(0);
  });

  it('clears itself when a retry probe succeeds', async () => {
    stubDeadNetwork();
    reportBackendFailure('/api/learning/progress', 0);
    await vi.waitFor(() => expect(getBackendStatus().health).toBe('down'));

    stubHealthz(true);
    await expect(probeBackend()).resolves.toBe(true);
    expect(getBackendStatus().health).toBe('ok');
  });

  it('blames the connection, not the server, when the browser is offline', () => {
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    const fetchMock = stubHealthz(true);
    reportBackendFailure('/api/learning/progress', 0);
    expect(getBackendStatus().health).toBe('offline');
    // No point probing a server we cannot reach at all.
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('notifies subscribers on every transition', async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeBackendStatus(listener);
    stubDeadNetwork();
    reportBackendFailure('/api/learning/progress', 0);
    await vi.waitFor(() => expect(getBackendStatus().health).toBe('down'));
    expect(listener).toHaveBeenCalled();

    listener.mockClear();
    unsubscribe();
    reportBackendReachable();
    expect(listener).not.toHaveBeenCalled();
  });

  it('backs off further on each failed probe, up to the 30s ceiling', async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = stubHealthz(false);
      reportBackendFailure('/api/learning/progress', 0);
      // `vi.waitFor` advances fake timers itself, which would skip the very
      // backoff being measured — drain microtasks instead.
      await vi.advanceTimersByTimeAsync(0);
      expect(getBackendStatus().health).toBe('down');
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // 3s, 6s, 12s, 24s, then a flat 30s — the ceiling, not the last rung.
      for (const [step, delay] of [3_000, 6_000, 12_000, 24_000, 30_000, 30_000].entries()) {
        await vi.advanceTimersByTimeAsync(delay - 1);
        expect(fetchMock).toHaveBeenCalledTimes(step + 1);
        await vi.advanceTimersByTimeAsync(1);
        expect(fetchMock).toHaveBeenCalledTimes(step + 2);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops polling a hidden tab and re-checks when it comes back', async () => {
    vi.useFakeTimers();
    try {
      Object.defineProperty(document, 'visibilityState', {
        value: 'hidden',
        configurable: true,
      });
      const fetchMock = stubHealthz(false);
      reportBackendFailure('/api/learning/progress', 0);
      await vi.advanceTimersByTimeAsync(0);
      expect(getBackendStatus().health).toBe('down');

      await vi.advanceTimersByTimeAsync(120_000);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      Object.defineProperty(document, 'visibilityState', {
        value: 'visible',
        configurable: true,
      });
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(0);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      Object.defineProperty(document, 'visibilityState', {
        value: 'visible',
        configurable: true,
      });
      vi.useRealTimers();
    }
  });

  it('shares one in-flight probe instead of stampeding a struggling backend', async () => {
    const fetchMock = stubHealthz(false);
    const first = probeBackend();
    const second = probeBackend();
    expect(first).toBe(second);
    await first;
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  describe('observing direct API fetches', () => {
    function observe(handler: (url: string) => Promise<Response>) {
      const fetchMock = vi.fn(async (input: RequestInfo | URL) =>
        handler(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url),
      );
      vi.stubGlobal('fetch', fetchMock);
      observeApiFetches();
      return fetchMock;
    }

    it('turns a failing direct API call into a confirmed outage', async () => {
      observe(async () => new Response('', { status: 502 }));
      const res = await fetch(apiUrl('/api/jobs/search'));
      expect(res.status).toBe(502);
      await vi.waitFor(() => expect(getBackendStatus().health).toBe('down'));
      expect(getBackendStatus().lastError?.path).toBe('/api/jobs/search');
    });

    it('passes rejections through and ignores a caller abort', async () => {
      observe(async () => {
        throw new DOMException('aborted', 'AbortError');
      });
      await expect(fetch(apiUrl('/api/resumes'))).rejects.toThrow('aborted');
      await Promise.resolve();
      expect(getBackendStatus()).toMatchObject({ health: 'ok', checking: false });
    });

    it('leaves requests to other hosts alone', async () => {
      const fetchMock = observe(async () => new Response('', { status: 500 }));
      await fetch('https://cdn.example.com/api/thing');
      await Promise.resolve();
      expect(getBackendStatus()).toMatchObject({ health: 'ok', checking: false });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('wraps fetch only once', () => {
      observe(async () => new Response('{}', { status: 200 }));
      const wrapped = globalThis.fetch;
      observeApiFetches();
      expect(globalThis.fetch).toBe(wrapped);
    });
  });
});
