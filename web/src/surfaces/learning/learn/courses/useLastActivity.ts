import { useMemo } from 'react';
import { statFor, useAssessments, useProgressStats, useReadings } from '@/store/persistence';

/**
 * The learner's latest touch on an item: problems stamp attempts, lessons
 * stamp reads, checkpoints stamp passes. Drives "Continue learning" and the
 * Recently studied sort.
 */
export function useLastActivity(): (itemId: string) => number | undefined {
  const stats = useProgressStats();
  const { readings } = useReadings();
  const { results: assessments } = useAssessments();
  return useMemo(
    () => (id: string) =>
      Math.max(
        statFor({ stats }, id).lastAttemptAt ?? 0,
        readings[id] ?? 0,
        assessments[id]?.passedAt ?? 0,
      ) || undefined,
    [stats, readings, assessments],
  );
}
