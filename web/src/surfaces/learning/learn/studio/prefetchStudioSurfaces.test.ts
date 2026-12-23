import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const prefetchStudioBody = vi.fn();
const prefetchStudioHoverBody = vi.fn();
const prefetchPlugin = vi.fn();
const prefetchStudioBodyById = vi.fn();
const registerStudioSurfaceWarmer = vi.fn();
const canvasWarm = vi.hoisted(() => ({
  ensureCanvasFlowCssLoaded: vi.fn(),
  ensurePanelNodeRegistered: vi.fn(),
}));

vi.mock('@/platform/api/contentBodyCache', () => ({
  prefetchStudioHoverBody: (...args: unknown[]) => prefetchStudioHoverBody(...args),
  prefetchStudioItem: (...args: unknown[]) => prefetchStudioBody(...args),
}));

vi.mock('@/core/prefetchPlugin', () => ({
  prefetchPlugin: (...args: unknown[]) => prefetchPlugin(...args),
}));

vi.mock('@/store/learn/prefetchStudioBodies', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/learn/prefetchStudioBodies')>()),
  prefetchStudioItemById: (...args: unknown[]) => prefetchStudioBodyById(...args),
  registerStudioSurfaceWarmer: (...args: unknown[]) => registerStudioSurfaceWarmer(...args),
}));

vi.mock('@/styles/ensureWorkspaceCss', () => ({
  ensureCanvasFlowCssLoaded: canvasWarm.ensureCanvasFlowCssLoaded,
}));
vi.mock('@/surfaces/learning/panels/registerPanelNode', () => ({
  ensurePanelNodeRegistered: canvasWarm.ensurePanelNodeRegistered,
}));
vi.mock('@/surfaces/learning/learn/studio/canvas/StudioProblemCanvas', () => ({
  StudioProblemCanvas: () => null,
}));
vi.mock('@/surfaces/learning/learn/studio/canvas/StudioProblemBook', () => ({
  StudioProblemBook: () => null,
}));

describe('prefetchStudioSurfaces', () => {
  beforeEach(() => {
    prefetchStudioBody.mockReset();
    prefetchStudioHoverBody.mockReset();
    prefetchPlugin.mockReset();
    prefetchStudioBodyById.mockReset();
    registerStudioSurfaceWarmer.mockReset();
    canvasWarm.ensureCanvasFlowCssLoaded.mockReset();
    canvasWarm.ensurePanelNodeRegistered.mockReset();
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.doUnmock('@/surfaces/learning/learn/studio/LessonSurface');
    vi.doUnmock('@/surfaces/learning/learn/studio/CheckpointSurface');
    vi.doUnmock('@/content/catalog');
    vi.doUnmock('@/content/_generated/offlineLessonIds');
    vi.doUnmock('@/content/loadOfflineSnapshot');
  });

  it.each(['lesson', 'checkpoint'] as const)(
    'retries a failed %s hover prefetch when the learner opens the surface',
    async (surface) => {
      vi.stubEnv('MODE', 'production');
      vi.doMock('@/surfaces/learning/learn/studio/LessonSurface', async () => {
        throw new Error('lesson chunk unavailable');
      });
      vi.doMock('@/surfaces/learning/learn/studio/CheckpointSurface', async () => {
        throw new Error('checkpoint chunk unavailable');
      });
      const mod = await import('./prefetchStudioSurfaces');
      const prefetch =
        surface === 'lesson' ? mod.prefetchLessonSurface : mod.prefetchCheckpointSurface;
      const open = surface === 'lesson' ? mod.lessonSurfaceImport : mod.checkpointSurfaceImport;

      const first = prefetch();
      await expect(first).rejects.toThrow();

      const next = open();
      expect(next).not.toBe(first);
      await expect(next).rejects.toThrow();
    },
  );

  it('starts canvas CSS and the problem canvas chunk outside the lazy factory', async () => {
    vi.stubEnv('MODE', 'production');
    const mod = await import('./prefetchStudioSurfaces');

    const first = mod.prefetchStudioProblemCanvas();
    expect(first).toBeDefined();
    await expect(first).resolves.toBeDefined();
    expect(canvasWarm.ensureCanvasFlowCssLoaded).toHaveBeenCalled();
    expect(canvasWarm.ensurePanelNodeRegistered).toHaveBeenCalled();
    expect(mod.prefetchStudioProblemCanvas()).toBe(first);
    expect(mod.studioProblemCanvasImport()).toBe(first);
  });

  it('registers a surface warmer and warms plugin chunks for problems', async () => {
    vi.stubEnv('MODE', 'production');
    vi.doMock('@/content/catalog', () => ({ problemContentIdForItem: () => 'two-sum' }));
    const mod = await import('./prefetchStudioSurfaces');
    const runtime = createTestRuntime();
    mod.installStudioSurfaceWarmer(runtime);

    expect(registerStudioSurfaceWarmer).toHaveBeenCalledTimes(1);

    mod.prefetchStudioItem({ id: 'two-sum', kind: 'problem', pluginId: 'two-sum' });
    await mod.prefetchStudioProblemCanvas();

    // Problem-kind items now resolve problemContentIdForItem via a dynamic import
    // (see prefetchStudioSurfaces.ts) so the actual prefetch calls land a tick later.
    await vi.waitFor(() => {
      expect(prefetchStudioBody).toHaveBeenCalledWith({
        id: 'two-sum',
        kind: 'problem',
        pluginId: 'two-sum',
      });
      expect(prefetchPlugin).toHaveBeenCalledWith('two-sum');
      expect(canvasWarm.ensureCanvasFlowCssLoaded).toHaveBeenCalled();
    });
  });

  it('warms the problem brief and page, but no plugin or canvas, on library hover', async () => {
    vi.stubEnv('MODE', 'production');
    vi.doMock('@/content/catalog', () => ({ problemContentIdForItem: () => 'two-sum' }));
    const mod = await import('./prefetchStudioSurfaces');

    mod.prefetchStudioHoverItem({ id: 'two-sum', kind: 'problem' });

    await vi.waitFor(() => {
      expect(prefetchStudioHoverBody).toHaveBeenCalledWith({
        id: 'two-sum',
        kind: 'problem',
        pluginId: 'two-sum',
      });
    });
    expect(prefetchStudioBody).not.toHaveBeenCalled();
    expect(prefetchPlugin).not.toHaveBeenCalled();
    expect(canvasWarm.ensureCanvasFlowCssLoaded).not.toHaveBeenCalled();
  });

  it('routes reading and quiz hovers through bounded body hints', async () => {
    const mod = await import('./prefetchStudioSurfaces');

    mod.prefetchStudioHoverItem({ id: 'lesson-a', kind: 'reading' });
    mod.prefetchStudioHoverItem({ id: 'quiz-a', kind: 'quiz' });

    expect(prefetchStudioHoverBody).toHaveBeenCalledWith({ id: 'lesson-a', kind: 'reading' });
    expect(prefetchStudioHoverBody).toHaveBeenCalledWith({ id: 'quiz-a', kind: 'quiz' });
    expect(prefetchStudioBody).not.toHaveBeenCalled();
  });

  it('still warms authored offline lessons on hover', async () => {
    const loadOfflineSnapshot = vi.fn().mockResolvedValue(undefined);
    vi.doMock('@/content/_generated/offlineLessonIds', () => ({
      OFFLINE_LESSON_IDS: ['offline-lesson'],
    }));
    vi.doMock('@/content/loadOfflineSnapshot', () => ({ loadOfflineSnapshot }));
    const mod = await import('./prefetchStudioSurfaces');

    mod.prefetchStudioHoverItem({ id: 'offline-lesson', kind: 'reading' });

    expect(loadOfflineSnapshot).toHaveBeenCalledOnce();
    expect(prefetchStudioHoverBody).not.toHaveBeenCalled();
  });

  it('keeps a failed speculative catalog load from becoming an unhandled rejection', async () => {
    const attempted = vi.fn();
    vi.doMock('@/content/catalog', () => {
      attempted();
      throw new Error('catalog chunk unavailable');
    });
    const mod = await import('./prefetchStudioSurfaces');

    mod.prefetchStudioItem({ id: 'two-sum', kind: 'problem', pluginId: 'two-sum' });
    await mod.prefetchStudioProblemCanvas();

    await vi.waitFor(() => expect(attempted).toHaveBeenCalledOnce());
    expect(prefetchStudioBody).not.toHaveBeenCalled();
    expect(prefetchPlugin).not.toHaveBeenCalled();
  });

  it('delegates id prefetch to the store helper', async () => {
    const mod = await import('./prefetchStudioSurfaces');
    mod.prefetchStudioItemById('arrays-intro');
    expect(prefetchStudioBodyById).toHaveBeenCalledWith('arrays-intro', undefined);
  });

  it.each([
    ['a problem the boot summary names', 'two-sum-sorted', false, 'book'],
    ['a link that says focus=problem', 'not-in-summary', true, 'book'],
    ['a checkpoint', 'arrays-checkpoint', false, 'checkpoint'],
    ['a reading lesson', 'arrays-fixed-window', false, 'lesson+notebook'],
    ['a notebook lesson', 'go-tiny-program-shape-output', false, 'lesson+notebook'],
  ] as const)(
    'starts the right surface at boot for %s',
    async (_case, itemId, knownProblem, expected) => {
      vi.stubEnv('MODE', 'production');
      const loaded = new Set<string>();
      vi.doMock('@/surfaces/learning/learn/studio/canvas/StudioProblemBook', () => {
        loaded.add('book');
        return { StudioProblemBook: () => null };
      });
      vi.doMock('@/surfaces/learning/learn/studio/CheckpointSurface', () => {
        loaded.add('checkpoint');
        return { CheckpointSurface: () => null };
      });
      vi.doMock('@/surfaces/learning/learn/studio/LessonSurface', () => {
        loaded.add('lesson');
        return { LessonSurface: () => null };
      });
      vi.doMock('@/surfaces/learning/learn/studio/notebook/NotebookLessonView', () => {
        loaded.add('notebook');
        return { default: () => null };
      });
      vi.doMock('@/core/pluginMetaSummary', () => ({
        getPluginMeta: (id: string) => (id === 'two-sum-sorted' ? { id } : undefined),
      }));
      const mod = await import('./prefetchStudioSurfaces');

      mod.prefetchStudioDeepLinkItem(itemId, knownProblem);

      expect(prefetchStudioBodyById).toHaveBeenCalledWith(itemId, undefined);
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect([...loaded].sort().join('+')).toBe(expected);
      vi.doUnmock('@/core/pluginMetaSummary');
      vi.doUnmock('@/surfaces/learning/learn/studio/notebook/NotebookLessonView');
      vi.doMock('@/surfaces/learning/learn/studio/canvas/StudioProblemBook', () => ({
        StudioProblemBook: () => null,
      }));
    },
  );

  it('starts the problem book first and the canvas only once the book has landed', async () => {
    vi.stubEnv('MODE', 'production');
    let landBook = () => {};
    const bookLanded = new Promise<void>((resolve) => {
      landBook = resolve;
    });
    vi.doMock('@/surfaces/learning/learn/studio/canvas/StudioProblemBook', async () => {
      await bookLanded;
      return { StudioProblemBook: () => null };
    });
    const mod = await import('./prefetchStudioSurfaces');
    mod.installStudioSurfaceWarmer(createTestRuntime());
    const warmer = registerStudioSurfaceWarmer.mock.calls[0]?.[0] as
      ((kind: string) => void) | undefined;

    warmer?.('problem');
    const book = mod.studioProblemBookImport();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(canvasWarm.ensureCanvasFlowCssLoaded).not.toHaveBeenCalled();

    landBook();
    await book;
    await vi.waitFor(() => expect(canvasWarm.ensureCanvasFlowCssLoaded).toHaveBeenCalled());
    expect(mod.studioProblemBookImport()).toBe(book);
    vi.doMock('@/surfaces/learning/learn/studio/canvas/StudioProblemBook', () => ({
      StudioProblemBook: () => null,
    }));
  });

  it('warms the problem canvas when the registered surface warmer sees a problem', async () => {
    vi.stubEnv('MODE', 'production');
    const mod = await import('./prefetchStudioSurfaces');
    mod.installStudioSurfaceWarmer(createTestRuntime());
    const warmer = registerStudioSurfaceWarmer.mock.calls[0]?.[0] as
      ((kind: string) => void) | undefined;
    expect(warmer).toEqual(expect.any(Function));
    warmer?.('problem');
    await mod.prefetchStudioProblemCanvas();
    expect(canvasWarm.ensureCanvasFlowCssLoaded).toHaveBeenCalled();
    expect(canvasWarm.ensurePanelNodeRegistered).toHaveBeenCalled();
  });
});
