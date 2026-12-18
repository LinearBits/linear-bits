// @vitest-environment happy-dom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Catalog } from '@/content/catalog';
import type { Item } from '@/content/types';

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useIsPracticeBlocked: () => (itemId: string) => itemId === 'pro-problem',
}));
vi.mock('@/store/study', () => ({ useMinuteTick: () => 0 }));

import { DashboardAnalyticsSuite } from './DashboardAnalyticsSuite';
import { computeSkillRadar } from './analyticsData';

function problem(id: string, title: string): Item {
  return { id, title, kind: 'problem', pluginId: id, difficulty: 'Easy', tags: ['arrays'] } as Item;
}

const items = [problem('free-problem', 'Free Problem'), problem('pro-problem', 'Pro Problem')];
const catalog = {
  items,
  getItem: (id: string) => items.find((item) => item.id === id),
} as unknown as Catalog;

describe('DashboardAnalyticsSuite launchers', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('never deals a problem the viewer cannot open', () => {
    vi.useFakeTimers();
    // Every roll lands on the last pool entry — the locked problem, before the fix.
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const onOpenProblem = vi.fn();
    render(
      <DashboardAnalyticsSuite
        catalog={catalog}
        progress={{
          stats: {
            'pro-problem': { attempts: 4, correct: 0, streak: 0, bestStreak: 0, mastered: false },
            'free-problem': { attempts: 4, correct: 3, streak: 1, bestStreak: 2, mastered: false },
          },
          mistakes: [],
        }}
        onOpenProblem={onOpenProblem}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Surprise Me/i }));
    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(screen.getByText('Free Problem')).toBeTruthy();
    expect(screen.queryByText('Pro Problem')).toBeNull();

    // The weak spot is the worst problem the viewer can still work.
    fireEvent.click(screen.getByRole('button', { name: /Attack Weak Spot/i }));
    expect(onOpenProblem).toHaveBeenCalledWith('free-problem');
  });

  it('computes single-pass skill radar parity across multi-domain problems without scanning unpracticed tags', () => {
    let unpracticedTagReads = 0;
    const unpracticedTags = new Proxy(['arrays', 'dp'], {
      get(target, prop, receiver) {
        unpracticedTagReads += 1;
        return Reflect.get(target, prop, receiver);
      },
    });
    const radarItems: Item[] = [
      {
        id: 'p-arr-dp',
        title: 'Subarray DP',
        kind: 'problem',
        pluginId: 'p-arr-dp',
        tags: ['  Array ', 'two-pointers', 'DP'],
      } as Item,
      {
        id: 'p-graph',
        title: 'BFS Grid',
        kind: 'problem',
        pluginId: 'p-graph',
        tags: ['bfs', 'Binary-Search'],
      } as Item,
      {
        id: 'lesson-ignored',
        title: 'Lesson With Tags',
        kind: 'reading',
        tags: ['dp', 'bfs'],
      } as Item,
      {
        id: 'unpracticed-problem',
        title: 'Never Touched',
        kind: 'problem',
        pluginId: 'unpracticed-problem',
        tags: unpracticedTags,
      } as Item,
    ];
    const radarCatalog = {
      items: radarItems,
      getItem: (id: string) => radarItems.find((i) => i.id === id),
    } as unknown as Catalog;

    const axes = computeSkillRadar(radarCatalog, {
      stats: {
        'p-arr-dp': { attempts: 4, correct: 3, streak: 1, bestStreak: 2, mastered: false },
        'p-graph': {
          attempts: 0,
          correct: 0,
          streak: 0,
          bestStreak: 0,
          mastered: false,
          runPassed: true,
        },
        'lesson-ignored': { attempts: 5, correct: 5, streak: 5, bestStreak: 5, mastered: true },
      },
      mistakes: [],
    });

    expect(unpracticedTagReads).toBeLessThanOrEqual(1); // at most `.length` check, zero tag iterations
    expect(axes).toEqual([
      { axis: 'Arrays & Strings', learnerScore: 75, targetBenchmark: 85 },
      { axis: 'Dynamic Prog.', learnerScore: 75, targetBenchmark: 80 },
      { axis: 'Graphs & Trees', learnerScore: 100, targetBenchmark: 85 },
      { axis: 'Heaps & Stacks', learnerScore: 0, targetBenchmark: 80 },
      { axis: 'Binary Search', learnerScore: 100, targetBenchmark: 90 },
      { axis: 'Math & Bitwise', learnerScore: 0, targetBenchmark: 75 },
    ]);
  });
});
