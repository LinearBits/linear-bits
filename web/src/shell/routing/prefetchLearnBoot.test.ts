import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const imports = {
  memoryHub: vi.fn(),
  workspace: vi.fn(),
  dashboard: vi.fn(),
  hub: vi.fn(),
  header: vi.fn(),
  plans: vi.fn(),
  catalog: vi.fn(),
  sync: vi.fn(),
};

describe('Learn route cold boot', () => {
  beforeEach(() => {
    vi.doMock('@/surfaces/learning/learn/memory/MemoryHubPage', () => {
      imports.memoryHub();
      return { MemoryHubPage: () => null };
    });
    vi.doMock('@/surfaces/learning/learn/dashboard/LearnDashboard', () => {
      imports.dashboard();
      return { LearnDashboard: () => null };
    });
    vi.doMock('@/surfaces/learning/learn/hub/LearningHubCanvas', () => {
      imports.hub();
      return { LearningHubCanvas: () => null };
    });
    vi.doMock('@/surfaces/learning/learn/plans/PlansPage', () => {
      imports.plans();
      return { PlansSurface: () => null };
    });
    vi.doMock('@/shell/chrome/AppHeader', () => {
      imports.header();
      return { AppHeader: () => null };
    });
    vi.doMock('@/shell/workspace/WorkspaceRoot', () => {
      imports.workspace();
      return { Workspace: () => null };
    });
    vi.doMock('@/surfaces/learning/content/CatalogProvider', () => {
      imports.catalog();
      return { CatalogProvider: () => null };
    });
    vi.doMock('@/shell/ProductSyncHooks', () => {
      imports.sync();
      return { ProductSyncHooks: () => null };
    });
    vi.doMock('@/shell/AppearanceSyncHooks', () => ({ AppearanceSyncHooks: () => null }));
    vi.doMock('@/store/auth/signedInHint', () => ({ readSignedInHint: () => false }));
  });

  afterEach(() => {
    vi.doUnmock('@/surfaces/learning/learn/memory/MemoryHubPage');
    vi.doUnmock('@/surfaces/learning/learn/dashboard/LearnDashboard');
    vi.doUnmock('@/surfaces/learning/learn/hub/LearningHubCanvas');
    vi.doUnmock('@/surfaces/learning/learn/plans/PlansPage');
    vi.doUnmock('@/shell/chrome/AppHeader');
    vi.doUnmock('@/shell/workspace/WorkspaceRoot');
    vi.doUnmock('@/surfaces/learning/content/CatalogProvider');
    vi.doUnmock('@/shell/ProductSyncHooks');
    vi.doUnmock('@/shell/AppearanceSyncHooks');
    vi.doUnmock('@/store/auth/signedInHint');
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
    vi.clearAllMocks();
  });

  it.each([
    ['', true],
    ['?billing=success', false],
  ])(
    'preloads Studio for a /start entry with query "%s" when it opens the free room',
    async (search, opensFreeRoom) => {
      vi.stubGlobal('location', { search });
      const { learnBootRoutePreloads } = await import('./prefetchLearnChunks');
      const { prefetchOnboardingPage, prefetchCatalogProvider, prefetchWorkspace } =
        await import('@/shell/prefetchRouteChunks');

      expect(learnBootRoutePreloads('onboarding')).toEqual(
        opensFreeRoom
          ? [prefetchOnboardingPage, prefetchCatalogProvider, prefetchWorkspace]
          : [prefetchOnboardingPage],
      );
    },
  );

  it('warms the memory hub leaf without downloading Studio or sync', async () => {
    vi.stubEnv('MODE', 'production');
    const { prefetchLearnBoot } = await import('./prefetchLearnChunks');

    prefetchLearnBoot('learn-memory');

    await vi.waitFor(() => expect(imports.catalog).toHaveBeenCalledOnce());
    await vi.waitFor(() => expect(imports.memoryHub).toHaveBeenCalledOnce());
    expect(imports.workspace).not.toHaveBeenCalled();
    expect(imports.sync).not.toHaveBeenCalled();
  });

  it('defers signed-in chrome and sync chunks until idle on cold /learn', async () => {
    vi.stubEnv('MODE', 'production');
    const idle = vi.fn();
    vi.stubGlobal('requestIdleCallback', idle);
    const { prefetchLearnBoot } = await import('./prefetchLearnChunks');

    prefetchLearnBoot('learn');

    await vi.waitFor(() => expect(imports.catalog).toHaveBeenCalledOnce());
    expect(imports.workspace).toHaveBeenCalledOnce();
    expect(imports.sync).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(idle).toHaveBeenCalledOnce());
    idle.mock.calls[0]?.[0]();
    await vi.waitFor(() => expect(imports.sync).toHaveBeenCalledOnce());
  });

  it('settles once every chunk a hub page paints with is in', async () => {
    vi.stubEnv('MODE', 'production');
    vi.stubGlobal('requestIdleCallback', vi.fn());
    const { prefetchLearnBoot } = await import('./prefetchLearnChunks');

    await prefetchLearnBoot('plans');

    for (const chunk of ['catalog', 'workspace', 'hub', 'plans', 'header'] as const) {
      expect(imports[chunk], chunk).toHaveBeenCalledOnce();
    }
    expect(imports.dashboard).not.toHaveBeenCalled();
  });

  it('settles when a chunk fails, so the app still renders and can recover', async () => {
    vi.stubEnv('MODE', 'production');
    vi.stubGlobal('requestIdleCallback', vi.fn());
    vi.doMock('@/surfaces/learning/learn/plans/PlansPage', () => {
      throw new Error('chunk load failed');
    });
    const { prefetchLearnBoot } = await import('./prefetchLearnChunks');

    await expect(prefetchLearnBoot('plans')).resolves.toBeDefined();
  });
});
