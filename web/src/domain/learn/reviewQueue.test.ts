import { describe, expect, it } from 'vitest';
import { dueCount, reviewQueue } from './reviewQueue';
import type { ReviewCard } from './ports';

const NOW = 1_700_000_000_000;

const cardDueAt = (due: number): ReviewCard => ({ due, stability: 5, reps: 2 });

const cards: Record<string, ReviewCard> = {
  fresh: cardDueAt(NOW + 1000),
  overdue: cardDueAt(NOW - 2000),
  mostOverdue: cardDueAt(NOW - 5000),
  justDue: cardDueAt(NOW),
};

describe('reviewQueue', () => {
  it('returns only due ids, most overdue first', () => {
    expect(reviewQueue(cards, NOW)).toEqual(['mostOverdue', 'overdue', 'justDue']);
  });

  it('treats a card due exactly now as due', () => {
    expect(reviewQueue({ justDue: cardDueAt(NOW) }, NOW)).toEqual(['justDue']);
  });

  it('caps the queue at the limit', () => {
    expect(reviewQueue(cards, NOW, 2)).toEqual(['mostOverdue', 'overdue']);
    expect(reviewQueue(cards, NOW, 0)).toEqual([]);
  });

  it('is empty when nothing is due', () => {
    expect(reviewQueue({ fresh: cardDueAt(NOW + 1) }, NOW)).toEqual([]);
    expect(reviewQueue({}, NOW)).toEqual([]);
  });
});

describe('dueCount', () => {
  it('counts due cards without sorting', () => {
    expect(dueCount(cards, NOW)).toBe(3);
    expect(dueCount({}, NOW)).toBe(0);
  });
});
