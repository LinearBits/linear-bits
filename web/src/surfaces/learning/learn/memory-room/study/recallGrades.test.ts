/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  MEMORY_ROOM_RECALL_LOG_KEY,
  recallAttemptsFor,
  recallStreak,
  recordRecallAttempt,
  resetMemoryRoomRecallLogForTests,
  useRecallAttempts,
  useRecallLog,
} from './recallGrades';

afterEach(() => {
  resetMemoryRoomRecallLogForTests();
  localStorage.clear();
});

describe('recallGrades', () => {
  it('keeps a free recall session in memory without touching saved attempts', () => {
    const attempt = { at: 1000, grades: ['got', null, null, null] as const };
    recordRecallAttempt('two-sum', attempt, false);
    expect(localStorage.getItem(MEMORY_ROOM_RECALL_LOG_KEY)).toBeNull();
    expect(recallAttemptsFor('two-sum')).toEqual([]);
    expect(renderHook(() => useRecallLog()).result.current).toEqual({});
  });

  it("keeps a room's attempts identity across writes to other rooms, not across its own", () => {
    const { result } = renderHook(() => useRecallAttempts('two-sum-sorted'));
    act(() =>
      recordRecallAttempt('two-sum-sorted', { at: 1000, grades: ['got', null, null, null] }),
    );
    const held = result.current;
    expect(held).toHaveLength(1);

    act(() => recordRecallAttempt('three-sum', { at: 2000, grades: ['got', null, null, null] }));
    expect(result.current).toBe(held);

    // Amending the same session keeps its start time; it is still a change.
    act(() =>
      recordRecallAttempt('two-sum-sorted', { at: 1000, grades: ['got', 'missed', null, null] }),
    );
    expect(result.current).not.toBe(held);
    expect(result.current[0]!.grades).toEqual(['got', 'missed', null, null]);
  });

  it('records an attempt and amends the same session on a repeated start time', () => {
    recordRecallAttempt('two-sum-sorted', { at: 1000, grades: ['got', null, null, null] });
    recordRecallAttempt('two-sum-sorted', { at: 1000, grades: ['got', 'missed', null, null] });
    recordRecallAttempt('two-sum-sorted', { at: 2000, grades: ['got', 'got', 'got', 'got'] });

    const attempts = recallAttemptsFor('two-sum-sorted');
    expect(attempts).toHaveLength(2);
    expect(attempts[0]!.grades).toEqual(['got', 'missed', null, null]);
    expect(attempts[1]!.at).toBe(2000);
  });

  it('counts only fully-graded clean attempts, broken by a miss or a partial run', () => {
    expect(recallStreak([])).toBe(0);
    expect(
      recallStreak([
        { at: 1, grades: ['missed', 'got', 'got', 'got'] },
        { at: 2, grades: ['got', 'got', 'got', 'got'] },
        { at: 3, grades: ['got', 'got', 'got', 'got'] },
      ]),
    ).toBe(2);
    // A partial attempt is not clean — one lucky answer is not a rebuilt room.
    expect(recallStreak([{ at: 1, grades: ['got', null, null, null] }])).toBe(0);
    expect(recallStreak([{ at: 1, grades: [null, null, null, null] }])).toBe(0);
    expect(
      recallStreak([
        { at: 1, grades: ['got', 'got', 'got', 'got'] },
        { at: 2, grades: ['got', 'missed', 'got', 'got'] },
      ]),
    ).toBe(0);
  });

  it('survives garbage in storage without reaching state', () => {
    localStorage.setItem(MEMORY_ROOM_RECALL_LOG_KEY, 'not json at all');
    expect(recallAttemptsFor('two-sum-sorted')).toEqual([]);

    localStorage.setItem(
      MEMORY_ROOM_RECALL_LOG_KEY,
      JSON.stringify({ 'two-sum-sorted': [{ at: 'wrong', grades: ['got'] }, 7] }),
    );
    expect(recallAttemptsFor('two-sum-sorted')).toEqual([]);

    // A valid attempt beside broken ones survives.
    localStorage.setItem(
      MEMORY_ROOM_RECALL_LOG_KEY,
      JSON.stringify({
        'two-sum-sorted': [{ at: 5, grades: ['got', null, null, null] }, { bad: true }],
      }),
    );
    expect(recallAttemptsFor('two-sum-sorted')).toHaveLength(1);
  });

  it('keeps at most twenty attempts per room', () => {
    for (let index = 0; index < 25; index += 1) {
      recordRecallAttempt('two-sum-sorted', { at: index, grades: ['got', null, null, null] });
    }
    const attempts = recallAttemptsFor('two-sum-sorted');
    expect(attempts).toHaveLength(20);
    expect(attempts[0]!.at).toBe(5);
  });

  it('reads, writes and folds a legacy alias room under its curated id', () => {
    // An older client filed one attempt under the legacy alias `imp-26-subsets`.
    localStorage.setItem(
      MEMORY_ROOM_RECALL_LOG_KEY,
      JSON.stringify({
        'imp-26-subsets': [
          { at: 1000, grades: ['got', null, null, null], u: 1000 },
          { at: 500, grades: ['missed', null, null, null], u: 500 },
        ],
        subsets: [{ at: 1000, grades: ['got', 'got', null, null], u: 2000 }],
      }),
    );

    // One record per session (the later write wins), in time order, under the curated id.
    expect(recallAttemptsFor('subsets')).toEqual([
      { at: 500, grades: ['missed', null, null, null] },
      { at: 1000, grades: ['got', 'got', null, null] },
    ]);
    expect(recallAttemptsFor('imp-26-subsets')).toEqual(recallAttemptsFor('subsets'));
    expect(Object.keys(renderHook(() => useRecallLog()).result.current)).toEqual(['subsets']);

    // A grade filed from the alias door lands with the rest, and the next write
    // stores the folded log.
    recordRecallAttempt('imp-26-subsets', { at: 3000, grades: ['got', null, null, null] });
    expect(renderHook(() => useRecallAttempts('subsets')).result.current).toHaveLength(3);
    expect(Object.keys(JSON.parse(localStorage.getItem(MEMORY_ROOM_RECALL_LOG_KEY)!))).toEqual([
      'subsets',
    ]);
  });
});
