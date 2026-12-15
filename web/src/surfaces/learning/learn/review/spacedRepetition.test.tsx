import { describe, expect, it } from 'vitest';
import {
  calculateSM2,
  buildSessionBatchPayload,
  INITIAL_SM2_ITEM,
  type SM2Item,
  type ReviewSessionOutcome,
} from './index';

describe('spacedRepetition SM-2 logic', () => {
  it('schedules initial review correctly on first success', () => {
    const next = calculateSM2(INITIAL_SM2_ITEM, 'good', 100000);
    expect(next.repetition).toBe(1);
    expect(next.intervalDays).toBe(1);
    expect(next.dueDate).toBe(100000 + 24 * 60 * 60 * 1000);
  });

  it('advances interval to 6 days on second success', () => {
    const first = calculateSM2(INITIAL_SM2_ITEM, 'good', 100000);
    const second = calculateSM2(first, 'good', 200000);
    expect(second.repetition).toBe(2);
    expect(second.intervalDays).toBe(6);
  });

  it('resets repetition and interval on again rating and clamps EF to at least 1.3', () => {
    const item: SM2Item = { repetition: 4, intervalDays: 30, easeFactor: 1.35, dueDate: 0 };
    const failed = calculateSM2(item, 'again', 100000);
    expect(failed.repetition).toBe(0);
    expect(failed.intervalDays).toBe(1);
    expect(failed.easeFactor).toBeGreaterThanOrEqual(1.3);
  });

  it('builds a single batch payload for multiple card outcomes', () => {
    const outcomes: ReviewSessionOutcome[] = [
      { cardId: 'c1', rating: 'good', timeSpentMs: 4000, nextDueDate: 1000 },
      { cardId: 'c2', rating: 'easy', timeSpentMs: 3000, nextDueDate: 2000 },
      { cardId: 'c3', rating: 'again', timeSpentMs: 5000, nextDueDate: 3000 },
    ];

    const summary = buildSessionBatchPayload(outcomes, 10);
    expect(summary.totalReviewed).toBe(3);
    expect(summary.correctCount).toBe(2);
    // c1: 10 + 2 = 12, c2: 10 + 5 = 15, c3: 10 + 0 = 10 -> total = 37
    expect(summary.xpEarned).toBe(37);
    expect(summary.streakIncremented).toBe(true);
  });
});
