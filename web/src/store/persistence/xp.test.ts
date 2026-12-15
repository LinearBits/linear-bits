/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_NS } from '@/store/storageKeys';
import {
  XP_PER_LEVEL,
  XP_VALUES,
  activateXpAudience,
  bestDayStreak,
  deriveXpAwards,
  mergeXp,
  reconcileXp,
  serverLevelProgress,
  totalXp,
  resetXpForTests,
  xpLevel,
  xpLevelProgress,
  xpSnapshotForTests,
  type ProgressionSignals,
  type XpData,
} from './xp';

const EMPTY_SIGNALS: ProgressionSignals = {
  solvedIds: [],
  reviewReps: {},
  bestDayStreak: 0,
  completedDailyDates: [],
  completedCourseIds: [],
};

beforeEach(() => {
  localStorage.clear();
  resetXpForTests();
});

function ledger(awards: ReturnType<typeof deriveXpAwards>): XpData {
  return { awards: Object.fromEntries(awards.map((award) => [award.key, award])) };
}

describe('bestDayStreak', () => {
  it('finds the longest run anywhere in the activity map', () => {
    const days = {
      '2026-07-01': 1,
      '2026-07-02': 2,
      '2026-07-03': 1,
      // gap
      '2026-07-10': 1,
    };
    expect(bestDayStreak(days)).toBe(3);
  });

  it('ignores days with no recorded activity', () => {
    expect(bestDayStreak({ '2026-07-01': 0, '2026-07-02': 1 })).toBe(1);
  });

  it('is 0 with no activity at all', () => {
    expect(bestDayStreak({})).toBe(0);
  });
});

describe('deriveXpAwards', () => {
  it('awards one keyed row per solved problem', () => {
    const awards = deriveXpAwards({ ...EMPTY_SIGNALS, solvedIds: ['a', 'b'] }, 100);
    expect(awards.map((award) => award.key)).toEqual(['solved:a', 'solved:b']);
    expect(awards[0]).toMatchObject({ kind: 'solved', xp: XP_VALUES.solved, at: 100 });
  });

  it('scales review XP with repetitions but keeps one row per card', () => {
    const awards = deriveXpAwards({ ...EMPTY_SIGNALS, reviewReps: { a: 3 } }, 100);
    expect(awards).toHaveLength(1);
    expect(awards[0]?.xp).toBe(XP_VALUES.review * 3);
  });

  it('caps repetitions so one over-drilled card cannot out-earn a course', () => {
    const awards = deriveXpAwards({ ...EMPTY_SIGNALS, reviewReps: { a: 5_000 } }, 100);
    expect(awards[0]?.xp).toBe(XP_VALUES.review * 50);
  });

  it('awards every streak milestone the best-ever streak has passed', () => {
    const awards = deriveXpAwards({ ...EMPTY_SIGNALS, bestDayStreak: 30 }, 100);
    expect(awards.map((award) => award.key)).toEqual(['streak:7', 'streak:30']);
  });

  it('awards each completed daily and each finished course', () => {
    const awards = deriveXpAwards(
      {
        ...EMPTY_SIGNALS,
        completedDailyDates: ['2026-07-01'],
        completedCourseIds: ['arrays'],
      },
      100,
    );
    expect(awards.map((award) => award.key)).toEqual(['daily:2026-07-01', 'course:arrays']);
  });

  it('is idempotent: the same state always yields the same keys and XP', () => {
    const signals: ProgressionSignals = {
      solvedIds: ['a'],
      reviewReps: { a: 2 },
      bestDayStreak: 7,
      completedDailyDates: ['2026-07-01'],
      completedCourseIds: ['arrays'],
    };
    const first = totalXp(ledger(deriveXpAwards(signals, 1)));
    const second = totalXp(
      mergeXp(ledger(deriveXpAwards(signals, 1)), ledger(deriveXpAwards(signals, 2))),
    );
    expect(second).toBe(first);
  });
});

describe('mergeXp', () => {
  it('keeps the earliest observation and the larger XP', () => {
    const local: XpData = {
      awards: { 'review:a': { key: 'review:a', kind: 'review', xp: 10, at: 5 } },
    };
    const remote: XpData = {
      awards: { 'review:a': { key: 'review:a', kind: 'review', xp: 30, at: 2 } },
    };
    expect(mergeXp(local, remote).awards['review:a']).toEqual({
      key: 'review:a',
      kind: 'review',
      xp: 30,
      at: 2,
    });
  });

  it('adopts awards the local ledger has never seen', () => {
    const remote: XpData = {
      awards: { 'solved:z': { key: 'solved:z', kind: 'solved', xp: 50, at: 9 } },
    };
    expect(mergeXp({ awards: {} }, remote).awards['solved:z']?.xp).toBe(50);
  });

  it('never double-counts an award present on both sides', () => {
    const award = { key: 'solved:a', kind: 'solved' as const, xp: 50, at: 1 };
    const merged = mergeXp({ awards: { 'solved:a': award } }, { awards: { 'solved:a': award } });
    expect(totalXp(merged)).toBe(50);
  });
});

describe('levels', () => {
  it('starts every learner on level 1', () => {
    expect(xpLevel(0)).toBe(1);
    expect(xpLevelProgress(0)).toEqual({ into: 0, span: XP_PER_LEVEL });
  });

  it('advances one level per XP_PER_LEVEL and reports progress into it', () => {
    expect(xpLevel(XP_PER_LEVEL)).toBe(2);
    expect(xpLevel(XP_PER_LEVEL * 3 + 10)).toBe(4);
    expect(xpLevelProgress(XP_PER_LEVEL + 40).into).toBe(40);
  });
});

describe('serverLevelProgress', () => {
  // `profiles.level` is `1 + floor(sqrt(xp / 100))`, so level n opens at
  // 100·(n−1)² XP: level 2 at 100, level 3 at 400, level 4 at 900.
  it('walks the server’s quadratic ladder, not the flat local one', () => {
    expect(serverLevelProgress(0, 1)).toEqual({ into: 0, span: 100 });
    expect(serverLevelProgress(150, 2)).toEqual({ into: 50, span: 300 });
    expect(serverLevelProgress(400, 3)).toEqual({ into: 0, span: 500 });
  });

  it('pins rather than overflows when the total outruns the level it was sent with', () => {
    const { into, span } = serverLevelProgress(10_000, 2);
    expect(into).toBe(span);
  });

  it('never reports negative progress', () => {
    expect(serverLevelProgress(0, 4).into).toBe(0);
  });

  it('treats a missing level as the first rung', () => {
    expect(serverLevelProgress(40, 0)).toEqual({ into: 40, span: 100 });
  });
});

describe('durable audience ownership', () => {
  it('persists one audience envelope per save', () => {
    const key = `${STORAGE_NS}:learner-xp`;
    const setItem = vi.spyOn(localStorage, 'setItem');

    activateXpAudience('account-a');
    reconcileXp({ ...EMPTY_SIGNALS, solvedIds: ['two-sum'] });

    const writes = setItem.mock.calls.filter(([k]) => k === key);
    expect(writes).toHaveLength(2); // activate + reconcile, one serialization each
    expect(JSON.parse(writes[1]?.[1] ?? '{}')).toEqual({
      version: 2,
      audience: { kind: 'account', userId: 'account-a' },
      data: xpSnapshotForTests(),
    });
  });

  it('quarantines an ambiguous raw pre-envelope ledger', async () => {
    const key = `${STORAGE_NS}:learner-xp`;
    localStorage.setItem(
      key,
      JSON.stringify(
        ledger([
          { key: 'solved:possibly-account-owned', kind: 'solved', xp: XP_VALUES.solved, at: 1 },
        ]),
      ),
    );

    vi.resetModules();
    const fresh = await import('./xp');
    expect(fresh.xpAudienceIsCurrent(null)).toBe(true);
    expect(fresh.xpSnapshotForTests()).toEqual({ awards: {} });
  });

  it('survives a cold module reload and clears A before B can use its ledger', async () => {
    activateXpAudience('account-a');
    reconcileXp({ ...EMPTY_SIGNALS, solvedIds: ['account-a-solve'] });
    expect(totalXp(xpSnapshotForTests())).toBe(XP_VALUES.solved);

    vi.resetModules();
    const fresh = await import('./xp');
    expect(fresh.xpAudienceIsCurrent('account-a')).toBe(true);
    expect(fresh.xpAudienceIsCurrent(null)).toBe(false);

    fresh.activateXpAudience('account-b');
    expect(fresh.totalXp(fresh.xpSnapshotForTests())).toBe(0);
    expect(fresh.xpAudienceIsCurrent('account-b')).toBe(true);
  });

  it('does not tear account ownership from its ledger when an account-switch write fails', async () => {
    const key = `${STORAGE_NS}:learner-xp`;
    activateXpAudience('account-a');
    reconcileXp({ ...EMPTY_SIGNALS, solvedIds: ['account-a-solve'] });
    const before = localStorage.getItem(key);
    const realSetItem = localStorage.setItem.bind(localStorage);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation((storageKey, value) => {
      if (storageKey === key) throw new DOMException('quota exceeded', 'QuotaExceededError');
      realSetItem(storageKey, value);
    });

    activateXpAudience('account-b');
    expect(totalXp(xpSnapshotForTests())).toBe(0);
    setItem.mockRestore();
    warn.mockRestore();
    expect(localStorage.getItem(key)).toBe(before);

    vi.resetModules();
    const fresh = await import('./xp');
    expect(fresh.xpAudienceIsCurrent('account-a')).toBe(true);
    expect(fresh.xpAudienceIsCurrent('account-b')).toBe(false);
    expect(fresh.totalXp(fresh.xpSnapshotForTests())).toBe(XP_VALUES.solved);

    fresh.activateXpAudience('account-b');
    expect(fresh.totalXp(fresh.xpSnapshotForTests())).toBe(0);
    expect(fresh.xpAudienceIsCurrent('account-b')).toBe(true);
  });
});
