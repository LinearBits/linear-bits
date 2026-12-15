import { describe, expect, it } from 'vitest';
import { LEARNING_BADGES, badgeStatuses } from './achievements';
import type { XpAward, XpData } from './xp';

function ledger(...awards: XpAward[]): XpData {
  return { awards: Object.fromEntries(awards.map((award) => [award.key, award])) };
}

function solved(id: string, at: number): XpAward {
  return { key: `solved:${id}`, kind: 'solved', xp: 50, at };
}

describe('badgeStatuses', () => {
  it('reports every badge locked on an empty ledger', () => {
    const statuses = badgeStatuses({ awards: {} });
    expect(statuses).toHaveLength(LEARNING_BADGES.length);
    expect(statuses.every((badge) => !badge.earned)).toBe(true);
    expect(statuses[0]?.progress).toBe(0);
  });

  it('earns a threshold badge and stamps the award that tipped it over', () => {
    const statuses = badgeStatuses(ledger(solved('a', 10), solved('b', 30), solved('c', 20)));
    const first = statuses.find((badge) => badge.id === 'first-solve');
    expect(first?.earned).toBe(true);
    // Earliest of the three, because one solve is enough.
    expect(first?.earnedAt).toBe(10);
  });

  it('caps reported progress at the threshold', () => {
    const statuses = badgeStatuses(ledger(solved('a', 1), solved('b', 2), solved('c', 3)));
    expect(statuses.find((badge) => badge.id === 'first-solve')?.progress).toBe(1);
    expect(statuses.find((badge) => badge.id === 'ten-solves')?.progress).toBe(3);
  });

  it('matches streak badges on their exact milestone key', () => {
    const statuses = badgeStatuses(ledger({ key: 'streak:7', kind: 'streak', xp: 100, at: 5 }));
    expect(statuses.find((badge) => badge.id === 'week-streak')?.earned).toBe(true);
    expect(statuses.find((badge) => badge.id === 'month-streak')?.earned).toBe(false);
  });

  it('earns each award family independently', () => {
    const statuses = badgeStatuses(
      ledger(solved('a', 10), { key: 'course:arrays', kind: 'course', xp: 200, at: 50 }),
    );
    expect(statuses.find((badge) => badge.id === 'course-complete')?.earned).toBe(true);
    expect(statuses.find((badge) => badge.id === 'daily-week')?.earned).toBe(false);
    expect(statuses.find((badge) => badge.id === 'recall-ten')?.progress).toBe(0);
  });
});
