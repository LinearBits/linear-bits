import {
  LEARNING_CONTRACT_VERSION,
  type LearningRecommendation,
  type RecommendationReasonCode,
} from '@linearbits/shared/api/learningContracts';

const DETERMINISTIC_RECOMMENDATION_POLICY = 'deterministic-v1';
/** Server policies whose ordering a pad model produced (backend/internal/domains/learning/learning/recommendations.go). */
const ML_RANK_POLICIES: ReadonlySet<string> = new Set(['learned-rank-v1', 'signal-rank-v1']);

/** True when a pad model ranked or reordered the recommendation (it then wears the ML badge). */
export function isMlRankedPolicy(policyVersion: string | null | undefined): boolean {
  return typeof policyVersion === 'string' && ML_RANK_POLICIES.has(policyVersion);
}

interface RecommendationCandidate {
  itemId: string;
  title: string;
}

export interface RecommendationInputs {
  overdueReviews: Array<RecommendationCandidate & { dueAt: string }>;
  /**
   * `skillLabel` is what the learner is shown. Without it the reason printed the
   * raw slug — "Strengthen sliding-window-v2 based on your scored evidence."
   */
  weakSkills: Array<
    RecommendationCandidate & { skillId: string; masteryPct: number; skillLabel?: string }
  >;
  /**
   * `blockedItemTitle` likewise: the reason used to name a raw item id.
   * Listed in curriculum order; the first is the earliest blocked item.
   */
  prerequisiteRepairs: Array<
    RecommendationCandidate & { blockedItemId: string; blockedItemTitle?: string }
  >;
  nextCore?: RecommendationCandidate;
}

function recommendation(
  candidate: RecommendationCandidate,
  reasonCode: RecommendationReasonCode,
  reason: string,
): LearningRecommendation {
  return {
    contractVersion: LEARNING_CONTRACT_VERSION,
    id: `${DETERMINISTIC_RECOMMENDATION_POLICY}:${reasonCode}:${candidate.itemId}`,
    itemId: candidate.itemId,
    title: candidate.title,
    reasonCode,
    reason,
    policyVersion: DETERMINISTIC_RECOMMENDATION_POLICY,
    dismissible: true,
    feedbackOptions: ['helpful', 'not_helpful', 'too_easy', 'too_hard'],
  };
}

/** First element under `compare` without sorting; ties keep the earliest, as a stable sort would. */
function minBy<T>(rows: readonly T[], compare: (a: T, b: T) => number): T | undefined {
  let best: T | undefined;
  for (const row of rows) {
    if (best === undefined || compare(row, best) < 0) best = row;
  }
  return best;
}

export function selectLearningRecommendation(
  input: RecommendationInputs,
): LearningRecommendation | null {
  const overdue = minBy(
    input.overdueReviews
      .map((row) => ({ row, due: Date.parse(row.dueAt) }))
      .filter((entry) => Number.isFinite(entry.due)),
    (a, b) => a.due - b.due || a.row.itemId.localeCompare(b.row.itemId),
  )?.row;
  if (overdue) {
    return recommendation(overdue, 'overdue_review', 'This review is overdue and ready now.');
  }

  const weak = minBy(
    input.weakSkills,
    (a, b) => a.masteryPct - b.masteryPct || a.skillId.localeCompare(b.skillId),
  );
  if (weak) {
    return recommendation(
      weak,
      'weak_skill',
      `Strengthen ${weak.skillLabel ?? weak.skillId} based on your scored evidence.`,
    );
  }

  const repair = input.prerequisiteRepairs[0];
  if (repair) {
    return recommendation(
      repair,
      'prerequisite_repair',
      repair.blockedItemTitle
        ? `Complete this prerequisite before ${repair.blockedItemTitle}.`
        : 'Complete this prerequisite before the item it unlocks.',
    );
  }

  return input.nextCore
    ? recommendation(
        input.nextCore,
        'next_core_activity',
        'Continue with the next required activity in your learning path.',
      )
    : null;
}
