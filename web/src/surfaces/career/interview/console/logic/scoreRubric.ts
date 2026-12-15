import type { RubricCriterion, Recommendation } from '@/platform/api/interviewApi';
import type { RubricTemplate } from './rubricTemplates';

export interface RubricScore {
  scoredCount: number;
  total: number;
  average: number;
  weighted: number;
  percent: number;
  recommendation: Recommendation;
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

export function suggestRecommendation(weighted: number, scoredCount: number): Recommendation {
  if (scoredCount === 0) return '';
  if (weighted >= 4.5) return 'strong_hire';
  if (weighted >= 3.75) return 'hire';
  if (weighted >= 3) return 'lean_hire';
  return 'no_hire';
}

export function scoreRubric(
  rubric: RubricCriterion[],
  template?: RubricTemplate | null,
): RubricScore {
  const scored = rubric.filter((criterion) => criterion.score > 0);
  const scoredCount = scored.length;
  const total = scored.reduce((sum, criterion) => sum + criterion.score, 0);

  const average = scoredCount === 0 ? 0 : total / scoredCount;

  const weightOf = (criterion: RubricCriterion): number =>
    template?.criteria.find((c) => c.label === criterion.label)?.weight ?? 1;

  const weightSum = scored.reduce((sum, criterion) => sum + weightOf(criterion), 0);
  const weightedTotal = scored.reduce(
    (sum, criterion) => sum + criterion.score * weightOf(criterion),
    0,
  );
  const weighted = weightSum === 0 ? 0 : weightedTotal / weightSum;

  const percent = Math.round((weighted / 5) * 100);
  // One starred criterion of six is not the scorecard's verdict: no suggestion
  // until at least half the rubric's weight is scored.
  const rubricWeight = rubric.reduce((sum, criterion) => sum + weightOf(criterion), 0);
  const recommendation =
    weightSum * 2 >= rubricWeight ? suggestRecommendation(weighted, scoredCount) : '';

  return {
    scoredCount,
    total,
    average: round2(average),
    weighted: round2(weighted),
    percent,
    recommendation,
  };
}
