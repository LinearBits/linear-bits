import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';

vi.mock('@linearbits/shared', () => ({ apiServerHttpBase: () => 'https://linearbits.com' }));

const health = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });

describe('Games platform health', () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it('uses the proxied Pad API health response without a second request', async () => {
    const fetch = vi.fn().mockResolvedValue(health({ arcade: true }));
    vi.stubGlobal('fetch', fetch);
    const { isPlatformConfigured } = await import('./platformClient');

    expect(await isPlatformConfigured(createTestRuntime())).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith('https://linearbits.com/api/healthz');
  });

  it('falls back to the direct Pad API health route', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(health({ ok: true, release: 'test' }))
      .mockResolvedValueOnce(health({ arcade: true }));
    vi.stubGlobal('fetch', fetch);
    const { isPlatformConfigured } = await import('./platformClient');

    expect(await isPlatformConfigured(createTestRuntime())).toBe(true);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      'https://linearbits.com/api/healthz',
      'https://linearbits.com/healthz',
    ]);
  });

  it('respects an explicit disabled arcade response', async () => {
    const fetch = vi.fn().mockResolvedValue(health({ arcade: false }));
    vi.stubGlobal('fetch', fetch);
    const { isPlatformConfigured } = await import('./platformClient');

    expect(await isPlatformConfigured(createTestRuntime())).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
