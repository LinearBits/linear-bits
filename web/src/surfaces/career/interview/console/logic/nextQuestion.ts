import type { InterviewQuestion } from '@/platform/api/interviewApi';
import { computeCoverage } from './questionCoverage';

/**
 * Coverage-aware "what should I ask next" pick: prefer the unasked question
 * whose category has the lowest asked-ratio (ties break toward bigger planned
 * categories, then bank order). Returns null when everything has been asked.
 */
export function suggestNextQuestion(questions: InterviewQuestion[]): InterviewQuestion | null {
  const pending = questions.filter((q) => !q.asked);
  if (pending.length === 0) return null;
  const coverage = computeCoverage(questions);
  const ratio = new Map(coverage.byCategory.map((c) => [c.category, c.asked / c.total]));
  const planned = new Map(coverage.byCategory.map((c) => [c.category, c.total]));
  let best: InterviewQuestion | null = null;
  let bestRatio = Number.POSITIVE_INFINITY;
  let bestPlanned = -1;
  for (const q of pending) {
    const r = ratio.get(q.category) ?? 0;
    const p = planned.get(q.category) ?? 0;
    if (r < bestRatio || (r === bestRatio && p > bestPlanned)) {
      best = q;
      bestRatio = r;
      bestPlanned = p;
    }
  }
  return best;
}
