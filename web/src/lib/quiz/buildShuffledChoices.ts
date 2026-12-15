import { shuffleSeeded } from './shuffleSeeded';

/**
 * Build a multiple-choice option list for a given `round`: the correct `answer`
 * plus up to `distractors` wrong options drawn from `pool`, deterministically
 * shuffled by round so options stay stable within a round but reshuffle each round.
 *
 * Shared by the complexity practice panel.
 */
export function buildShuffledChoices<T>(
  answer: T,
  pool: readonly T[],
  round: number,
  distractors = 3,
  keyOf: (item: T) => unknown = (item) => item,
): T[] {
  const safeRound = Number.isFinite(round) ? Math.trunc(round) : 0;
  const limit = Number.isFinite(distractors) ? Math.max(0, Math.floor(distractors)) : 0;
  // Exclude the answer by key (default identity) so an object answer can't slip back in
  // as a distractor via a distinct-but-equal reference.
  const answerKey = keyOf(answer);
  const distract = shuffleSeeded(
    pool.filter((p) => keyOf(p) !== answerKey),
    safeRound,
  ).slice(0, limit);
  return shuffleSeeded([answer, ...distract], safeRound + 1);
}
