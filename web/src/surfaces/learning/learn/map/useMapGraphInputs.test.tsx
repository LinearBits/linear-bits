// @vitest-environment happy-dom

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCatalog } from '@/content/catalog';
import { setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog } from '@/content/staticCatalog';
import { recordCheckpoint } from '@/store/persistence/assessments';

// Entitled by default (RunStudioBody.test precedent); flipped per test.
const memorizationState = { allowed: true, resolved: true };
vi.mock('@/surfaces/learning/learn/premium/useMemorizationEntitlement', () => ({
  useMemorizationEntitlement: () => ({
    allowed: memorizationState.allowed,
    resolved: memorizationState.resolved,
  }),
}));

const lockVerdictState = { lockedId: null as string | null };
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemVerdict: () => (itemId: string) =>
    itemId === lockVerdictState.lockedId ? { locked: true, reason: 'sign-in' } : { locked: false },
}));

let srsCards = {
  'bubble-sort': { problemId: 'bubble-sort', due: Date.now() - 1000, intervalDays: 1, reps: 2 },
};
vi.mock('@/store/persistence', async () => {
  const actual = await vi.importActual<typeof import('@/store/persistence')>('@/store/persistence');
  return {
    ...actual,
    useProgressStats: () => ({}),
    useSrsData: () => ({ cards: srsCards }),
  };
});

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ activeItemId: null, problemFocused: false }),
}));

import { useMapGraphInputs } from './useMapGraphInputs';

describe('useMapGraphInputs reviewDue memorization gate', () => {
  beforeEach(() => {
    setLiveCatalog(staticCatalog, 'static');
    memorizationState.allowed = true;
    memorizationState.resolved = true;
    lockVerdictState.lockedId = null;
  });

  it('flags due cards when entitled', () => {
    const { result } = renderHook(() => useMapGraphInputs());
    expect(result.current.reviewDue('bubble-sort')).toBe(true);
  });

  it('updates the graph when a review comes due without a progress write', () => {
    vi.useFakeTimers();
    const previous = srsCards;
    srsCards = { 'bubble-sort': { ...srsCards['bubble-sort'], due: Date.now() + 20_000 } };
    const { result, unmount } = renderHook(() => useMapGraphInputs());
    try {
      const before = result.current;
      expect(before.reviewDue('bubble-sort')).toBe(false);
      act(() => vi.advanceTimersByTime(60_000));
      expect(result.current).not.toBe(before);
      expect(result.current.reviewDue('bubble-sort')).toBe(true);
    } finally {
      unmount();
      srsCards = previous;
      vi.useRealTimers();
    }
  });

  it('never flags due cards when locked, leaving other predicates intact', () => {
    memorizationState.allowed = false;
    const { result } = renderHook(() => useMapGraphInputs());
    expect(result.current.reviewDue('bubble-sort')).toBe(false);
    // Proficiency still reads the same review card — mastery signals stay free.
    expect(result.current.proficiency('bubble-sort')).toBeGreaterThan(0);
  });

  it('threads the shared paywall verdict so map badges match the other list surfaces', () => {
    // Static-catalog guest: the verdict, not painted bits, decides the lock —
    // this is what puts a sign-in affordance on locked map cards.
    lockVerdictState.lockedId = 'bubble-sort';
    const { result } = renderHook(() => useMapGraphInputs());
    expect(result.current.lockVerdict('bubble-sort')).toEqual({
      locked: true,
      reason: 'sign-in',
    });
    expect(result.current.lockVerdict('other')).toEqual({ locked: false });
  });
});

describe('useMapGraphInputs attempted', () => {
  it('counts a failed checkpoint as started work, as the Library does', () => {
    setLiveCatalog(
      buildCatalog([
        {
          id: 'strings',
          title: 'Strings',
          topics: [
            {
              id: 'strings-assessment',
              title: 'Checkpoint',
              items: [
                {
                  id: 'strings-checkpoint',
                  kind: 'quiz',
                  title: 'Strings checkpoint',
                  curriculumRole: 'assessment',
                  requiredForCompletion: true,
                },
              ],
            },
          ],
        },
      ]),
      'api',
    );
    try {
      const { result, rerender } = renderHook(() => useMapGraphInputs());
      expect(result.current.attempted('strings-checkpoint')).toBe(false);

      act(() => {
        recordCheckpoint('strings-checkpoint', 60, 100);
      });
      rerender();
      expect(result.current.attempted('strings-checkpoint')).toBe(true);
      expect(result.current.isComplete('strings-checkpoint')).toBe(false);
    } finally {
      setLiveCatalog(staticCatalog, 'static');
    }
  });
});
