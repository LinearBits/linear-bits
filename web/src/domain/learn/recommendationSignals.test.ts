import { describe, expect, it } from 'vitest';
import type { Catalog, Item } from '@/content';
import { buildRecommendationSignals } from './recommendationSignals';
import { selectLearningRecommendation } from './recommendations';

function problem(id: string, prereqs: string[] = [], skillIds: string[] = ['arrays']): Item {
  return {
    id,
    kind: 'problem',
    title: id,
    tags: [],
    status: 'todo',
    prereqs,
    courseId: 'course',
    topicId: 'topic',
    pluginId: id,
    curriculumRole: 'practice',
    requiredForCompletion: true,
    skillIds,
    learningObjectives: ['Solve independently.'],
    contentVersion: 'v1',
  };
}

describe('buildRecommendationSignals', () => {
  it('derives weak skills and missing prerequisite repairs from scored evidence', () => {
    const foundation = problem('foundation');
    const blocked = problem('blocked', ['foundation']);
    const items = [foundation, blocked];
    const catalog = {
      items,
      getItem: (id: string) => items.find((item) => item.id === id),
    } as unknown as Catalog;

    expect(
      buildRecommendationSignals(
        catalog,
        {
          foundation: { attempts: 4, correct: 1 },
          blocked: { attempts: 1, correct: 1 },
        },
        (item) => ({ mastered: item.id === 'blocked', completed: false }),
      ),
    ).toEqual({
      weakSkills: [
        {
          itemId: 'foundation',
          title: 'foundation',
          skillId: 'arrays',
          skillLabel: 'Arrays',
          masteryPct: 40,
        },
      ],
      prerequisiteRepairs: [
        {
          itemId: 'foundation',
          title: 'foundation',
          blockedItemId: 'blocked',
          blockedItemTitle: 'blocked',
        },
      ],
    });
  });

  it('repairs only prerequisites of items the learner tried, in curriculum order', () => {
    const first = problem('z-first');
    const firstBlocked = problem('z-blocked', ['z-first']);
    const second = problem('a-second');
    const secondBlocked = problem('a-blocked', ['a-second']);
    const untouched = problem('untouched', ['a-second']);
    const items = [first, firstBlocked, second, secondBlocked, untouched];
    const catalog = {
      items,
      getItem: (id: string) => items.find((item) => item.id === id),
    } as unknown as Catalog;

    const signals = buildRecommendationSignals(
      catalog,
      {
        'z-blocked': { attempts: 1, correct: 1 },
        'a-blocked': { attempts: 2, correct: 2 },
      },
      () => ({ mastered: true, completed: false }),
    );

    expect(signals.prerequisiteRepairs.map((repair) => repair.blockedItemId)).toEqual([
      'z-blocked',
      'a-blocked',
    ]);
    expect(
      selectLearningRecommendation({
        overdueReviews: [],
        ...signals,
      })?.itemId,
    ).toBe('z-first');
    expect(
      selectLearningRecommendation({
        overdueReviews: [],
        ...buildRecommendationSignals(catalog, {}, () => ({ mastered: false, completed: false })),
        nextCore: { itemId: 'z-first', title: 'z-first' },
      })?.reasonCode,
    ).toBe('next_core_activity');
  });

  it('uses server mastery when provided, overriding the local accuracy heuristic', () => {
    const item = problem('foundation');
    const items = [item];
    const catalog = {
      items,
      getItem: (id: string) => items.find((entry) => entry.id === id),
    } as unknown as Catalog;

    // Local accuracy is a strong 90% (would NOT be weak), but the server model
    // reports mastery of 55% -> the skill is surfaced as weak with 55%.
    expect(
      buildRecommendationSignals(
        catalog,
        { foundation: { attempts: 10, correct: 9 } },
        () => ({ mastered: false, completed: false }),
        { arrays: 55 },
      ).weakSkills,
    ).toEqual([
      {
        itemId: 'foundation',
        title: 'foundation',
        skillId: 'arrays',
        skillLabel: 'Arrays',
        masteryPct: 55,
      },
    ]);

    // Server mastery above the ceiling suppresses a locally-weak skill.
    expect(
      buildRecommendationSignals(
        catalog,
        { foundation: { attempts: 10, correct: 2 } },
        () => ({ mastered: false, completed: false }),
        { arrays: 92 },
      ).weakSkills,
    ).toEqual([]);
  });

  it('picks the unfinished weak-skill item with the lowest accuracy', () => {
    const weak = problem('weak');
    const weaker = problem('weaker');
    const items = [weak, weaker];
    const catalog = {
      items,
      getItem: (id: string) => items.find((item) => item.id === id),
    } as unknown as Catalog;

    expect(
      buildRecommendationSignals(
        catalog,
        {
          weak: { attempts: 10, correct: 4 },
          weaker: { attempts: 10, correct: 1 },
        },
        () => ({ mastered: false, completed: false }),
      ).weakSkills,
    ).toEqual([
      {
        itemId: 'weaker',
        title: 'weaker',
        skillId: 'arrays',
        skillLabel: 'Arrays',
        masteryPct: 25,
      },
    ]);
  });
});
