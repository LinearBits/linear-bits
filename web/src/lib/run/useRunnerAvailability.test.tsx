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
