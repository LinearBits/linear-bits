import { beforeEach, describe, expect, it, vi } from 'vitest';

const prefetchContentItem = vi.fn();
const prefetchStudioItem = vi.fn();
const prefetchPlugin = vi.fn();
const curriculumAdjacent = vi.fn();
const adjacent = vi.fn();
const getItem = vi.fn();
const warmSurface = vi.fn();

vi.mock('@/platform/api/contentBodyCache', () => ({
  prefetchContentItem: (...args: unknown[]) => prefetchContentItem(...args),
  prefetchStudioItem: (...args: unknown[]) => prefetchStudioItem(...args),
}));

vi.mock('@/core/prefetchPlugin', () => ({
  prefetchPlugin: (...args: unknown[]) => prefetchPlugin(...args),
}));

vi.mock('@/content/catalogStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/content/catalogStore')>()),
  getLiveCatalog: () => ({
    curriculumAdjacent: (...args: unknown[]) => curriculumAdjacent(...args),
    adjacent: (...args: unknown[]) => adjacent(...args),
    getItem: (...args: unknown[]) => getItem(...args),
  }),
}));

import { resetLiveCatalogForTests, setLiveCatalog } from '@/content/catalogStore';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  prefetchCurriculumBodyNeighbors,
  prefetchProblemNeighbors,
  prefetchStudioItemById,
  registerStudioSurfaceWarmer,
  resetStudioSurfaceWarmerForTests,
} from './prefetchStudioBodies';

describe('prefetchStudioBodies', () => {
  let runtime = createTestRuntime();
  beforeEach(() => {
    runtime = createTestRuntime();
    prefetchContentItem.mockReset();
    prefetchStudioItem.mockReset();
    prefetchPlugin.mockReset();
    curriculumAdjacent.mockReset();
    adjacent.mockReset();
    getItem.mockReset();
    warmSurface.mockReset();
    resetStudioSurfaceWarmerForTests(runtime);
    resetLiveCatalogForTests(runtime);
    registerStudioSurfaceWarmer(warmSurface, runtime);
  });

  it('prefetches the next curriculum neighbor after a lesson opens', () => {
    curriculumAdjacent.mockReturnValue({
      next: { id: 'next-lesson', kind: 'reading' },
    });

    prefetchCurriculumBodyNeighbors('current-lesson', false, runtime);

    expect(curriculumAdjacent).toHaveBeenCalledWith('current-lesson');
    expect(prefetchStudioItem).toHaveBeenCalledWith({ id: 'next-lesson', kind: 'reading' });
    expect(warmSurface).toHaveBeenCalledWith('reading', 'next-lesson');
    expect(prefetchPlugin).not.toHaveBeenCalled();
  });

  it('does not warm a paywalled next lesson the learner cannot open', () => {
    for (const next of [
      { id: 'pro-lesson', kind: 'reading', locked: true },
      { id: 'pro-lesson', kind: 'reading', unlock: { min_plan: 'pro' } },
      { id: 'members-quiz', kind: 'quiz', unlock: { requires_auth: true } },
    ]) {
      curriculumAdjacent.mockReturnValue({ next });
      prefetchCurriculumBodyNeighbors('current-lesson', false, runtime);
    }
    curriculumAdjacent.mockReturnValue({ next: null });
    prefetchCurriculumBodyNeighbors('last-lesson', false, runtime);

    expect(prefetchStudioItem).not.toHaveBeenCalled();
    expect(warmSurface).not.toHaveBeenCalled();
  });

  it('warms the next Pro lesson for a viewer who holds Pro content', () => {
    for (const next of [
      { id: 'pro-lesson', kind: 'reading', locked: true },
      { id: 'pro-lesson', kind: 'reading', unlock: { min_plan: 'pro' } },
      {
        id: 'pro-quiz',
        kind: 'quiz',
        locked: true,
        unlock: {
          min_plan: 'pro',
          required_entitlement: 'premium_content',
          required_offer_id: 'o1',
        },
      },
    ]) {
      curriculumAdjacent.mockReturnValue({ next });
      prefetchCurriculumBodyNeighbors('current-lesson', true, runtime);
    }
    expect(prefetchStudioItem).toHaveBeenCalledTimes(3);
    expect(warmSurface).toHaveBeenCalledWith('reading', 'pro-lesson');
    expect(warmSurface).toHaveBeenCalledWith('quiz', 'pro-quiz');
  });

  it('still skips sign-in and offer-only walls for a viewer who holds Pro content', async () => {
    for (const next of [
      { id: 'members-quiz', kind: 'quiz', unlock: { requires_auth: true } },
      { id: 'course-lesson', kind: 'reading', locked: true, unlock: { required_offer_id: 'o1' } },
      {
        id: 'other-lesson',
        kind: 'reading',
        locked: true,
        unlock: { required_entitlement: 'scheduling' },
      },
    ]) {
      curriculumAdjacent.mockReturnValue({ next });
      prefetchCurriculumBodyNeighbors('current-lesson', true, runtime);
    }
    expect(prefetchStudioItem).not.toHaveBeenCalled();

    adjacent.mockReturnValue({
      next: {
        id: 'pro-problem',
        kind: 'problem',
        pluginId: 'pro-problem',
        unlock: { min_plan: 'pro' },
      },
    });
    prefetchProblemNeighbors('current-problem', true, runtime);
    await vi.waitFor(() => expect(prefetchStudioItem).toHaveBeenCalledTimes(1), { timeout: 5000 });
    expect(prefetchPlugin).not.toHaveBeenCalled();
  });

  it('prefetches the next problem body without retaining its unused plugin', async () => {
    adjacent.mockReturnValue({
      next: { id: 'two-sum', kind: 'problem', pluginId: 'two-sum' },
    });

    prefetchProblemNeighbors('current-problem', false, runtime);
    // The problem branch resolves content/catalog through a dynamic import so the
    // catalog graph stays out of the boot chunk; let that microtask settle.
    await vi.waitFor(() => expect(prefetchStudioItem).toHaveBeenCalled());

    expect(adjacent).toHaveBeenCalledWith('current-problem');
    expect(prefetchStudioItem).toHaveBeenCalledWith({
      id: 'two-sum',
      kind: 'problem',
      pluginId: 'two-sum',
    });
    expect(warmSurface).toHaveBeenCalledWith('problem', 'two-sum');
    expect(prefetchPlugin).not.toHaveBeenCalled();
  });

  it('skips a neighbour whose wall is only in unlock metadata', () => {
    adjacent.mockReturnValue({
      next: {
        id: 'premium-neighbor',
        kind: 'problem',
        pluginId: 'premium-neighbor',
        unlock: { min_plan: 'pro' },
      },
    });

    prefetchProblemNeighbors('current-problem', false, runtime);

    expect(prefetchStudioItem).not.toHaveBeenCalled();
    expect(prefetchPlugin).not.toHaveBeenCalled();
  });

  it('skips a neighbour behind a real wall — its body is stripped', () => {
    adjacent.mockReturnValue({
      next: {
        id: 'two-sum',
        kind: 'problem',
        pluginId: 'two-sum',
        locked: true,
        unlock: { min_plan: 'pro' },
      },
    });

    prefetchProblemNeighbors('current-problem', false, runtime);

    expect(prefetchStudioItem).not.toHaveBeenCalled();
  });

  it('resolves kind via catalog when prefetching by id and warms plugins for problems', async () => {
    getItem.mockReturnValue({ id: 'n-queens', kind: 'problem', pluginId: 'n-queens' });

    prefetchStudioItemById('n-queens', runtime);
    await vi.waitFor(() => expect(prefetchPlugin).toHaveBeenCalled());

    expect(prefetchStudioItem).toHaveBeenCalledWith({
      id: 'n-queens',
      kind: 'problem',
      pluginId: 'n-queens',
    });
    expect(warmSurface).toHaveBeenCalledWith('problem', 'n-queens');
    expect(prefetchPlugin).toHaveBeenCalledWith('n-queens');
  });

  it('warms lesson surface kind when prefetching a reading by id', () => {
    getItem.mockReturnValue({ id: 'graphs-intro', kind: 'reading' });

    prefetchStudioItemById('graphs-intro', runtime);

    expect(prefetchStudioItem).toHaveBeenCalledWith({ id: 'graphs-intro', kind: 'reading' });
    expect(warmSurface).toHaveBeenCalledWith('reading', 'graphs-intro');
    expect(prefetchPlugin).not.toHaveBeenCalled();
  });

  it('does not guess a reading body when the catalog misses', () => {
    getItem.mockReturnValue(null);

    prefetchStudioItemById('unknown-id', runtime);

    expect(prefetchContentItem).not.toHaveBeenCalled();
  });

  it('warms a catalog miss once a later catalog can classify it', async () => {
    getItem.mockReturnValue(undefined);
    prefetchStudioItemById('prep-arrays-two-sum', runtime);
    expect(prefetchStudioItem).not.toHaveBeenCalled();

    getItem.mockReturnValue({
      id: 'prep-arrays-two-sum',
      kind: 'problem',
      pluginId: 'prep-arrays-two-sum',
    });
    setLiveCatalog({ courses: [], topics: [], items: [] } as never, 'static', runtime);

    await vi.waitFor(() =>
      expect(prefetchStudioItem).toHaveBeenCalledWith({
        id: 'prep-arrays-two-sum',
        kind: 'problem',
        pluginId: 'prep-arrays-two-sum',
      }),
    );
  });

  it('keeps only the latest catalog misses waiting for a classifying catalog', async () => {
    getItem.mockReturnValue(undefined);
    for (let i = 0; i < 80; i += 1) prefetchStudioItemById(`offline-miss-${i}`, runtime);

    getItem.mockImplementation((id: string) => ({ id, kind: 'reading' }));
    setLiveCatalog({ courses: [], topics: [], items: [] } as never, 'static', runtime);

    await vi.waitFor(() => expect(prefetchStudioItem).toHaveBeenCalled());
    const warmed = prefetchStudioItem.mock.calls.map(([item]) => (item as { id: string }).id);
    expect(warmed).toHaveLength(50);
    expect(warmed).toContain('offline-miss-79');
    expect(warmed).not.toContain('offline-miss-0');
  });

  it('does not warm a reading body for a legacy alias before the catalog lands', () => {
    getItem.mockReturnValue(undefined);

    prefetchStudioItemById('prep-sliding-window-minimum-window-substring', runtime);

    expect(prefetchContentItem).not.toHaveBeenCalled();
  });

  it('contains a rejected problem metadata prefetch', async () => {
    const item = new Proxy(
      { id: 'broken-problem', kind: 'problem' },
      {
        get(target, property, receiver) {
          if (property === 'pluginId') throw new Error('stale catalog payload');
          return Reflect.get(target, property, receiver);
        },
      },
    );
    getItem.mockReturnValue(item);

    prefetchStudioItemById('broken-problem', runtime);

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(warmSurface).toHaveBeenCalledWith('problem', 'broken-problem');
  });
});
