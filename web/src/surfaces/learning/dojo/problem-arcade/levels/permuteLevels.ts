import {
  simulateCanonical,
  type PermuteLevel,
} from '@/surfaces/learning/dojo/games/next-permutation/engine/permute';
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

interface Rung {
  title: string;
  mechanic: string;
  /** The task, in terms of the board this rung builds. */
  objective: (row: string) => string;
  window: ParWindow;
}

/**
 * One ladder; every rung's MECHANIC is written against the board that rung
 * builds (see `rowFor`), and its window against that board's par:
 * (tail − 1) i-steps + pin + j-steps + exchange + floor(tail/2) swaps + seal,
 * or (n − 1) i-steps + floor(n/2) swaps + seal when the row has no dip.
 * Calibrated on the Easy sizes; a harder problem's window ends higher.
 */
const RUNGS: readonly Rung[] = [
  {
    title: 'The dip at the end',
    mechanic:
      'When the last two values rise, the dip is the second-to-last tile and the tail is one value long: pin it, exchange the pair, and a one-tile tail needs no flip.',
    objective: (row) =>
      `Turn ${row} into its next arrangement — the last two values rise: pin, exchange, seal.`,
    window: { min: 3, max: 3 },
  },
  {
    title: 'A falling tail',
    mechanic:
      'i walks left while each value is ≥ the one after it, and the first strict rise from the right is the dip. Here the rightmost value already beats the dip, so j exchanges where it starts.',
    objective: (row) =>
      `Turn ${row} into its next arrangement: walk i over the falling tail, pin the dip, exchange, flip the tail.`,
    window: { min: 5, max: 8 },
  },
  {
    title: 'Past the small values',
    mechanic:
      'Here the right end of the tail is not bigger than the dip: j steps left past every value ≤ it, and the first bigger one is the successor — the smallest value that can take the dip’s place.',
    objective: (row) =>
      `Turn ${row} into its next arrangement: walk j past the values ≤ the dip before you exchange.`,
    window: { min: 7, max: 11 },
  },
  {
    title: 'Equal is not a dip',
    mechanic:
      'This row repeats values. Equal neighbours in the tail are not a dip — the rise must be strict — and the tail value equal to the dip is not its successor: exchanging equals would change nothing.',
    objective: (row) =>
      `Turn ${row} into its next arrangement — values repeat, so the rise and the successor must both be strict.`,
    window: { min: 9, max: 13 },
  },
  {
    title: 'The last arrangement',
    mechanic:
      'Every pair falls from left to right, so i walks off the left end without finding a dip: this is the last arrangement, and flipping the whole row gives the first — ascending.',
    objective: (row) =>
      `Turn ${row} into its next arrangement — no pair rises, so it wraps around to the first.`,
    window: { min: 7, max: 10 },
  },
];

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

const descending = (values: readonly number[]): number[] => [...values].sort((a, b) => b - a);

/**
 * A row of distinct digits whose dip sits right before a strictly falling tail
 * of `tail` values, with the successor `steps` places in from the right end —
 * 0 means j exchanges without a step. Of tail + 1 values sorted high to low,
 * the dip is the one with exactly (tail − steps) values above it; the rest,
 * still falling, are the tail.
 */
function dippedRow(prefix: number, tail: number, steps: number, rng: ArcadeRng): number[] {
  const picked = rng.shuffle(DIGITS).slice(0, prefix + tail + 1);
  const ranked = descending(picked.slice(prefix));
  const dipAt = tail - steps;
  return [...picked.slice(0, prefix), ranked[dipAt]!, ...ranked.filter((_, at) => at !== dipAt)];
}

/**
 * The duplicates rung: a falling tail of `tail` values made of bigger values,
 * one copy of the dip's own value, then smaller values — with one value
 * repeated as an equal neighbour pair among the bigger or the smaller ones.
 * j steps past the smaller values and the dip's copy, so it always steps.
 */
function repeatedRow(prefix: number, tail: number, rng: ArcadeRng): number[] {
  const repeatBig = rng.int(0, 1) === 0;
  const small = repeatBig ? rng.int(0, tail - 3) : rng.int(2, tail - 2);
  const big = tail - 1 - small;
  const distinctBig = big - (repeatBig ? 1 : 0);
  const distinctSmall = small - (repeatBig ? 0 : 1);
  const picked = rng.shuffle(DIGITS).slice(0, prefix + distinctBig + distinctSmall + 1);
  const ranked = descending(picked.slice(prefix));
  const dip = ranked[distinctBig]!;
  const bigs = ranked.slice(0, distinctBig);
  const smalls = ranked.slice(distinctBig + 1);
  const twin = repeatBig ? bigs : smalls;
  const at = rng.int(0, twin.length - 1);
  // A copy next to its original keeps the falling order: an equal neighbour pair.
  twin.splice(at, 0, twin[at]!);
  return [...picked.slice(0, prefix), dip, ...bigs, dip, ...smalls];
}

/**
 * The board for one rung. `wiggle` alternates per attempt so successive draws
 * differ in size; `step` grows every board with the problem's difficulty.
 */
function rowFor(index: number, step: number, attempt: number, rng: ArcadeRng): number[] {
  const wiggle = attempt % 2;
  const prefix = 1 + (Math.floor(attempt / 2) % 2);
  if (index === 0) return dippedRow(2 + step + wiggle, 1, 0, rng);
  if (index === 1) return dippedRow(prefix, 2 + step + wiggle, 0, rng);
  if (index === 2) {
    const tail = 3 + step + wiggle;
    return dippedRow(prefix, tail, rng.int(1, tail - 1), rng);
  }
  if (index === 3) return repeatedRow(prefix, 4 + step + wiggle, rng);
  const n = Math.min(DIGITS.length, 6 + step + wiggle);
  return descending(rng.shuffle(DIGITS).slice(0, n));
}

/**
 * One next-permutation ladder — this problem's own rows. Par is the canonical
 * run's length; each rung's builder fixes the shape its mechanic describes,
 * and the window only picks the size.
 */
export function buildNextPermutationArcadeLevels(spec: ProblemArcadeSpec): PermuteLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|permute`);
  const step = difficultyStep(spec.difficulty);

  return RUNGS.map((rung, index) =>
    pickArcadeLevel<PermuteLevel>(
      (attempt) => {
        const nums = rowFor(index, step, attempt, rng);
        const draft: PermuteLevel = {
          id: arcadeLevelId(index),
          title: rung.title,
          objective: rung.objective(`[${nums.join(', ')}]`),
          lesson: arcadeLesson(spec, index, rung.mechanic),
          nums,
          par: 3,
        };
        try {
          return { ...draft, par: simulateCanonical(draft).actions };
        } catch {
          return { ...draft, par: Number.MAX_SAFE_INTEGER };
        }
      },
      // A harder problem plays a bigger board, so its window ends higher than
      // the Easy ladder the rung was calibrated on.
      { min: rung.window.min, max: rung.window.max + 2 * step },
    ),
  );
}
