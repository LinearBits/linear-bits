import type { ItemStat } from './ports';

interface DifficultyRollup {
  mastered: number;
  total: number;
}

export interface MasteredRollup {
  mastered: number;
  total: number;
  /** First not-yet-mastered id in input order — the "next up" CTA target. */
  nextUnmasteredId: string | null;
  /** Present only when a `difficultyFor` lookup is supplied. */
  byDifficulty?: Record<string, DifficultyRollup>;
}

export function masteredRollup(
  itemIds: string[],
  statFor: (id: string) => ItemStat | boolean | undefined,
  difficultyFor?: (id: string) => string | undefined,
): MasteredRollup {
  let mastered = 0;
  let nextUnmasteredId: string | null = null;
  const byDifficulty: Record<string, DifficultyRollup> | undefined = difficultyFor ? {} : undefined;
  for (const id of itemIds) {
    const value = statFor(id);
    const isMastered = typeof value === 'boolean' ? value : Boolean(value?.mastered);
    if (isMastered) mastered += 1;
    else if (nextUnmasteredId == null) nextUnmasteredId = id;
    if (byDifficulty && difficultyFor) {
      const difficulty = difficultyFor(id);
      if (difficulty) {
        const bucket = (byDifficulty[difficulty] ??= { mastered: 0, total: 0 });
        bucket.total += 1;
        if (isMastered) bucket.mastered += 1;
      }
    }
  }
  return {
    mastered,
    total: itemIds.length,
    nextUnmasteredId,
    ...(byDifficulty ? { byDifficulty } : {}),
  };
}
