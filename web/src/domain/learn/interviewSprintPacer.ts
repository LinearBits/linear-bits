import { clamp } from '@/lib/utils/clamp';

export interface SprintPacerInput {
  readonly readiness: number;
  readonly daysToInterview: number | null;
  readonly dailyMinutes: number;
  readonly weakAreaNames: readonly string[];
  readonly dueReviewsCount: number;
  readonly targetCompany?: string;
}

export interface SprintBattlePlan {
  readonly hasDeadline: boolean;
  readonly targetBar: number;
  readonly readinessGap: number;
  readonly recommendedDailyProblems: number;
  readonly recommendedDailyReviewMins: number;
  readonly projectedReadiness: number;
  readonly phaseName: 'Foundation Build' | 'Pattern Sprint' | 'Mock & Taper' | 'Interview Ready';
  readonly phaseTone: 'accent' | 'warn' | 'good';
  readonly headline: string;
  readonly actionLine: string;
}

const INTERVIEW_READY_BAR = 80;

export function computeInterviewSprintPlan(input: SprintPacerInput): SprintBattlePlan {
  const readiness = clamp(Math.round(input.readiness), 0, 100);
  const dailyMinutes = clamp(Math.round(input.dailyMinutes || 45), 15, 240);
  const readinessGap = Math.max(0, INTERVIEW_READY_BAR - readiness);
  const hasDeadline = input.daysToInterview !== null && input.daysToInterview >= 0;
  const days = hasDeadline ? Math.max(1, input.daysToInterview!) : 30;
  const companyLabel = input.targetCompany?.trim()
    ? input.targetCompany.trim()
    : 'your target loop';

  const capacityPerDay = Math.max(1, Math.min(6, Math.round(dailyMinutes / 28)));
  const neededPerDay =
    readinessGap === 0
      ? 1
      : Math.max(1, Math.min(5, Math.ceil(readinessGap / Math.max(4, days * 1.4))));
  const recommendedDailyProblems = Math.max(1, Math.min(capacityPerDay, neededPerDay));
  const recommendedDailyReviewMins = Math.min(
    Math.round(dailyMinutes * 0.35),
    Math.max(10, input.dueReviewsCount * 3),
  );

  // Estimate readiness gain realistically: ~0.9–1.8 points per focused problem day with diminishing returns.
  const gainPerDay = Math.min(
    2.6,
    recommendedDailyProblems * 0.75 + (input.dueReviewsCount > 0 ? 0.25 : 0),
  );
  const projectedReadiness = clamp(
    Math.round(readiness + Math.min(readinessGap + 10, days * gainPerDay)),
    readiness,
    98,
  );

  const topWeak = input.weakAreaNames[0];

  if (readiness >= INTERVIEW_READY_BAR) {
    return {
      hasDeadline,
      targetBar: INTERVIEW_READY_BAR,
      readinessGap: 0,
      recommendedDailyProblems: 1,
      recommendedDailyReviewMins,
      projectedReadiness: Math.max(readiness, 90),
      phaseName: 'Interview Ready',
      phaseTone: 'good',
      headline: hasDeadline
        ? `Above the ${INTERVIEW_READY_BAR}-point bar with ${days}d left for ${companyLabel}.`
        : `Above the ${INTERVIEW_READY_BAR}-point interview bar — keep recall razor-sharp.`,
      actionLine: topWeak
        ? `Run 1 timed mock/day and tighten ${topWeak} edge cases.`
        : 'Run 1 timed blind mock/day and clear due spaced reviews.',
    };
  }

  if (hasDeadline && days <= 7) {
    return {
      hasDeadline,
      targetBar: INTERVIEW_READY_BAR,
      readinessGap,
      recommendedDailyProblems,
      recommendedDailyReviewMins,
      projectedReadiness,
      phaseName: 'Mock & Taper',
      phaseTone: 'warn',
      headline: `Final ${days}d sprint for ${companyLabel} — shift to timed mocks and due recall.`,
      actionLine: topWeak
        ? `Prioritize ${topWeak} + ${recommendedDailyReviewMins}m daily review; avoid brand-new hard topics the night before.`
        : `Do ${recommendedDailyProblems} timed Mediums/day + ${recommendedDailyReviewMins}m daily recall.`,
    };
  }

  if (hasDeadline && days <= 21) {
    return {
      hasDeadline,
      targetBar: INTERVIEW_READY_BAR,
      readinessGap,
      recommendedDailyProblems,
      recommendedDailyReviewMins,
      projectedReadiness,
      phaseName: 'Pattern Sprint',
      phaseTone: 'warn',
      headline: `${days}d to ${companyLabel} · ${readinessGap} pts to the ${INTERVIEW_READY_BAR} bar.`,
      actionLine: topWeak
        ? `Target ${recommendedDailyProblems} problems/day focusing on ${topWeak}, plus 2 timed mocks/week.`
        : `Target ${recommendedDailyProblems} focused problems/day plus 2 timed blind mocks/week.`,
    };
  }

  return {
    hasDeadline,
    targetBar: INTERVIEW_READY_BAR,
    readinessGap,
    recommendedDailyProblems,
    recommendedDailyReviewMins,
    projectedReadiness,
    phaseName: 'Foundation Build',
    phaseTone: 'accent',
    headline: hasDeadline
      ? `${days}d runway to ${companyLabel} — steady ${recommendedDailyProblems}/day projects ${projectedReadiness}/100.`
      : `Set an interview date to pace your ${readinessGap}-point climb to ${INTERVIEW_READY_BAR}/100.`,
    actionLine: topWeak
      ? `Close ${topWeak} fundamentals first, then lock in with ${recommendedDailyReviewMins}m daily recall.`
      : `Build core pattern depth at ${recommendedDailyProblems} problems/day and clear due reviews.`,
  };
}
