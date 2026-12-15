import {
  masteryBand,
  proficiency,
  type MasteryBand,
  type ProficiencyInput,
} from '@/lib/mastery/proficiency';
import type { ItemStat, ReviewCard } from './ports';

const DAY_MS = 86_400_000;

/**
 * The caller-owned `SrsCard` + `ProblemStat` → `ProficiencyInput` mapping that
 * `lib/mastery/proficiency` asks for, lifted out of the mastery panel so every
 * surface derives elapsed days and defaults the same way.
 */
export function proficiencyInputFor(
  card: ReviewCard | undefined,
  stat: ItemStat | undefined,
  now: number,
): ProficiencyInput {
  const last = card?.last ?? 0;
  const attempts = stat?.attempts && stat.attempts > 0 ? stat.attempts : stat?.runPassed ? 1 : 0;
  const correct = stat?.attempts && stat.attempts > 0 ? stat.correct : stat?.runPassed ? 1 : 0;
  return {
    stability: card?.stability ?? 0,
    elapsedDays: last ? Math.max(0, (now - last) / DAY_MS) : 0,
    reps: card?.reps ?? 0,
    attempts,
    correct,
  };
}

export function proficiencyOf(
  card: ReviewCard | undefined,
  stat: ItemStat | undefined,
  now: number,
): number {
  return proficiency(proficiencyInputFor(card, stat, now));
}

export function bandOf(
  card: ReviewCard | undefined,
  stat: ItemStat | undefined,
  now: number,
): MasteryBand {
  return masteryBand(proficiencyOf(card, stat, now));
}
