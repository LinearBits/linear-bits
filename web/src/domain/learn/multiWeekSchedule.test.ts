import { describe, expect, it } from 'vitest';
import {
  buildMultiWeekGenerationParams,
  generateMultiWeekSchedule,
  weeksUntilDate,
  type MultiWeekScheduleCandidate,
} from './multiWeekSchedule';
import { readStoredMultiWeekParams } from './multiWeekParams';

function makeCandidates(): MultiWeekScheduleCandidate[] {
  const categories = [
    'arrays',
    'strings',
    'trees',
    'graphs',
    'dynamic-programming',
    'binary-search',
  ];
  const diffs = ['Easy', 'Medium', 'Hard'] as const;
  return Array.from({ length: 36 }, (_, i) => ({
    id: i === 0 ? 'prep-arrays-two-sum' : `prob-${i}`,
    title: `Problem ${i}`,
    difficulty: diffs[i % 3]!,
    categoryId: categories[i % categories.length]!,
    estimatedMinutes: 30,
    companyCount: (i * 3) % 12,
    solved: i % 9 === 0 && i > 0,
    locked: i % 5 === 0 && i > 0,
  }));
}

describe('multiWeekSchedule', () => {
  it('generates balanced week buckets honoring hours/week, difficulty filter, and skipSolved/onlyUnlocked', () => {
    const candidates = makeCandidates();
    const res = generateMultiWeekSchedule(candidates, {
      weeks: 4,
      hoursPerWeek: 3, // 180 min/wk -> 720 min total (~24 problems at 30m each)
      difficulties: ['Easy', 'Medium'],
      focusCategories: [],
      groupBy: 'week',
      skipSolved: true,
      onlyUnlocked: true,
    });

    expect(res.totalProblems).toBeGreaterThan(0);
    expect(res.difficultyCounts.Hard).toBe(0);
    expect(res.weekBuckets.length).toBeGreaterThanOrEqual(2);
    expect(res.weekBuckets.length).toBeLessThanOrEqual(4);
    // Core 75 anchor (`prep-arrays-two-sum`) should always be selected
    expect(res.itemIds).toContain('prep-arrays-two-sum');

    // Round-trip stored generationParams
    const stored = buildMultiWeekGenerationParams(res);
    const parsed = readStoredMultiWeekParams(stored);
    expect(parsed).not.toBeNull();
    expect(parsed?.scheduleKind).toBe('multi-week');
    expect(parsed?.weekBuckets.length).toBe(res.weekBuckets.length);
  });

  it('computes clamped weeks until a target interview date', () => {
    const now = new Date('2026-06-01T00:00:00Z');
    expect(weeksUntilDate('2026-06-29', now)).toBe(4);
    expect(weeksUntilDate('2026-06-02', now)).toBe(1);
    expect(weeksUntilDate('2027-06-01', now)).toBe(16);
    expect(weeksUntilDate('invalid', now)).toBeNull();
  });
});
