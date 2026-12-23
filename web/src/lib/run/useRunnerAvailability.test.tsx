/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { resetRunnerStatusProbe } from './runnerStatus';
import { useRunnableLang, useRunnerAvailability } from './useRunnerAvailability';

function stubFetch(status: number, body: unknown) {
  const fetchMock = vi.fn(() =>
    Promise.resolve({ status, json: () => Promise.resolve(body) } as unknown as Response),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('useRunnerAvailability', () => {
  beforeEach(() => {
    resetRunnerStatusProbe();
    vi.stubEnv('VITE_PISTON_URL', '/__runner/api/v2');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    resetRunnerStatusProbe();
  });

  it('reports the deployment answer for a sandboxed language', async () => {
    stubFetch(503, { configured: false, status: 'missing-url' });
    const { result } = renderHook(() => useRunnerAvailability('go'));
    expect(result.current, 'must start unknown so the build-time gate stays in charge').toBe(
      'unknown',
    );
    await waitFor(() => expect(result.current).toBe('unavailable'));
  });

  it('never asks for JavaScript, which runs in a Worker', async () => {
    const fetchMock = stubFetch(200, { configured: true });
    const { result } = renderHook(() => useRunnerAvailability('javascript'));
    await waitFor(() => expect(fetchMock).not.toHaveBeenCalled());
    expect(result.current).toBe('unknown');
  });

  it('never asks for a language the build-time gate already refuses', async () => {
    // No Piston URL means the engine is already null, so the deployment's
    // answer could not change the outcome — the request would be pure waste.
    vi.stubEnv('VITE_PISTON_URL', '');
    const fetchMock = stubFetch(200, { configured: true });
    const { result } = renderHook(() => useRunnerAvailability('go'));
    await waitFor(() => expect(fetchMock).not.toHaveBeenCalled());
    expect(result.current).toBe('unknown');
  });

  it('returns unknown instead of a stale unavailable status while re-probing', async () => {
    stubFetch(503, { configured: false, status: 'missing-url' });
    const first = renderHook(() => useRunnerAvailability('go'));
    await waitFor(() => expect(first.result.current).toBe('unavailable'));
    first.unmount();

    resetRunnerStatusProbe();
    let resolveNext!: (value: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolveNext = resolve;
          }),
      ),
    );
    const second = renderHook(() => useRunnerAvailability('go'));
    expect(second.result.current).toBe('unknown');
    resolveNext({
      status: 200,
      json: () => Promise.resolve({ configured: true, status: 'ok' }),
    } as unknown as Response);
    await waitFor(() => expect(second.result.current).toBe('available'));
    second.unmount();
  });

  it('ignores an in-flight probe response after resetRunnerStatusProbe', async () => {
    let resolveStale!: (value: Response) => void;
    let callCount = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(() => {
        callCount += 1;
        if (callCount === 1) {
          return new Promise<Response>((resolve) => {
            resolveStale = resolve;
          });
        }
        return Promise.resolve({
          status: 200,
          json: () => Promise.resolve({ configured: true, status: 'ok' }),
        } as unknown as Response);
      }),
    );

    const { probeRunnerStatus } = await import('./runnerStatus');
    const stalePromise = probeRunnerStatus();
    resetRunnerStatusProbe();
    const freshPromise = probeRunnerStatus();
    expect(await freshPromise).toBe('available');

    resolveStale({
      status: 503,
      json: () => Promise.resolve({ configured: false, status: 'missing-url' }),
    } as unknown as Response);
    await stalePromise;

    expect(await probeRunnerStatus()).toBe('available');
  });
});

describe('useRunnableLang', () => {
  beforeEach(() => {
    resetRunnerStatusProbe();
    vi.stubEnv('VITE_PISTON_URL', '/__runner/api/v2');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    resetRunnerStatusProbe();
  });

  it('keeps a compiled language runnable until the probe proves the deployment has no runner', async () => {
    stubFetch(503, { configured: false, status: 'missing-url' });
    const { result } = renderHook(() => useRunnableLang('go'));
    expect(result.current.runnable).toBe(true);
    await waitFor(() => expect(result.current.runnable).toBe(false));
    expect(result.current.disabledReason).toContain('Code execution for Go is unavailable here');
  });

  it('leaves JavaScript runnable when the sandbox is missing', async () => {
    stubFetch(503, { configured: false, status: 'missing-url' });
    const { result } = renderHook(() => useRunnableLang('javascript'));
    await waitFor(() => expect(result.current.runnable).toBe(true));
    expect(result.current.disabledReason).not.toContain('unavailable here');
  });

  it('keeps a compiled language runnable when the proxy reports configured', async () => {
    stubFetch(200, { configured: true, status: 'ok' });
    const { result } = renderHook(() => useRunnableLang('go'));
    await waitFor(() => expect(result.current.runnable).toBe(true));
    expect(result.current.disabledReason).not.toContain('unavailable here');
  });
});
