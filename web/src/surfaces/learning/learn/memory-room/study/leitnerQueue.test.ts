import { describe, expect, it } from 'vitest';
import {
  MEMORY_ROOM_LEITNER_INTERVALS_DAYS,
  leitnerDaysUntilDue,
  leitnerStateFor,
  recallAgo,
} from './leitnerQueue';
import type { MemoryRoomRecallAttempt, MemoryRoomRecallGrade } from './recallGrades';

const DAY_MS = 24 * 60 * 60 * 1000;

function attempt(at: number, grades: readonly (MemoryRoomRecallGrade | null)[]) {
  return { at, grades } as MemoryRoomRecallAttempt;
}

const CLEAN: readonly MemoryRoomRecallGrade[] = ['got', 'got', 'got', 'got'];
const MISSED: readonly MemoryRoomRecallGrade[] = ['got', 'missed', 'got', 'got'];

describe('leitnerStateFor', () => {
  it('gives an ungraded room no schedule at all', () => {
    expect(leitnerStateFor([])).toBeNull();
    // A half-graded session is not evidence either way.
    expect(leitnerStateFor([attempt(1, ['got', null, null, null])])).toBeNull();
    expect(leitnerStateFor([attempt(1, ['got', 'missed', null, null])])).toBeNull();
  });

  it('promotes a clean attempt and demotes a miss', () => {
    expect(leitnerStateFor([attempt(1, CLEAN)])).toEqual({
      box: 2,
      intervalDays: 2,
      reviewedAt: 1,
    });
    expect(leitnerStateFor([attempt(1, MISSED)])).toEqual({
      box: 1,
      intervalDays: 1,
      reviewedAt: 1,
    });
    expect(leitnerStateFor([attempt(1, CLEAN), attempt(2, CLEAN), attempt(3, MISSED)])).toEqual({
      box: 2,
      intervalDays: 2,
      reviewedAt: 3,
    });
  });

  it('caps at the last box and floors at the first', () => {
    const climbs = Array.from({ length: 9 }, (_, index) => attempt(index + 1, CLEAN));
    expect(leitnerStateFor(climbs)).toEqual({
      box: MEMORY_ROOM_LEITNER_INTERVALS_DAYS.length,
      intervalDays: 13,
      reviewedAt: 9,
    });

    const falls = [attempt(1, MISSED), attempt(2, MISSED), attempt(3, MISSED)];
    expect(leitnerStateFor(falls)).toEqual({ box: 1, intervalDays: 1, reviewedAt: 3 });
  });

  it('ignores half-graded sessions between scored ones, clock included', () => {
    const state = leitnerStateFor([
      attempt(1, CLEAN),
      // An abandoned session must not reset the review clock — the room was
      // not rebuilt, only peeked at.
      attempt(50, ['got', 'missed', null, null]),
    ]);
    expect(state).toEqual({ box: 2, intervalDays: 2, reviewedAt: 1 });
  });

  it('replays by time even when an amended session sits at the log tail', () => {
    // recordRecallAttempt moves an amended attempt to the tail; the box must
    // read history in the order it happened, not the order it was written.
    const state = leitnerStateFor([attempt(20, MISSED), attempt(10, CLEAN)]);
    expect(state).toEqual({ box: 1, intervalDays: 1, reviewedAt: 20 });
  });
});

describe('leitnerDaysUntilDue', () => {
  it('is day-granular: graded late yesterday, due any time today', () => {
    const now = new Date(2026, 7, 25, 8, 0).getTime();
    const lateYesterday = new Date(2026, 7, 24, 23, 30).getTime();
    const state = leitnerStateFor([attempt(lateYesterday, MISSED)])!;
    expect(leitnerDaysUntilDue(state, now)).toBe(0);
  });

  it('keeps a room graded this morning off the queue until its interval passes', () => {
    const now = new Date(2026, 7, 25, 20, 0).getTime();
    const thisMorning = new Date(2026, 7, 25, 7, 0).getTime();
    expect(leitnerDaysUntilDue(leitnerStateFor([attempt(thisMorning, MISSED)])!, now)).toBe(1);
    expect(leitnerDaysUntilDue(leitnerStateFor([attempt(thisMorning, CLEAN)])!, now)).toBe(2);
  });

  it('calls a recall from earlier the same calendar day today', () => {
    const late = new Date(2026, 7, 25, 23, 30).getTime();
    const early = new Date(2026, 7, 25, 0, 10).getTime();
    const yesterday = new Date(2026, 7, 24, 23, 50).getTime();
    expect(recallAgo(early, late)).toBe('today');
    expect(recallAgo(yesterday, late)).toBe('yesterday');
  });

  it('reports overdue rooms as due, not owing back-reviews', () => {
    const now = new Date(2026, 7, 25, 12, 0).getTime();
    const state = leitnerStateFor([attempt(now - 6 * DAY_MS, CLEAN)])!;
    expect(leitnerDaysUntilDue(state, now)).toBeLessThanOrEqual(0);
  });
});
