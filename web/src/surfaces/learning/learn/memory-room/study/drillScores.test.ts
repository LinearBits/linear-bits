/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  MEMORY_ROOM_DRILL_SCORES_KEY,
  bestDrillScore,
  drillScoresFor,
  drillWeakness,
  recordDrillScore,
  resetMemoryRoomDrillScoresForTests,
  useDrillScores,
  type MemoryRoomDrillScore,
} from './drillScores';

function score(patch: Partial<MemoryRoomDrillScore> = {}): MemoryRoomDrillScore {
  return { at: 1_000, kind: 'dots', score: 1, rounds: 4, ...patch };
}

afterEach(() => {
  resetMemoryRoomDrillScoresForTests();
});

describe('drillScores', () => {
  it('keeps a free drill score out of saved history', () => {
    recordDrillScore('two-sum', score(), false);
    expect(localStorage.getItem(MEMORY_ROOM_DRILL_SCORES_KEY)).toBeNull();
    expect(drillScoresFor('two-sum')).toEqual([]);
  });

  it("keeps a room's scores identity across writes to other rooms", () => {
    const { result } = renderHook(() => useDrillScores('two-sum'));
    act(() => recordDrillScore('two-sum', score({ at: 1 })));
    const held = result.current;
    expect(held).toHaveLength(1);

    act(() => recordDrillScore('three-sum', score({ at: 2 })));
    expect(result.current).toBe(held);

    act(() => recordDrillScore('two-sum', score({ at: 3, score: 0.5 })));
    expect(result.current).not.toBe(held);
    expect(result.current.map((row) => row.at)).toEqual([1, 3]);
  });

  it('does not serve a log whose key was removed after the last write', () => {
    const first = renderHook(() => useDrillScores('two-sum'));
    act(() => recordDrillScore('two-sum', score({ at: 1 })));
    expect(first.result.current).toHaveLength(1);
    first.unmount();

    recordDrillScore('two-sum', score({ at: 2 }));
    // Account cleanup removes the key before anything re-reads it.
    localStorage.removeItem(MEMORY_ROOM_DRILL_SCORES_KEY);

    const { result } = renderHook(() => useDrillScores('two-sum'));
    expect(result.current).toEqual([]);
  });

  it('records and reads back an attempt', () => {
    recordDrillScore('two-sum', score({ score: 0.75, ms: 4_200 }));
    const [only] = drillScoresFor('two-sum');
    expect(only?.score).toBe(0.75);
    expect(only?.ms).toBe(4_200);
    expect(drillScoresFor('nothing-here')).toEqual([]);
  });

  it('keeps only the last twenty attempts per room', () => {
    for (let index = 0; index < 25; index += 1) {
      recordDrillScore('two-sum', score({ at: index, score: index / 100 }));
    }
    const scores = drillScoresFor('two-sum');
    expect(scores).toHaveLength(20);
    expect(scores[0]?.at).toBe(5);
    expect(scores[19]?.at).toBe(24);
  });

  it('ignores rows that are not scores, without discarding the good ones', () => {
    localStorage.setItem(
      MEMORY_ROOM_DRILL_SCORES_KEY,
      JSON.stringify({
        'two-sum': [
          { at: 1, kind: 'dots', score: 0.5, rounds: 2 },
          { at: 2, kind: 'nonsense', score: 1, rounds: 1 },
          { at: 3, score: 1, rounds: 1 },
          'not an object',
        ],
        'bad-room': 'not an array',
      }),
    );
    expect(drillScoresFor('two-sum')).toHaveLength(1);
    expect(drillScoresFor('bad-room')).toEqual([]);
  });

  it('survives unparseable storage', () => {
    localStorage.setItem(MEMORY_ROOM_DRILL_SCORES_KEY, '{{{');
    expect(drillScoresFor('two-sum')).toEqual([]);
  });

  it('reads the best score per drill kind, not across kinds', () => {
    recordDrillScore('two-sum', score({ kind: 'dots', score: 0.4 }));
    recordDrillScore('two-sum', score({ kind: 'dots', score: 0.9 }));
    recordDrillScore('two-sum', score({ kind: 'pairs', score: 0.6 }));
    const scores = drillScoresFor('two-sum');
    expect(bestDrillScore(scores, 'dots')?.score).toBe(0.9);
    expect(bestDrillScore(scores, 'pairs')?.score).toBe(0.6);
    expect(bestDrillScore(scores, 'blitz')).toBeNull();
  });

  it('reports weakness over the recent window, and nothing for an unprobed room', () => {
    expect(drillWeakness([])).toBeNull();
    // Six attempts: the first is outside the five-attempt window and must not
    // drag the average, or one bad night condemns a room forever.
    recordDrillScore('two-sum', score({ at: 1, score: 0 }));
    for (let index = 2; index <= 6; index += 1) {
      recordDrillScore('two-sum', score({ at: index, score: 1 }));
    }
    expect(drillWeakness(drillScoresFor('two-sum'))).toBe(0);
  });

  it('evicts the least recently scored room, not the first written', () => {
    // The oldest KEY, kept fresh, must outlive a newer key that went quiet.
    recordDrillScore('written-first', score({ at: 10_000 }));
    for (let index = 0; index < 400; index += 1) {
      recordDrillScore(`filler-${index}`, score({ at: 5_000 + index }));
    }
    expect(drillScoresFor('written-first')).toHaveLength(1);
    expect(drillScoresFor('filler-0')).toEqual([]);
  });

  it('ignores a write with no room', () => {
    recordDrillScore('', score());
    expect(localStorage.getItem(MEMORY_ROOM_DRILL_SCORES_KEY)).toBeNull();
  });

  it('reads, writes and folds a legacy alias room under its curated id', () => {
    localStorage.setItem(
      MEMORY_ROOM_DRILL_SCORES_KEY,
      JSON.stringify({
        'imp-26-subsets': [score({ at: 1_000 }), score({ at: 3_000, kind: 'pairs' })],
        subsets: [score({ at: 2_000 }), score({ at: 3_000, kind: 'pairs' })],
      }),
    );

    const runtime = createTestRuntime();
    expect(drillScoresFor('subsets', runtime).map((held) => held.at)).toEqual([
      1_000, 2_000, 3_000,
    ]);
    expect(drillScoresFor('imp-26-subsets', runtime)).toBe(drillScoresFor('subsets', runtime));

    recordDrillScore('imp-26-subsets', score({ at: 4_000 }));
    expect(renderHook(() => useDrillScores('subsets')).result.current).toHaveLength(4);
    expect(Object.keys(JSON.parse(localStorage.getItem(MEMORY_ROOM_DRILL_SCORES_KEY)!))).toEqual([
      'subsets',
    ]);
  });
});
