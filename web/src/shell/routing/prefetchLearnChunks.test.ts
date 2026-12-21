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
    ['/learn/memory', 'learn-memory'],
    ['/learn/memory/rooms', 'learn-memory'],
    ['/learn/memory/worlds', 'learn-memory'],
    ['/learn/memory/recall', 'learn-memory'],
    ['/learn/memory/grammar/search-and-order', 'learn-memory'],
    ['/learn/scratch', 'scratch'],
    ['/learn/scratch/', 'scratch'],
    ['/learn/map', 'map'],
    ['/learn/map/', 'map'],
    ['/learn/map/algorithms', 'map'],
    ['/learn/dojo', 'dojo'],
    ['/learn/dojo/', 'dojo'],
    ['/dojo', 'dojo'],
    ['/dojo/', 'dojo'],
    ['/learn/certifications', 'certifications'],
    ['/learn/certifications/', 'certifications'],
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
    const { prefetchAppHeader } = await import('@/shell/prefetchFrameChunks');
    const route = await import('@/shell/prefetchRouteChunks');

    expect(learnBootRoutePreloads('map')).toEqual([
      route.prefetchCatalogProvider,
      route.prefetchLearnMapPage,
      prefetchAppHeader,
    ]);
    expect(learnBootRoutePreloads('scratch')).toEqual([
      route.prefetchCatalogProvider,
      route.prefetchScratchPad,
    ]);
    expect(learnBootRoutePreloads('dojo')).toEqual([
      route.prefetchCatalogProvider,
      route.prefetchDojoRouteRoot,
    ]);
    expect(learnBootRoutePreloads('certifications')).toEqual([
      route.prefetchCatalogProvider,
      route.prefetchCertificationsPage,
    ]);
    expect(learnBootRoutePreloads('learn-memory')).toEqual([
      route.prefetchCatalogProvider,
      route.prefetchMemoryHubPage,
      prefetchAppHeader,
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
    vi.doUnmock('@/shell/memoryLanguageChunks');
    vi.doUnmock('@/content/similarProblems');
    vi.doUnmock('@/shell/prefetchFrameChunks');
  });

  async function bootStudio(search: string) {
    vi.stubEnv('MODE', 'production');
    vi.stubGlobal('location', { search });
    // Keeps the idle chrome warm-up out of the run.
    vi.stubGlobal('requestIdleCallback', vi.fn());
    const surfaces = { prefetchStudioDeepLinkItem: vi.fn() };
    const memoryChunks = { loadProblemSimilarDialog: vi.fn(async () => ({})) };
    const similar = { ensureSimilarProblemsIndex: vi.fn(async () => true) };
    const gallery = vi.fn(async () => ({}));
    vi.doMock('@/surfaces/learning/learn/studio/prefetchStudioSurfaces', () => surfaces);
    vi.doMock('@/shell/memoryLanguageChunks', () => memoryChunks);
    vi.doMock('@/content/similarProblems', () => similar);
    vi.doMock('@/shell/prefetchFrameChunks', () => ({
      prefetchAppHeader: vi.fn(async () => ({})),
      prefetchLearningHubCanvas: vi.fn(async () => ({})),
    }));
    vi.doMock('@/shell/prefetchRouteChunks', async (importOriginal) => ({
      ...(await importOriginal<typeof import('@/shell/prefetchRouteChunks')>()),
      prefetchCatalogProvider: vi.fn(async () => ({})),
      prefetchWorkspace: vi.fn(async () => ({})),
      prefetchStudioGallery: gallery,
    }));
    const { prefetchLearnBoot } = await import('./prefetchLearnChunks');
    // StudioRoute calls this from its render body, so repeats must not re-warm.
    prefetchLearnBoot('workspace');
    prefetchLearnBoot('workspace');
    return { surfaces, memoryChunks, similar, gallery };
  }

  it('hands a pasted problem link to the studio warmer before the hub renders', async () => {
    const { surfaces, memoryChunks, similar, gallery } = await bootStudio(
      '?item=two-sum&focus=problem',
    );

    await vi.waitFor(() =>
      expect(surfaces.prefetchStudioDeepLinkItem).toHaveBeenCalledWith('two-sum', true),
    );
    expect(surfaces.prefetchStudioDeepLinkItem).toHaveBeenCalledTimes(1);
    expect(memoryChunks.loadProblemSimilarDialog).not.toHaveBeenCalled();
    expect(similar.ensureSimilarProblemsIndex).not.toHaveBeenCalled();
    expect(gallery).not.toHaveBeenCalled();
  });

  it('warms the similar dialog and index alongside a pasted similar deep link', async () => {
    const { surfaces, memoryChunks, similar } = await bootStudio('?item=two-sum&similar=two-sum');

    await vi.waitFor(() => {
      expect(surfaces.prefetchStudioDeepLinkItem).toHaveBeenCalledWith('two-sum', false);
      expect(memoryChunks.loadProblemSimilarDialog).toHaveBeenCalledTimes(1);
      expect(similar.ensureSimilarProblemsIndex).toHaveBeenCalledTimes(1);
    });
  });

  it('passes an unfocused item through without claiming its kind', async () => {
    const { surfaces } = await bootStudio('?item=arrays-intro');

    await vi.waitFor(() =>
      expect(surfaces.prefetchStudioDeepLinkItem).toHaveBeenCalledWith('arrays-intro', false),
    );
  });

  it('warms the library, and no item, for a studio entry that names none', async () => {
    const { surfaces, memoryChunks, similar, gallery } = await bootStudio('?page=gallery');

    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(gallery).toHaveBeenCalled();
    expect(surfaces.prefetchStudioDeepLinkItem).not.toHaveBeenCalled();
    expect(memoryChunks.loadProblemSimilarDialog).not.toHaveBeenCalled();
    expect(similar.ensureSimilarProblemsIndex).not.toHaveBeenCalled();
  });
});
