import type { RecommendationFeedback } from '@linearbits/shared';

export const FEEDBACK_LABELS: Record<RecommendationFeedback, string> = {
  helpful: 'Helpful',
  not_helpful: 'Not useful',
  too_easy: 'Too easy',
  too_hard: 'Too hard',
};

/**
 * Plain-language explanations for every reason code the recommendation policy
 * can emit, client or server side. The learner never sees a raw code: an
 * unknown code from a newer server falls back to its words, sentence-cased.
 */
const REASON_COPY: Record<string, string> = {
  overdue_review: 'This review is overdue — recalling it now is what keeps it in memory.',
  weak_skill: 'Your recent results show this skill needs the most work right now.',
  prerequisite_repair: 'Finishing this unlocks the next item in your path.',
  next_core_activity: 'It is the next required activity in your learning path.',
};

export function reasonSentence(code: string): string {
  const known = REASON_COPY[code];
  if (known) return known;
  const words = code.replaceAll('_', ' ').trim();
  if (!words) return 'Picked from your recent activity.';
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}.`;
}
