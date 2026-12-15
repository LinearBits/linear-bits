import { describe, expect, it } from 'vitest';
import {
  formatReviewForecast,
  heatLevel,
  reviewForecast,
  streakMilestoneLabel,
  weekActivityCount,
  weekActivityDays,
} from './progressSignals';

const now = new Date(2026, 7, 3, 9, 0);

function card(due: Date) {
  return { due: due.getTime() };
}

describe('reviewForecast', () => {
  it('buckets due timestamps into today, tomorrow, and the cumulative week', () => {
    const cards = {
      overdue: card(new Date(2026, 7, 1, 10, 0)),
      laterToday: card(new Date(2026, 7, 3, 23, 0)),
      tomorrow: card(new Date(2026, 7, 4, 8, 0)),
      inWeek: card(new Date(2026, 7, 9, 12, 0)),
      beyondWeek: card(new Date(2026, 7, 10, 12, 0)),
    };
    expect(reviewForecast(cards, now)).toEqual({ today: 2, tomorrow: 1, week: 4 });
  });

  it('returns zeros for an empty deck', () => {
    expect(reviewForecast({}, now)).toEqual({ today: 0, tomorrow: 0, week: 0 });
  });
});

describe('formatReviewForecast', () => {
  it('reads as a compact one-liner', () => {
    expect(formatReviewForecast({ today: 3, tomorrow: 2, week: 9 })).toBe(
      '3 due by end of day · 2 tomorrow · 9 this week',
    );
  });
});

describe('streakMilestoneLabel', () => {
  it('is silent without a streak', () => {
    expect(streakMilestoneLabel(0)).toBeNull();
    expect(streakMilestoneLabel(-1)).toBeNull();
  });

  it('targets the next milestone with days remaining', () => {
    expect(streakMilestoneLabel(3)).toBe('Day 3 — 7-day milestone in 4 days');
    expect(streakMilestoneLabel(6)).toBe('Day 6 — 7-day milestone in 1 day');
    expect(streakMilestoneLabel(7)).toBe('Day 7 — 30-day milestone in 23 days');
    expect(streakMilestoneLabel(12)).toBe('Day 12 — 30-day milestone in 18 days');
    expect(streakMilestoneLabel(30)).toBe('Day 30 — 100-day milestone in 70 days');
  });

  it('marks the final milestone as reached', () => {
    expect(streakMilestoneLabel(100)).toBe('Day 100 — 100-day milestone reached');
    expect(streakMilestoneLabel(150)).toBe('Day 150 — 100-day milestone reached');
  });
});

describe('heatLevel', () => {
  it('maps counts to the four intensity bands', () => {
    expect(heatLevel(0)).toBe(0);
    expect(heatLevel(1)).toBe(1);
    expect(heatLevel(2)).toBe(1);
    expect(heatLevel(3)).toBe(2);
    expect(heatLevel(5)).toBe(2);
    expect(heatLevel(6)).toBe(3);
    expect(heatLevel(9)).toBe(3);
    expect(heatLevel(10)).toBe(4);
  });
});

describe('weekActivityCount', () => {
  it('shows each local day exactly once across year boundaries and leaves gaps at zero', () => {
    const week = weekActivityDays(
      { '2026-12-28': 9, '2026-12-29': 4, '2027-01-04': 2, '2027-01-05': 7 },
      new Date(2027, 0, 4, 21),
    );
    expect(week.map((day) => day.count)).toEqual([4, 0, 0, 0, 0, 0, 2]);
    expect(new Set(week.map((day) => day.key)).size).toBe(7);
    expect(week[3]?.key).toBe('2027-01-01');
  });

  it('sums the seven local days ending today', () => {
    const days = {
      '2026-08-03': 2,
      '2026-07-30': 1,
      '2026-07-28': 4,
      '2026-07-27': 9,
      '2026-08-04': 5,
    };
    expect(weekActivityCount(days, now)).toBe(7);
    expect(weekActivityCount({}, now)).toBe(0);
  });
});
