// @vitest-environment happy-dom

import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { isDojoLevelUnlocked, type DojoProgress } from '@/store/dojo/dojoProgress';
import { useDojoNavLevels } from './dojoNav';

const LEVELS = [
  { id: 'a', title: 'A' },
  { id: 'b', title: 'B' },
  { id: 'c', title: 'C' },
];
const IDS = LEVELS.map((level) => level.id);

describe('useDojoNavLevels', () => {
  it('matches the store unlock rule and keeps its identity until the inputs change', () => {
    const progress: DojoProgress = { levels: { a: { completed: true, bestMoves: 3, stars: 2 } } };
    const { result, rerender } = renderHook(
      ({ p }: { p: DojoProgress }) => useDojoNavLevels(LEVELS, IDS, p),
      { initialProps: { p: progress } },
    );

    expect(result.current).toEqual(
      LEVELS.map((level, index) => ({
        ...level,
        index,
        unlocked: isDojoLevelUnlocked(IDS, index, progress),
        completed: index === 0,
        stars: index === 0 ? 2 : 0,
      })),
    );
    expect(result.current.map((level) => level.unlocked)).toEqual([true, true, false]);

    const first = result.current;
    rerender({ p: progress });
    expect(result.current).toBe(first);

    const next = { levels: { ...progress.levels, b: { completed: true, bestMoves: 1, stars: 3 } } };
    rerender({ p: next });
    expect(result.current).not.toBe(first);
    expect(result.current.map((level) => level.unlocked)).toEqual([true, true, true]);
  });
});
