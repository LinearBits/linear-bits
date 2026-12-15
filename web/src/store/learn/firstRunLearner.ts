import type { ProgressData, ReadingData } from '@/store/persistence';

/**
 * A learner who has not yet done anything the dashboard can report on.
 *
 * Leaf module on purpose: the walkthrough and the welcome card must agree on
 * what "first run" means, and the card's own file imports the command-center
 * stylesheet — importing the predicate from there would pull that CSS into
 * every chunk that only wanted the boolean.
 */
export function isFirstRunLearner(
  progress: Pick<ProgressData, 'stats'>,
  activityDays: Record<string, number>,
  readings: ReadingData,
): boolean {
  return (
    Object.keys(progress.stats).length === 0 &&
    Object.keys(readings.readings).length === 0 &&
    !Object.values(activityDays).some((count) => count > 0)
  );
}
