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
});
