/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { noteCheckoutReturn, takeFreshCatalogAfterCheckout } from './catalogFreshness';
import { pullContentCatalog } from './contentApi';
import { resetPlatformConfiguredCache, setPlatformFetchAudience } from './platformClient';

describe('catalog freshness after a Stripe return', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    takeFreshCatalogAfterCheckout();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('asks for one fresh pull after a checkout or portal return', () => {
    noteCheckoutReturn('?billing=success&session_id=cs_test_1');
    expect(takeFreshCatalogAfterCheckout()).toBe(true);
    expect(takeFreshCatalogAfterCheckout()).toBe(false);

    noteCheckoutReturn('?billing=portal');
    expect(takeFreshCatalogAfterCheckout()).toBe(true);
  });

  it('ignores a cancelled checkout and ordinary loads', () => {
    noteCheckoutReturn('?billing=cancel');
    noteCheckoutReturn('?tab=billing');
    noteCheckoutReturn('');
    expect(takeFreshCatalogAfterCheckout()).toBe(false);
  });

  it('survives the full navigation that carries the learner on to the catalog', async () => {
    noteCheckoutReturn('?billing=success');
    vi.resetModules();
    const reloaded = await import('./catalogFreshness');
    expect(reloaded.takeFreshCatalogAfterCheckout()).toBe(true);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('expires once the pre-checkout copy could no longer be served', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-01T12:00:00Z'));
    noteCheckoutReturn('?billing=success');
    vi.setSystemTime(new Date('2026-11-01T12:11:00Z'));
    expect(takeFreshCatalogAfterCheckout()).toBe(false);
  });

  it('makes the first catalog pull after the return skip the browser cache', async () => {
    resetPlatformConfiguredCache();
    setPlatformFetchAudience('checkout-return');
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } }),
    );
    vi.stubGlobal('fetch', fetchMock);

    noteCheckoutReturn('?billing=success');
    await expect(pullContentCatalog()).resolves.toMatchObject({ ok: true });
    await expect(pullContentCatalog()).resolves.toMatchObject({ ok: true });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]![1]?.cache).toBe('no-cache');
    expect(fetchMock.mock.calls[1]![1]?.cache).not.toBe('no-cache');
  });
});
