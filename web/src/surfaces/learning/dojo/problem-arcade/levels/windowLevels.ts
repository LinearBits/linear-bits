import {
  bruteForceBest,
  canonicalActions,
  type WindowLevel,
} from '@/surfaces/learning/dojo/games/sliding-window/engine/window';
import {
  arcadeLesson,
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  pickArcadeLevel,
  type ArcadeRng,
  type ParWindow,
  type ProblemArcadeSpec,
} from './arcadeSpec';

const TITLES = ['One pass', 'Tight squeeze', 'Two baskets', 'Long haul', 'Boss window'];

const MECHANICS = [
  'Both edges only ever move right, so the whole hunt costs one pass, not a re-scan per window.',
  'A qualifying window is only a lead — shrink while it still qualifies and the tight one appears.',
  'Legal windows stretch; only an illegal one forces the left edge forward.',
  'The summary must always describe exactly the values between the two edges.',
  'Every value enters once and leaves once — that is the linear bound.',
];

const FRUITS = ['🍎', '🍌', '🍒', '🍇', '🥝'];
const FIXED_SUM_PROBLEMS = new Set([
  'max-subarray-sum-k',
  'prep-arrays-max-sum-of-subarray-size-k',
]);
const FIXED_SUM_WIDTHS = [3, 2, 4, 3, 5];
const FIXED_SUM_MECHANICS = [
  'Seed exactly k chips before comparing sums; a shorter prefix is not a candidate.',
  'Drop the left chip before adding the next right chip to preserve the width.',
  'Initialize best from the first full window, even when all values are negative.',
  'Each slide updates the sum by adding one entrant and subtracting one leaver.',
  'The fixed window visits each chip at most twice, so the scan is linear.',
];

/** Calibrated against the authored Window Shopper ladder (12, 14, 13, 18, 22 moves). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 9, max: 15 },
  { min: 11, max: 17 },
  { min: 11, max: 18 },
  { min: 14, max: 22 },
  { min: 15, max: 26 },
];

function minSumDraft(rng: ArcadeRng, size: number): { values: number[]; target: number } {
  const values = Array.from({ length: size }, () => rng.int(1, 9));
  const start = rng.int(0, size - 3);
  const span = rng.int(2, Math.min(4, size - start));
  let target = 0;
  for (let index = start; index < start + span; index += 1) target += values[index]!;
  return { values, target };
}

/** One sliding-window ladder — sum windows, then distinct-kind windows — for this problem. */
export function buildWindowArcadeLevels(spec: ProblemArcadeSpec): WindowLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|window`);
  const fixedSum = FIXED_SUM_PROBLEMS.has(spec.pluginId);
  return TITLES.map((title, index) => {
    const size = 8 + index + difficultyStep(spec.difficulty);
    const lesson = arcadeLesson(
      spec,
      index,
      fixedSum ? FIXED_SUM_MECHANICS[index]! : MECHANICS[index]!,
    );
    return pickArcadeLevel<WindowLevel>(() => {
      if (fixedSum) {
        const target = FIXED_SUM_WIDTHS[index]!;
        const draft: WindowLevel = {
          id: arcadeLevelId(index),
          title,
          objective: `Find the largest sum of exactly ${target} consecutive chips.`,
          lesson,
          mode: 'fixed-max-sum',
          values: Array.from({ length: size }, () => rng.int(-9, 9)),
          target,
          par: size * 3,
        };
        return { ...draft, par: canonicalActions(draft) };
      }
      if (index === 2 || index === 4) {
        const kinds = index === 2 ? 3 : 4;
        const target = kinds - 1;
        const draft: WindowLevel = {
          id: arcadeLevelId(index),
          title,
          objective: `Find the longest stretch holding at most ${target} kinds.`,
          lesson,
          mode: 'max-distinct',
          values: Array.from({ length: size }, () => rng.int(0, kinds - 1)),
          fruits: FRUITS.slice(0, kinds),
          target,
          par: size * 3,
        };
        return { ...draft, par: canonicalActions(draft) };
      }
      const candidate = minSumDraft(rng, size);
      const draft: WindowLevel = {
        id: arcadeLevelId(index),
        title,
        objective: `Find the shortest window whose sum reaches ${candidate.target}.`,
        lesson,
        mode: 'min-sum',
        values: candidate.values,
        target: candidate.target,
        par: size * 3,
      };
      // A target no window can reach has no answer to hunt for; score it out.
      if (bruteForceBest(draft) === null) return { ...draft, par: Number.MAX_SAFE_INTEGER };
      return { ...draft, par: canonicalActions(draft) };
    }, PAR_WINDOWS[index]!);
  });
}
