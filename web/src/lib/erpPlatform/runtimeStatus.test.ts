import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchErpRuntimeState } from './runtimeStatus';

function respond(status: number, body: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchErpRuntimeState', () => {
  it('reads a mounted, enabled runtime as running', async () => {
    respond(200, { enabled: true, mounted: true, moduleCount: 54 });
    await expect(fetchErpRuntimeState()).resolves.toEqual({ state: 'running' });
  });

  it('tells a switched-off runtime from one that never mounted', async () => {
    respond(200, { enabled: false, mounted: true });
    await expect(fetchErpRuntimeState()).resolves.toEqual({
      state: 'offline',
      reason: 'disabled',
    });
    respond(200, { enabled: true, mounted: false });
    await expect(fetchErpRuntimeState()).resolves.toEqual({
      state: 'offline',
      reason: 'not-mounted',
    });
  });

  it('treats a missing bridge, a gated runtime and no answer as offline', async () => {
    for (const status of [404, 503]) {
      respond(status, { error: 'nope' });
      await expect(fetchErpRuntimeState()).resolves.toEqual({
        state: 'offline',
        reason: 'not-mounted',
      });
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    await expect(fetchErpRuntimeState()).resolves.toEqual({
      state: 'offline',
      reason: 'not-mounted',
    });
  });

  it('keeps the console on an inconclusive failure', async () => {
    respond(500, { error: 'boom' });
    await expect(fetchErpRuntimeState()).resolves.toEqual({ state: 'running' });
  });
});
