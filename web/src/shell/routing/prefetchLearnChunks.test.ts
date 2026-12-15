import { afterEach, describe, expect, it, vi } from 'vitest';

describe('prefetch memoization', () => {
  afterEach(() => {
    vi.resetModules();
    vi.doUnmock('@/shell/workspace/WorkspaceRoot');
  });

  it('drops the cached import when a prefetch rejects so the next call retries', async () => {
    vi.doMock('@/shell/workspace/WorkspaceRoot', async () => {
      throw new Error('chunk load failed');
    });
    const { prefetchWorkspace } = await import('@/shell/prefetchRouteChunks');

    const first = prefetchWorkspace();
    await expect(first).rejects.toThrow();

    // A cached rejected promise (the pre-fix `??=` bug) would be returned again and
    // poison the real navigation; the fix evicts it, so this is a fresh attempt.
    const second = prefetchWorkspace();
    expect(second).not.toBe(first);
    await expect(second).rejects.toThrow();
  });

  it('reuses the same promise while an import is pending / resolved', async () => {
    vi.doMock('@/shell/workspace/WorkspaceRoot', () => ({ Workspace: () => null }));
    const { prefetchWorkspace } = await import('@/shell/prefetchRouteChunks');

    const first = prefetchWorkspace();
    const second = prefetchWorkspace();
    expect(second).toBe(first);
    await expect(first).resolves.toBeDefined();
  });
});

describe('learnBootTargetFromPathname', () => {
  afterEach(() => {
    vi.resetModules();
  });

  it.each([
    ['/learn', 'learn'],
    ['/learn/', 'learn'],
    ['/learn/scenes', 'scenes'],
    ['/learn/scenes/', 'scenes'],
    ['/learn/scratch', 'scratch'],
    ['/learn/scratch/', 'scratch'],
    ['/learn/pattern-verse', 'pattern-verse'],
    ['/learn/pattern-verse/', 'pattern-verse'],
    ['/learn/memory-rooms', 'memory-rooms'],
    ['/learn/memory-rooms/', 'memory-rooms'],
    ['/learn/map', 'map'],
    ['/learn/map/', 'map'],
    ['/learn/map/algorithms', 'map'],
    ['/learn/dojo', 'dojo'],
    ['/learn/dojo/', 'dojo'],
    ['/dojo', 'dojo'],
    ['/dojo/', 'dojo'],
    ['/learn/mind-maps', 'mind-maps'],
    ['/learn/mind-maps/', 'mind-maps'],
    ['/learn/mind-maps/graphs', 'mind-maps'],
    ['/learn/certifications', 'certifications'],
    ['/learn/certifications/', 'certifications'],
    ['/learn/memory-language', 'memory-language'],
    ['/learn/memory-language/', 'memory-language'],
    ['/learn/memory-language/search-and-order', 'memory-language'],
    ['/learn/memory-alphabet', 'memory-alphabet'],
    ['/learn/memory-alphabet/', 'memory-alphabet'],
    ['/learn/problems', 'problems'],
    ['/learn/problems/', 'problems'],
    ['/learn/problems/two-sum-sorted', 'problems'],
    ['/learn/plans', 'plans'],
    ['/learn/plans/', 'plans'],
    ['/plans', 'plans'],
    ['/plans/', 'plans'],
    ['/pricing', 'pricing'],
    ['/pricing/', 'pricing'],
    ['/start', 'onboarding'],
    ['/start/', 'onboarding'],
    ['/book', 'booking'],
    ['/book/team/host', 'booking'],
    ['/manage', 'booking'],
    ['/manage/booking-token', 'booking'],
    ['/learn/studio', 'workspace'],
    ['/learn/studio/', 'workspace'],
    ['/learn/studio/two-sum', 'workspace'],
    ['/workspace', 'workspace'],
    ['/workspace/two-sum', 'workspace'],
    ['/', null],
    ['/home', null],
  ] as const)('%s → %s', async (pathname, expected) => {
    const { learnBootTargetFromPathname } = await import('@/shell/prefetchRouteChunks');
    expect(learnBootTargetFromPathname(pathname)).toBe(expected);
  });

  it('keeps config-gated deep links on their narrow preload plans', async () => {
    const { learnBootRoutePreloads } = await import('./prefetchLearnChunks');
    const route = await import('@/shell/prefetchRouteChunks');

    expect(learnBootRoutePreloads('map')).toEqual([
      route.prefetchCatalogProvider,
      route.prefetchLearnMapPage,
    ]);
    expect(learnBootRoutePreloads('scratch')).toEqual([
      route.prefetchCatalogProvider,
      route.prefetchScratchPad,
    ]);
    expect(learnBootRoutePreloads('dojo')).toEqual([
      route.prefetchCatalogProvider,
      route.prefetchDojoRouteRoot,
    ]);
    expect(learnBootRoutePreloads('mind-maps')).toEqual([route.prefetchMindMapsPage]);
    expect(learnBootRoutePreloads('certifications')).toEqual([
      route.prefetchCatalogProvider,
      route.prefetchCertificationsPage,
    ]);
    expect(learnBootRoutePreloads('memory-alphabet')).toEqual([
      route.prefetchMemoryAlphabetPage,
      route.prefetchMemoryAlphabetContent,
    ]);
    expect(learnBootRoutePreloads('memory-rooms')).toEqual([
      route.prefetchCatalogProvider,
      route.prefetchMemoryRoomsPage,
      route.prefetchMemoryRooms,
    ]);
  });
});

describe('studio deep link warm', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
    vi.doUnmock('@/shell/prefetchRouteChunks');
    vi.doUnmock('@/surfaces/learning/learn/studio/prefetchStudioSurfaces');
  });

  async function bootStudio(search: string) {
    vi.stubEnv('MODE', 'production');
    vi.stubGlobal('location', { search });
    // Keeps the idle chrome warm-up out of the run.
    vi.stubGlobal('requestIdleCallback', vi.fn());
    const surfaces = { prefetchStudioDeepLinkItem: vi.fn() };
    vi.doMock('@/surfaces/learning/learn/studio/prefetchStudioSurfaces', () => surfaces);
    vi.doMock('@/shell/prefetchRouteChunks', async (importOriginal) => ({
      ...(await importOriginal<typeof import('@/shell/prefetchRouteChunks')>()),
      prefetchCatalogProvider: vi.fn(async () => ({})),
      prefetchWorkspace: vi.fn(async () => ({})),
    }));
    const { prefetchLearnBoot } = await import('./prefetchLearnChunks');
    // StudioRoute calls this from its render body, so repeats must not re-warm.
    prefetchLearnBoot('workspace');
    prefetchLearnBoot('workspace');
    return surfaces;
  }

  it('hands a pasted problem link to the studio warmer before the hub renders', async () => {
    const surfaces = await bootStudio('?item=two-sum&focus=problem');

    await vi.waitFor(() =>
      expect(surfaces.prefetchStudioDeepLinkItem).toHaveBeenCalledWith('two-sum', true),
    );
    expect(surfaces.prefetchStudioDeepLinkItem).toHaveBeenCalledTimes(1);
  });

  it('passes an unfocused item through without claiming its kind', async () => {
    const surfaces = await bootStudio('?item=arrays-intro');

    await vi.waitFor(() =>
      expect(surfaces.prefetchStudioDeepLinkItem).toHaveBeenCalledWith('arrays-intro', false),
    );
  });

  it('does nothing for a studio entry that names no item', async () => {
    const surfaces = await bootStudio('?page=gallery');

    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(surfaces.prefetchStudioDeepLinkItem).not.toHaveBeenCalled();
  });
});
