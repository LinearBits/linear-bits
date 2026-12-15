import { describe, expect, it } from 'vitest';
import { isMlRankedPolicy, selectLearningRecommendation } from './recommendations';

const core = { itemId: 'core-next', title: 'Next core lesson' };

describe('selectLearningRecommendation', () => {
  it('never renders a raw skill slug or item id to the learner', () => {
    const weak = selectLearningRecommendation({
      overdueReviews: [],
      weakSkills: [
        {
          itemId: 'i1',
          title: 'Two Sum',
          skillId: 'sliding-window',
          skillLabel: 'Sliding window',
          masteryPct: 20,
        },
      ],
      prerequisiteRepairs: [],
    });
    expect(weak?.reason).toContain('Sliding window');
    expect(weak?.reason).not.toContain('sliding-window');

    const repair = selectLearningRecommendation({
      overdueReviews: [],
      weakSkills: [],
      prerequisiteRepairs: [
        {
          itemId: 'i2',
          title: 'Prefix Sums',
          blockedItemId: 'imp-7-subarray-sum',
          blockedItemTitle: 'Subarray Sum Equals K',
        },
      ],
    });
    expect(repair?.reason).toContain('Subarray Sum Equals K');
    expect(repair?.reason).not.toContain('imp-7-subarray-sum');
  });
  it('uses the fixed review, weakness, prerequisite, then core priority', () => {
    const got = selectLearningRecommendation({
      overdueReviews: [
        { itemId: 'later', title: 'Later', dueAt: '2026-07-22T00:00:00Z' },
        { itemId: 'earlier', title: 'Earlier', dueAt: '2026-07-20T00:00:00Z' },
        { itemId: 'bad', title: 'Bad', dueAt: 'not-a-date' },
      ],
      weakSkills: [{ itemId: 'weak', title: 'Weak', skillId: 'arrays', masteryPct: 20 }],
      prerequisiteRepairs: [{ itemId: 'prereq', title: 'Prerequisite', blockedItemId: 'blocked' }],
      nextCore: core,
    });
    expect(got).toMatchObject({
      itemId: 'earlier',
      reasonCode: 'overdue_review',
      policyVersion: 'deterministic-v1',
      dismissible: true,
    });
  });

  it('ignores non-finite dueAt when sorting overdue reviews', () => {
    const got = selectLearningRecommendation({
      overdueReviews: [
        { itemId: 'bad', title: 'Bad', dueAt: 'not-a-date' },
        { itemId: 'ok', title: 'Ok', dueAt: '2026-07-20T00:00:00Z' },
      ],
      weakSkills: [],
      prerequisiteRepairs: [],
    });
    expect(got?.itemId).toBe('ok');
  });

  it('falls through deterministically and explains the choice', () => {
    const got = selectLearningRecommendation({
      overdueReviews: [],
      weakSkills: [],
      prerequisiteRepairs: [],
      nextCore: core,
    });
    expect(got).toMatchObject({
      itemId: 'core-next',
      reasonCode: 'next_core_activity',
    });
    expect(got?.reason).toContain('next required activity');
    expect(got?.feedbackOptions).toContain('not_helpful');
  });
});

describe('isMlRankedPolicy', () => {
  it('is true only for the server policies a pad model shaped', () => {
    expect(isMlRankedPolicy('learned-rank-v1')).toBe(true);
    expect(isMlRankedPolicy('signal-rank-v1')).toBe(true);
    expect(isMlRankedPolicy('deterministic-v1')).toBe(false);
    expect(isMlRankedPolicy(undefined)).toBe(false);
  });
});
