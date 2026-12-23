// @vitest-environment happy-dom

import { act, cleanup, render, screen } from '@testing-library/react';
import { StrictMode, useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';

const mocks = vi.hoisted(() => {
  const makeCatalog = (title: string) => ({
    courses: [],
    topics: [],
    items: [{ id: title.toLowerCase(), title }],
    requiredItems: [],
    firstItemId: title.toLowerCase(),
    getItem: () => undefined,
    getTopic: () => undefined,
    breadcrumb: () => ({}),
    adjacent: () => ({ total: 0 }),
    curriculumAdjacent: () => ({ total: 0 }),
  });
  return {
    apiCatalog: makeCatalog('API item'),
    staticCatalog: makeCatalog('Offline item'),
    enrichedCatalog: makeCatalog('Enriched item'),
    staticModuleLoads: 0,
    pullContentCatalog: vi.fn(),
    pullContentBrowse: vi.fn(),
    pullContentPatterns: vi.fn(),
    catalogFromApi: vi.fn(),
    clearContentBodyCaches: vi.fn(),
    loadEnrichedFallbackCatalog: vi.fn(),
    reportCrash: vi.fn(),
    idleCallback: null as (() => void) | null,
    memoryRoomEvents: [] as string[],
    backendHealth: 'ok' as 'ok' | 'offline' | 'down',
    // Mirrors the real module: currentFallbackCatalog() returns the enriched
    // build once loadEnrichedFallbackCatalog has resolved.
    currentFallback: null as ReturnType<typeof makeCatalog> | null,
    viewer: {
      loading: false,
      configured: true,
      isAnonymous: undefined as boolean | undefined,
      profile: null as {
        id: string;
        plan_id?: string;
        subscription_status?: string;
      } | null,
    },
    entitlements: null as null | {
      loading: boolean;
      me: { plan_id?: string; content?: Record<string, boolean> } | null;
      fullCatalog?: object | null;
      meError: boolean;
      effectivePlanId: string;
      subscriptionStatus: string;
      isAdmin: boolean;
      can: (feature: string) => boolean;
    },
    siteConfig: {
      freeAccess: { enabled: false, itemIds: [] as string[], guestTasteCount: 1 },
    },
  };
});

vi.mock('@/platform/api/contentApi', () => ({
  pullContentCatalog: mocks.pullContentCatalog,
  pullContentBrowse: mocks.pullContentBrowse,
  pullContentPatterns: mocks.pullContentPatterns,
}));
vi.mock('@/content/catalogFromApiCore', () => ({ catalogFromApi: mocks.catalogFromApi }));
vi.mock('@/platform/api/contentBodyCache', () => ({
  clearContentBodyCaches: mocks.clearContentBodyCaches,
  setContentBodyCacheAudience: vi.fn(),
  setContentProblemAccessAudience: vi.fn(),
}));
vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({
    loading: mocks.viewer.loading,
    configured: mocks.viewer.configured,
    isAnonymous: mocks.viewer.isAnonymous,
    profile: mocks.viewer.profile,
  }),
}));
vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => ({ config: mocks.siteConfig }),
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => mocks.entitlements,
}));
vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash: mocks.reportCrash }));
vi.mock('@/lib/network/useBackendStatus', () => ({
  useBackendStatus: () => ({ health: mocks.backendHealth }),
}));
vi.mock('./runtimeFallbackCatalog', () => {
  mocks.staticModuleLoads += 1;
  return {
    runtimeFallbackCatalog: vi.fn(() => mocks.staticCatalog),
    currentFallbackCatalog: () => mocks.currentFallback ?? mocks.staticCatalog,
    loadEnrichedFallbackCatalog: mocks.loadEnrichedFallbackCatalog,
  };
});
vi.mock('@/content/courseGrouping', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/content/courseGrouping')>()),
  liveCourseGroups: () => [],
}));
vi.mock('@/content/taxonomyLive', () => ({
  setLiveTaxonomy: vi.fn(),
}));
vi.mock('@/content/patternsLive', () => ({ setLivePatterns: vi.fn() }));

import { Code2Icon } from 'lucide-react';
import {
  getLiveCatalog,
  resetLiveCatalogForTests,
  useCatalog,
  useLiveCatalog,
} from '@/content/catalogLive';
import { problemIconFor } from '@/content/problemIcon';
import { PACK_PROBLEM_META } from '@/lib/_generated/packProblemMeta';
import {
  memoryRoomCacheAudience,
  subscribeMemoryRoomCacheInvalidation,
} from '@/platform/api/memoryRoomsApi';
import { setContentProblemAccessAudience } from '@/platform/api/contentBodyCache';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { CatalogProvider } from './CatalogProvider';
import { setLiveTaxonomy } from '@/content/taxonomyLive';

function CatalogProbe() {
  const { catalog, loading, source } = useCatalog();
  return (
    <div>{`${source}:${loading ? 'loading' : 'ready'}:${catalog.items[0]?.title ?? 'empty'}`}</div>
  );
}

/** Subscribes like AppTabStrip — must not be notified during CatalogProvider render. */
function LiveCatalogSubscriber() {
  useLiveCatalog();
  return <div>subscriber</div>;
}

function MountedMemoryRoomView() {
  const runtime = useAppRuntime();
  const [invalidations, setInvalidations] = useState(0);
  useEffect(
    () =>
      subscribeMemoryRoomCacheInvalidation(() => {
        mocks.memoryRoomEvents.push('notify');
        setInvalidations((value) => value + 1);
      }),
    [],
  );
  mocks.memoryRoomEvents.push(`render:${invalidations}:${memoryRoomCacheAudience(runtime)}`);
  return (
    <div data-testid="mounted-memory-room-view">
      {invalidations}:{memoryRoomCacheAudience(runtime)}
    </div>
  );
}

describe('CatalogProvider bootstrap', () => {
  beforeEach(() => {
    mocks.idleCallback = null;
    mocks.memoryRoomEvents = [];
    mocks.backendHealth = 'ok';
    vi.stubGlobal(
      'requestIdleCallback',
      vi.fn((callback: () => void) => {
        mocks.idleCallback = callback;
        return 1;
      }),
    );
    vi.stubGlobal('cancelIdleCallback', vi.fn());
    resetLiveCatalogForTests();
    mocks.viewer.loading = false;
    mocks.viewer.configured = true;
    mocks.viewer.isAnonymous = undefined;
    mocks.viewer.profile = null;
    mocks.entitlements = null;
    mocks.siteConfig.freeAccess = { enabled: false, itemIds: [], guestTasteCount: 1 };
    mocks.clearContentBodyCaches.mockReset();
    mocks.reportCrash.mockReset();
    mocks.pullContentCatalog.mockReset().mockResolvedValue({ ok: true, status: 200, data: [] });
    mocks.pullContentBrowse
      .mockReset()
      .mockResolvedValue({ ok: false, status: 0, error: 'offline' });
    mocks.pullContentPatterns
      .mockReset()
      .mockResolvedValue({ ok: false, status: 0, error: 'offline' });
    mocks.catalogFromApi.mockReset().mockReturnValue(mocks.apiCatalog);
    // Pending forever by default so existing expectations see the sync seed;
    // swap-specific tests resolve it explicitly.
    mocks.currentFallback = null;
    mocks.loadEnrichedFallbackCatalog.mockReset().mockImplementation(() => new Promise(() => {}));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    cleanup();
    resetLiveCatalogForTests();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('does not notify live-catalog subscribers while CatalogProvider renders', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <>
        <LiveCatalogSubscriber />
        <CatalogProvider>
          <CatalogProbe />
        </CatalogProvider>
      </>,
    );

    const messages = errorSpy.mock.calls.flat().map(String).join('\n');
    expect(messages).not.toMatch(/Cannot update a component/);
    expect(screen.getByText('subscriber')).toBeTruthy();
    expect(screen.getByText('static:loading:Offline item')).toBeTruthy();
  });

  it('masks a mounted Memory Room during render and invalidates it after commit', () => {
    mocks.viewer.profile = {
      id: 'user-1',
      plan_id: 'pro',
      subscription_status: 'active',
    };
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const testRuntime = createTestRuntime();
    const rendered = render(
      <RuntimeProvider runtime={testRuntime}>
        <CatalogProvider>
          <MountedMemoryRoomView />
        </CatalogProvider>
      </RuntimeProvider>,
    );

    expect(screen.getByTestId('mounted-memory-room-view').textContent).toContain('0:');
    mocks.memoryRoomEvents = [];
    mocks.viewer.profile = {
      id: 'user-1',
      plan_id: 'free',
      subscription_status: 'none',
    };
    rendered.rerender(
      <RuntimeProvider runtime={testRuntime}>
        <CatalogProvider>
          <MountedMemoryRoomView />
        </CatalogProvider>
      </RuntimeProvider>,
    );

    const view = screen.getByTestId('mounted-memory-room-view');
    expect(view.textContent).toContain('1:');
    expect(view.textContent).toContain('free');
    expect(mocks.memoryRoomEvents[0]).toMatch(/^render:/);
    expect(mocks.memoryRoomEvents).toContain('notify');
    const messages = errorSpy.mock.calls.flat().map(String).join('\n');
    expect(messages).not.toMatch(/Cannot update a component while rendering a different component/);
  });

  it('upgrades to the live catalog in the background without a status banner', async () => {
    const loadsBeforeRender = mocks.staticModuleLoads;
    render(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );

    expect(screen.getByText('static:loading:Offline item')).toBeTruthy();
    expect(screen.queryByText('Offline content')).toBeNull();
    expect(screen.queryByText('Connecting…')).toBeNull();
    expect(await screen.findByText('api:ready:API item')).toBeTruthy();
    expect(mocks.staticModuleLoads).toBe(loadsBeforeRender);
  });

  it('coalesces rapid cross-tab catalog broadcasts into one refresh', async () => {
    render(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );
    expect(await screen.findByText('api:ready:API item')).toBeTruthy();
    mocks.pullContentCatalog.mockClear();

    const { CATALOG_BROADCAST_CHANNEL, CATALOG_BROADCAST_SOURCE } =
      await import('@linearbits/shared/catalogSync');
    const channel = new BroadcastChannel(CATALOG_BROADCAST_CHANNEL);
    vi.useFakeTimers();
    try {
      channel.postMessage({ type: 'content-changed', source: CATALOG_BROADCAST_SOURCE });
      channel.postMessage({ type: 'content-changed', source: CATALOG_BROADCAST_SOURCE });
      channel.postMessage({ type: 'content-changed', source: CATALOG_BROADCAST_SOURCE });
      expect(mocks.pullContentCatalog).not.toHaveBeenCalled();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(300);
      });
      expect(mocks.pullContentCatalog).toHaveBeenCalledTimes(1);
    } finally {
      channel.close();
      vi.useRealTimers();
    }
  });

  it('does not discard a live catalog when billing entitlements hydrate for the same viewer', async () => {
    mocks.viewer.profile = { id: 'user-1', plan_id: 'pro', subscription_status: 'active' };
    mocks.entitlements = {
      loading: true,
      me: null,
      meError: false,
      effectivePlanId: '',
      subscriptionStatus: '',
      isAdmin: false,
      can: () => false,
    };
    const rendered = render(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );
    expect(await screen.findByText('api:ready:API item')).toBeTruthy();
    mocks.pullContentCatalog.mockClear();
    mocks.clearContentBodyCaches.mockClear();

    mocks.entitlements = {
      loading: false,
      me: { plan_id: 'pro' },
      meError: false,
      effectivePlanId: 'pro',
      subscriptionStatus: 'active',
      isAdmin: false,
      can: (feature) => feature === 'premium_content',
    };
    rendered.rerender(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );

    expect(screen.getByText('api:ready:API item')).toBeTruthy();
    expect(mocks.clearContentBodyCaches).not.toHaveBeenCalled();
    expect(mocks.pullContentCatalog).not.toHaveBeenCalled();
  });

  it('pulls once for a guest whose free-plan features arrive with the price list', async () => {
    mocks.viewer.isAnonymous = true;
    const guest = {
      loading: false,
      me: null,
      meError: false,
      effectivePlanId: 'free',
      subscriptionStatus: 'none',
      isAdmin: false,
    };
    mocks.entitlements = { ...guest, fullCatalog: null, can: () => false };
    const tree = () => (
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>
    );
    const rendered = render(tree());
    expect(await screen.findByText('api:ready:API item')).toBeTruthy();

    mocks.entitlements = { ...guest, fullCatalog: { plans: [] }, can: () => true };
    rendered.rerender(tree());

    expect(screen.getByText('api:ready:API item')).toBeTruthy();
    expect(mocks.pullContentCatalog).toHaveBeenCalledOnce();
    expect(mocks.clearContentBodyCaches).not.toHaveBeenCalled();
    expect(vi.mocked(setContentProblemAccessAudience).mock.lastCall?.[1]).toEqual(
      expect.objectContaining({ clear: false }),
    );
  });

  it('does not drop lesson bodies when billing recovers for a plan the profile already held', async () => {
    mocks.viewer.profile = { id: 'user-1', plan_id: 'pro', subscription_status: 'active' };
    mocks.entitlements = {
      loading: false,
      me: null,
      meError: true,
      effectivePlanId: 'free',
      subscriptionStatus: 'none',
      isAdmin: false,
      can: () => false,
    };
    const rendered = render(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );
    expect(await screen.findByText('api:ready:API item')).toBeTruthy();
    mocks.pullContentCatalog.mockClear();
    mocks.clearContentBodyCaches.mockClear();

    mocks.entitlements = {
      loading: false,
      me: { plan_id: 'pro' },
      meError: false,
      effectivePlanId: 'pro',
      subscriptionStatus: 'active',
      isAdmin: false,
      can: (feature) =>
        feature === 'premium_content' ||
        feature === 'problem_scenes' ||
        feature === 'extra_solutions',
    };
    rendered.rerender(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );

    expect(screen.getByText('api:ready:API item')).toBeTruthy();
    expect(mocks.clearContentBodyCaches).not.toHaveBeenCalled();
    expect(mocks.pullContentCatalog).not.toHaveBeenCalled();
  });

  it('keeps the live catalog when a content grant lands after entitlements hydrate', async () => {
    mocks.viewer.profile = { id: 'user-1', plan_id: 'free', subscription_status: 'none' };
    mocks.entitlements = {
      loading: false,
      me: { plan_id: 'free', content: {} },
      meError: false,
      effectivePlanId: 'free',
      subscriptionStatus: 'none',
      isAdmin: false,
      can: () => false,
    };
    const rendered = render(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );
    expect(await screen.findByText('api:ready:API item')).toBeTruthy();
    // The first pull may use the browser's short-lived cached catalog.
    expect(mocks.pullContentCatalog).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ fresh: false }),
    );
    mocks.clearContentBodyCaches.mockClear();
    mocks.pullContentCatalog.mockClear();

    mocks.entitlements = {
      loading: false,
      me: { plan_id: 'free', content: { 'problem:two-sum-sorted': true } },
      meError: false,
      effectivePlanId: 'free',
      subscriptionStatus: 'none',
      isAdmin: false,
      can: () => false,
    };
    rendered.rerender(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );

    expect(screen.queryByText('static:loading:Offline item')).toBeNull();
    expect(screen.getByText(/api:(loading|ready):API item/)).toBeTruthy();
    expect(mocks.clearContentBodyCaches).toHaveBeenCalledTimes(1);
    // The re-pull after the grant must not be answered by that cached copy.
    expect(mocks.pullContentCatalog).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ fresh: true }),
    );
    expect(await screen.findByText('api:ready:API item')).toBeTruthy();
  });

  it('drops the per-viewer body caches when the viewer identity changes', async () => {
    const { rerender } = render(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );
    expect(await screen.findByText('api:ready:API item')).toBeTruthy();
    expect(mocks.clearContentBodyCaches).not.toHaveBeenCalled();

    // In-place sign-in: cached guest-stripped bodies must not be served to
    // the account that just signed in.
    mocks.viewer.profile = { id: 'user-1' };
    rerender(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );

    expect(mocks.clearContentBodyCaches).toHaveBeenCalledTimes(1);
  });

  it('drops a Pro-painted API catalog before refreshing a downgraded viewer', async () => {
    mocks.viewer.profile = {
      id: 'user-1',
      plan_id: 'pro',
      subscription_status: 'active',
    };
    const rendered = render(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );
    expect(await screen.findByText('api:ready:API item')).toBeTruthy();

    let resolveDowngrade!: (value: { ok: false; status: 0; error: string }) => void;
    mocks.pullContentCatalog.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveDowngrade = resolve;
        }),
    );
    mocks.catalogFromApi.mockReturnValueOnce(null);
    mocks.viewer.profile = {
      id: 'user-1',
      plan_id: 'free',
      subscription_status: 'none',
    };
    rendered.rerender(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );

    // The prior API snapshot was painted for Pro. Never expose it during the
    // refresh window, and never restore it when the refresh is offline.
    expect(screen.getByText('static:loading:Offline item')).toBeTruthy();
    await act(async () => {
      resolveDowngrade({ ok: false, status: 0, error: 'offline after downgrade' });
    });
    expect(await screen.findByText('static:ready:Offline item')).toBeTruthy();
    expect(mocks.clearContentBodyCaches).toHaveBeenCalledTimes(1);
  });

  it('invalidates an API catalog when the curated free set is published', async () => {
    const rendered = render(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );
    expect(await screen.findByText('api:ready:API item')).toBeTruthy();

    mocks.pullContentCatalog.mockImplementationOnce(() => new Promise(() => {}));
    mocks.siteConfig.freeAccess = {
      enabled: true,
      itemIds: ['two-sum'],
      guestTasteCount: 1,
    };
    rendered.rerender(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );

    expect(screen.getByText('static:loading:Offline item')).toBeTruthy();
  });

  it('discards a catalog request for an obsolete free set while the backend is offline', async () => {
    let resolveObsolete!: (value: { ok: true; status: number; data: { id: string }[] }) => void;
    mocks.pullContentCatalog.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveObsolete = resolve;
        }),
    );
    const runtime = createTestRuntime();
    const tree = (
      <RuntimeProvider runtime={runtime}>
        <CatalogProvider>
          <CatalogProbe />
        </CatalogProvider>
      </RuntimeProvider>
    );
    const rendered = render(tree);
    expect(mocks.pullContentCatalog).toHaveBeenCalledOnce();

    mocks.backendHealth = 'offline';
    mocks.siteConfig.freeAccess = { enabled: true, itemIds: ['two-sum'], guestTasteCount: 1 };
    rendered.rerender(
      <RuntimeProvider runtime={runtime}>
        <CatalogProvider>
          <CatalogProbe />
        </CatalogProvider>
      </RuntimeProvider>,
    );
    await act(async () => resolveObsolete({ ok: true, status: 200, data: [{ id: 'course' }] }));

    expect(screen.getByText('static:loading:Offline item')).toBeTruthy();
    expect(getLiveCatalog(runtime)).toBe(mocks.staticCatalog);
    expect(mocks.pullContentCatalog).toHaveBeenCalledOnce();
  });

  it('loads the public problem fallback without waiting for the browser to go idle', async () => {
    const previousUrl = window.location.href;
    window.history.replaceState(null, '', '/learn/problems/two-sum');
    mocks.backendHealth = 'offline';
    mocks.loadEnrichedFallbackCatalog.mockResolvedValue(mocks.enrichedCatalog);
    try {
      render(
        <CatalogProvider>
          <CatalogProbe />
        </CatalogProvider>,
      );

      expect(await screen.findByText('static:loading:Enriched item')).toBeTruthy();
      expect(mocks.idleCallback).toBeNull();
    } finally {
      window.history.replaceState(null, '', previousUrl);
    }
  });

  it('settles catalog loading when the backend health check reports down', async () => {
    mocks.backendHealth = 'down';
    mocks.loadEnrichedFallbackCatalog.mockResolvedValue(mocks.enrichedCatalog);
    render(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );

    expect(await screen.findByText('static:ready:Enriched item')).toBeTruthy();
    expect(mocks.pullContentCatalog).not.toHaveBeenCalled();
  });

  it('keeps exposing the offline catalog after a live bootstrap failure', async () => {
    mocks.pullContentCatalog.mockResolvedValueOnce({
      ok: false,
      status: 0,
      error: 'network down',
    });
    mocks.catalogFromApi.mockReturnValueOnce(null);
    const loadsBeforeRender = mocks.staticModuleLoads;
    const { container } = render(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );
    const content = container.querySelector('.catalog-content');

    expect(await screen.findByText('static:ready:Offline item')).toBeTruthy();
    expect(container.querySelector('.catalog-content')).toBe(content);
    expect(container.querySelector('.catalog-status-banner')?.classList.contains('absolute')).toBe(
      true,
    );
    expect(container.querySelector('.catalog-status-banner')?.parentElement?.className).toContain(
      'pt-[29px]',
    );
    expect(screen.queryByText('Offline content')).toBeNull();
    expect(screen.getByRole('button', { name: 'Retry' }).className).toContain('min-h-6');
    expect(mocks.staticModuleLoads).toBe(loadsBeforeRender);
  });

  it('bootstraps headlessly without the layout wrapper or a status banner', async () => {
    mocks.pullContentCatalog.mockResolvedValueOnce({
      ok: false,
      status: 0,
      error: 'network down',
    });
    mocks.catalogFromApi.mockReturnValueOnce(null);
    const { container } = render(
      <CatalogProvider headless>
        <CatalogProbe />
      </CatalogProvider>,
    );

    expect(await screen.findByText('static:ready:Offline item')).toBeTruthy();
    expect(container.firstElementChild?.textContent).toBe('static:ready:Offline item');
    expect(container.querySelector('.catalog-content')).toBeNull();
    expect(container.querySelector('.catalog-status-banner')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
  });

  it('keeps a course-pack problem’s tags, summary and icon on the live API catalog', async () => {
    const { catalogFromApi } = await vi.importActual<typeof import('@/content/catalogFromApiCore')>(
      '@/content/catalogFromApiCore',
    );
    // A pack problem whose icon comes from its tags alone, not its title.
    const pack = Object.values(PACK_PROBLEM_META).find(
      (meta) =>
        problemIconFor({ title: meta.title, tags: [] }) === Code2Icon &&
        problemIconFor(meta) !== Code2Icon,
    );
    if (!pack) throw new Error('expected an installed pack problem with a tag-derived icon');
    mocks.catalogFromApi.mockImplementation(catalogFromApi);
    mocks.pullContentCatalog.mockResolvedValue({
      ok: true,
      status: 200,
      data: [
        {
          id: 'pack-course',
          title: 'Pack course',
          topics: [
            {
              id: 'pack-topic',
              title: 'Pack topic',
              items: [{ id: pack.id, kind: 'problem', title: pack.title }],
            },
          ],
        },
      ],
    });
    const runtime = createTestRuntime();
    render(
      <RuntimeProvider runtime={runtime}>
        <CatalogProvider>
          <CatalogProbe />
        </CatalogProvider>
      </RuntimeProvider>,
    );

    expect(await screen.findByText(`api:ready:${pack.title}`)).toBeTruthy();
    const item = getLiveCatalog(runtime).getItem(pack.id);
    expect(item?.tags).toEqual(expect.arrayContaining(pack.tags));
    expect(item?.summary).toBe(pack.summary);
    expect(item && problemIconFor(item)).toBe(problemIconFor(pack));
  });

  it.each([
    { message: 'signal timed out', reason: 'timed-out' as const },
    { message: 'The user aborted a request', reason: 'aborted' as const },
    { message: 'The user aborted a request.', reason: undefined },
    // Sentry JAVASCRIPT-REACT-3S/3Z: a dropped connection, not an outage.
    { message: 'Failed to fetch (linearbits.com)', reason: undefined },
    { message: 'Platform request deadline exceeded', reason: 'deadline-exceeded' as const },
  ])(
    'keeps the fallback without crash-reporting an expected request cancellation: $message',
    async ({ message, reason }) => {
      const cancelled = {
        ok: false as const,
        status: 0,
        error: message,
        ...(reason ? { reason } : {}),
      };
      mocks.pullContentCatalog.mockResolvedValueOnce(cancelled);
      mocks.pullContentBrowse.mockResolvedValueOnce(cancelled);
      mocks.pullContentPatterns.mockResolvedValueOnce(cancelled);
      mocks.catalogFromApi.mockReturnValueOnce(null);

      render(
        <CatalogProvider>
          <CatalogProbe />
        </CatalogProvider>,
      );

      expect(await screen.findByText('static:ready:Offline item')).toBeTruthy();
      expect(mocks.reportCrash).not.toHaveBeenCalled();
    },
  );

  it('reports an invalid successful catalog even when companion requests were cancelled', async () => {
    const cancelled = {
      ok: false as const,
      status: 0,
      error: 'The user aborted a request',
      reason: 'aborted' as const,
    };
    mocks.pullContentCatalog.mockResolvedValueOnce({ ok: true, status: 200, data: [] });
    mocks.pullContentBrowse.mockResolvedValueOnce(cancelled);
    mocks.pullContentPatterns.mockResolvedValueOnce(cancelled);
    mocks.catalogFromApi.mockReturnValueOnce(null);

    render(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );

    expect(await screen.findByText('static:ready:Offline item')).toBeTruthy();
    expect(mocks.reportCrash).toHaveBeenCalledTimes(1);
    expect(mocks.reportCrash).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Live catalog response was empty or invalid; using static fallback',
      }),
      expect.objectContaining({
        where: 'catalog-bootstrap',
        extra: { courses: true, browse: false, patterns: false },
      }),
    );
  });

  it('swaps in the lazily enriched static catalog while still on the static source', async () => {
    mocks.pullContentCatalog.mockResolvedValueOnce({ ok: false, status: 0, error: 'network down' });
    mocks.catalogFromApi.mockReturnValueOnce(null);
    mocks.loadEnrichedFallbackCatalog.mockImplementationOnce(() => {
      mocks.currentFallback = mocks.enrichedCatalog;
      return Promise.resolve(mocks.enrichedCatalog);
    });
    render(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );

    expect(await screen.findByText('static:ready:Offline item')).toBeTruthy();
    await act(async () => {
      mocks.idleCallback?.();
    });
    expect(await screen.findByText('static:ready:Enriched item')).toBeTruthy();
  });

  it('does not clobber a live API catalog with the late-arriving enriched static build', async () => {
    let resolveCatalog!: (result: { ok: true; status: 200; data: Array<{ id: string }> }) => void;
    mocks.pullContentCatalog.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveCatalog = resolve;
        }),
    );
    let resolveEnriched!: (catalog: typeof mocks.enrichedCatalog) => void;
    mocks.loadEnrichedFallbackCatalog.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveEnriched = resolve;
        }),
    );
    render(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      mocks.idleCallback?.();
    });
    await act(async () => {
      resolveCatalog({ ok: true, status: 200, data: [{ id: 'course' }] });
    });
    expect(await screen.findByText('api:ready:API item')).toBeTruthy();
    await act(async () => {
      resolveEnriched(mocks.enrichedCatalog);
    });
    expect(screen.getByText('api:ready:API item')).toBeTruthy();
  });

  it('does not treat a superseded catalog request as an API failure', async () => {
    let resolveFirst!: (value: { ok: true; status: 200; data: Array<{ id: string }> }) => void;
    mocks.pullContentCatalog.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve;
        }),
    );
    const warnSpy = vi.mocked(console.warn);
    warnSpy.mockClear();

    const rendered = render(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );
    expect(screen.getByText('static:loading:Offline item')).toBeTruthy();

    mocks.viewer.profile = { id: 'user-1' };
    rendered.rerender(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );

    await act(async () => {
      resolveFirst({ ok: true, status: 200, data: [{ id: 'course' }] });
    });

    expect(await screen.findByText('api:ready:API item')).toBeTruthy();
    const warnings = warnSpy.mock.calls.flat().map(String).join('\n');
    expect(warnings).not.toMatch(/API load failed/);
    expect(warnings).not.toMatch(/Catalog request superseded/);
    expect(mocks.reportCrash).not.toHaveBeenCalled();
  });

  it('accepts a successful empty taxonomy without restoring authored groups', async () => {
    mocks.pullContentCatalog.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: [{ id: 'course' }],
    });
    const emptyTaxonomy = { tracks: [], categories: [] };
    mocks.pullContentBrowse.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: emptyTaxonomy,
    });

    render(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );

    expect(await screen.findByText('api:ready:API item')).toBeTruthy();
    expect(mocks.catalogFromApi).toHaveBeenCalledWith([{ id: 'course' }], [], expect.any(Object));
    expect(setLiveTaxonomy).toHaveBeenCalledWith(emptyTaxonomy, expect.anything());
  });

  it('paints a live API catalog immediately and refreshes after a remount', async () => {
    const runtime = createTestRuntime();
    const first = render(
      <RuntimeProvider runtime={runtime}>
        <CatalogProvider>
          <CatalogProbe />
        </CatalogProvider>
      </RuntimeProvider>,
    );
    expect(await screen.findByText('api:ready:API item')).toBeTruthy();
    first.unmount();
    mocks.pullContentCatalog.mockClear();
    mocks.pullContentBrowse.mockClear();
    mocks.pullContentPatterns.mockClear();

    render(
      <RuntimeProvider runtime={runtime}>
        <CatalogProvider>
          <CatalogProbe />
        </CatalogProvider>
      </RuntimeProvider>,
    );
    expect(screen.getByText('api:loading:API item')).toBeTruthy();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.getByText('api:ready:API item')).toBeTruthy();
    expect(mocks.pullContentCatalog).toHaveBeenCalledOnce();
    expect(mocks.pullContentBrowse).toHaveBeenCalledOnce();
    expect(mocks.pullContentPatterns).toHaveBeenCalledOnce();
  });

  it('waits for initial auth hydration and pulls catalog, browse, and patterns once', async () => {
    mocks.viewer.loading = true;
    mocks.viewer.configured = false;
    mocks.viewer.isAnonymous = true;
    mocks.viewer.profile = null;

    const rendered = render(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );

    expect(screen.getByText('static:loading:Offline item')).toBeTruthy();
    expect(mocks.pullContentCatalog).not.toHaveBeenCalled();
    expect(mocks.pullContentBrowse).not.toHaveBeenCalled();
    expect(mocks.pullContentPatterns).not.toHaveBeenCalled();

    // `/api/auth/me` finishes: configured flips false -> true and viewer settles.
    mocks.viewer.loading = false;
    mocks.viewer.configured = true;
    mocks.viewer.isAnonymous = true;
    mocks.viewer.profile = { id: 'anon-1', plan_id: 'free', subscription_status: 'none' };
    rendered.rerender(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );

    expect(await screen.findByText('api:ready:API item')).toBeTruthy();
    expect(mocks.pullContentCatalog).toHaveBeenCalledTimes(1);
    expect(mocks.pullContentBrowse).toHaveBeenCalledTimes(1);
    expect(mocks.pullContentPatterns).toHaveBeenCalledTimes(1);
    expect(mocks.clearContentBodyCaches).not.toHaveBeenCalled();
  });

  it('reuses an in-flight bootstrap across a StrictMode remount for the same audience', async () => {
    let resolveCatalog!: (value: { ok: true; status: 200; data: Array<{ id: string }> }) => void;
    mocks.pullContentCatalog.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveCatalog = resolve;
        }),
    );

    render(
      <StrictMode>
        <CatalogProvider>
          <CatalogProbe />
        </CatalogProvider>
      </StrictMode>,
    );

    expect(mocks.pullContentCatalog).toHaveBeenCalledTimes(1);
    expect(mocks.pullContentBrowse).toHaveBeenCalledTimes(1);
    expect(mocks.pullContentPatterns).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveCatalog({ ok: true, status: 200, data: [{ id: 'course' }] });
    });

    expect(await screen.findByText('api:ready:API item')).toBeTruthy();
    expect(mocks.pullContentCatalog).toHaveBeenCalledTimes(1);
    expect(mocks.pullContentBrowse).toHaveBeenCalledTimes(1);
    expect(mocks.pullContentPatterns).toHaveBeenCalledTimes(1);
  });
});
