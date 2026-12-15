import type { Mistake } from '@/store/persistence';

export interface MistakeGroup {
  problemId: string;
  problemTitle: string;
  mistakes: Mistake[];
}

/**
 * Group the (newest-first) mistake log by problem, preserving recency order.
 *
 * `limit` caps the number of GROUPS returned, so a heavy Checkpoint user does
 * not render an unbounded accordion. The cap lives here rather than as a
 * `.slice()` at the call site: the caller still prints the true total, and a
 * bound on what is rendered is part of what "group these" means.
 */
export function groupMistakesByProblem(
  mistakes: Mistake[],
  options?: { limit?: number },
): MistakeGroup[] {
  const groups = new Map<string, MistakeGroup>();
  for (const mistake of mistakes) {
    const existing = groups.get(mistake.problemId);
    if (existing) {
      existing.mistakes.push(mistake);
    } else {
      groups.set(mistake.problemId, {
        problemId: mistake.problemId,
        problemTitle: mistake.problemTitle,
        mistakes: [mistake],
      });
    }
  }
  const all = [...groups.values()];
  const limit = options?.limit;
  return limit != null && limit >= 0 ? all.slice(0, limit) : all;
}
