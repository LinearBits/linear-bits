import { afterEach, describe, expect, it, vi } from 'vitest';

const imports = vi.hoisted(() => ({
  scenePage: vi.fn(),
  sceneContent: vi.fn(),
  workspace: vi.fn(),
  catalog: vi.fn(),
  sync: vi.fn(),
}));

vi.mock('@/surfaces/learning/learn/scenes/SceneBookPage', () => {
  imports.scenePage();
  return { SceneBookPage: () => null };
});
vi.mock('@/surfaces/learning/learn/scenes/SceneBookContent', () => {
  imports.sceneContent();
  return { SceneBookContent: () => null };
});
vi.mock('@/shell/workspace/WorkspaceRoot', () => {
  imports.workspace();
  return { Workspace: () => null };
});
vi.mock('@/surfaces/learning/content/CatalogProvider', () => {
  imports.catalog();
  return { CatalogProvider: () => null };
});
vi.mock('@/shell/ProductSyncHooks', () => {
  imports.sync();
  return { ProductSyncHooks: () => null };
});
vi.mock('@/shell/AppearanceSyncHooks', () => ({ AppearanceSyncHooks: () => null }));
vi.mock('@/store/auth/signedInHint', () => ({ readSignedInHint: () => false }));

describe('Learn route cold boot', () => {
  afterEach(() => {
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

  it('warms the standalone gate without downloading Studio, catalog, sync, or paid content', async () => {
    vi.stubEnv('MODE', 'production');
    const { prefetchLearnBoot } = await import('./prefetchLearnChunks');

    prefetchLearnBoot('scenes');

    await vi.waitFor(() => expect(imports.scenePage).toHaveBeenCalledOnce());
    expect(imports.workspace).not.toHaveBeenCalled();
    expect(imports.catalog).not.toHaveBeenCalled();
    expect(imports.sync).not.toHaveBeenCalled();
    expect(imports.sceneContent).not.toHaveBeenCalled();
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
    expect(idle).toHaveBeenCalledOnce();
    idle.mock.calls[0]?.[0]();
    await vi.waitFor(() => expect(imports.sync).toHaveBeenCalledOnce());
  });
});
