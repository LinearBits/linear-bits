import { describe, it, expect } from 'vitest';
import type { RubricCriterion } from '@/platform/api/interviewApi';
import type { RubricTemplate } from './rubricTemplates';
import { scoreRubric, suggestRecommendation } from './scoreRubric';

const crit = (label: string, score: number): RubricCriterion => ({
  id: label,
  label,
  score,
  comment: '',
});

describe('scoreRubric', () => {
  it('returns zeros and empty recommendation when nothing is scored', () => {
    const result = scoreRubric([crit('Coding', 0), crit('Design', 0)]);
    expect(result).toEqual({
      scoredCount: 0,
      total: 0,
      average: 0,
      weighted: 0,
      percent: 0,
      recommendation: '',
    });
  });

  it('gives a perfect strong_hire when every criterion is a 5', () => {
    const result = scoreRubric([crit('Coding', 5), crit('Design', 5), crit('Comms', 5)]);
    expect(result.scoredCount).toBe(3);
    expect(result.average).toBe(5);
    expect(result.weighted).toBe(5);
    expect(result.percent).toBe(100);
    expect(result.recommendation).toBe('strong_hire');
  });

  it('ignores unscored criteria in the average', () => {
    const result = scoreRubric([crit('Coding', 4), crit('Design', 2), crit('Comms', 0)]);
    expect(result.scoredCount).toBe(2);
    expect(result.average).toBe(3);
    expect(result.weighted).toBe(3);
  });

  it('lets template weights change the weighted result versus unweighted', () => {
    const rubric = [crit('Coding', 5), crit('Design', 1)];
    const unweighted = scoreRubric(rubric);
    expect(unweighted.weighted).toBe(3);

    const template = {
      id: 't',
      label: 'Backend',
      criteria: [
        { label: 'Coding', weight: 3 },
        { label: 'Design', weight: 1 },
      ],
    } as unknown as RubricTemplate;

    const weighted = scoreRubric(rubric, template);
    // (5*3 + 1*1) / (3+1) = 4
    expect(weighted.weighted).toBe(4);
    expect(weighted.weighted).not.toBe(unweighted.weighted);
    expect(weighted.percent).toBe(80);
    expect(weighted.recommendation).toBe('hire');
  });

  it('withholds the suggestion until half the rubric is scored', () => {
    const blanks = ['B', 'C', 'D', 'E', 'F'].map((label) => crit(label, 0));
    const one = scoreRubric([crit('A', 5), ...blanks]);
    expect(one.weighted).toBe(5);
    expect(one.recommendation).toBe('');
    const half = scoreRubric([crit('A', 5), crit('B', 5), crit('C', 5), ...blanks.slice(2)]);
    expect(half.recommendation).toBe('strong_hire');
  });

  it('recommends no_hire when scores are low', () => {
    const result = scoreRubric([crit('Coding', 2), crit('Design', 1)]);
    expect(result.recommendation).toBe('no_hire');
  });
});

describe('suggestRecommendation', () => {
  it('maps weighted bands to recommendations', () => {
    expect(suggestRecommendation(5, 0)).toBe('');
    expect(suggestRecommendation(4.5, 3)).toBe('strong_hire');
    expect(suggestRecommendation(4, 3)).toBe('hire');
    expect(suggestRecommendation(3.75, 3)).toBe('hire');
    expect(suggestRecommendation(3, 3)).toBe('lean_hire');
    expect(suggestRecommendation(2.99, 3)).toBe('no_hire');
  });
});
