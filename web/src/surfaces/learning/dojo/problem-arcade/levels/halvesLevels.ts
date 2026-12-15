import {
  isSorted,
  simulateCanonical,
  subsetSums,
  type HalvesLevel,
} from '@/surfaces/learning/dojo/games/meet-middle/engine/halves';
import { countLabel } from '@/lib/utils/plural';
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

const TITLES = [
  'Split the valley',
  'Sort one side',
  'Meet in the middle',
  'Two pairs on the line',
  'The whole survey',
];

/**
 * Rung 4 is the one named for how many pairs land, so it is named from its own
 * board rather than from the authored ladder's: the generator aims the target
 * at two, but a half that cannot reach two must not claim it anyway.
 */
function pairsTitle(pairs: number): string {
  if (pairs >= 3) return 'Pairs all down the line';
  return pairs === 2 ? 'Two pairs on the line' : 'One pair on the line';
}

/**
 * The far half of a three-phase rung is one depth read twice, so its table is
 * {0, t, 2t}. Two left sums can therefore reach the same target only when they
 * differ by t or by 2t: these are the depths that let rung 4 seat a second pair
 * at all, and drawing t from them is what makes its name true.
 */
function twinsSeatingTwoPairs(left: readonly number[]): number[] {
  const sums = [...new Set(subsetSums(left))];
  const gaps = new Set<number>();
  for (const one of sums) {
    for (const other of sums) {
      const gap = one - other;
      if (gap <= 0) continue;
      gaps.add(gap);
      if (gap % 2 === 0) gaps.add(gap / 2);
    }
  }
  return [...gaps].sort((a, b) => a - b);
}

/**
 * Rung 4's target is not merely one a left sum can reach: it is the one the most
 * left sums reach at once, so the second pair its name promises really lands.
 */
function aimedTarget(left: readonly number[], table: readonly number[], rng: ArcadeRng): number {
  const queries = [...new Set(subsetSums(left))];
  const landed = (candidate: number): number =>
    queries.filter((query) => table.includes(candidate - query)).length;
  const candidates = [...new Set(queries.flatMap((query) => table.map((row) => query + row)))];
  const most = Math.max(...candidates.map(landed));
  return rng.pick(candidates.filter((candidate) => landed(candidate) === most));
}

/** How far each rung runs. MECHANICS below is written against this, rung for rung. */
const PHASES: readonly (1 | 2 | 3)[] = [1, 2, 3, 3, 3];

const MECHANICS = [
  'Half the valley is 2^(n/2) subsets, an exponent small enough to walk by hand.',
  'Enumerate one half, then sort the other: the sort is what the join will lean on.',
  'A sorted far table answers each left sum with a few probes instead of a sweep.',
  'Every left sum asks the same question: is target minus me somewhere in there?',
  'Two halves and one sorted table roughly double the input size you can handle.',
];

/** Calibrated against the authored Halfway House ladder (6, 15, 25, 27, 29 actions). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 4, max: 16 },
  { min: 9, max: 20 },
  { min: 16, max: 22 },
  { min: 22, max: 26 },
  { min: 26, max: 29 },
];

/**
 * One meet-in-the-middle ladder — this problem's own little valley.
 *
 * The sizes here are what keeps the drill playable rather than merely correct:
 * the left walk costs 2^(k+1) - 2 keys and the join costs one binary search per
 * left sum, so a half of three readings already outruns any sane par. Rungs that
 * reach the join therefore keep two readings a side, and the far half repeats a
 * reading so its table folds to three rows.
 */
export function buildHalvesArcadeLevels(spec: ProblemArcadeSpec): HalvesLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|halves`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    const phases = PHASES[index]!;
    return pickArcadeLevel<HalvesLevel>((attempt) => {
      // Only the enumerate-only rung can afford a wider half.
      const halfSize = index === 0 && step > 0 ? 3 : 2;
      const spread = 4 + step * 2;
      const left = Array.from({ length: halfSize }, () => rng.int(1, spread));

      let right: number[];
      if (phases === 3) {
        // The same depth read twice: two subsets collapse onto one sum, so the
        // table the join searches stays three rows wide.
        const twin = index === 3 ? rng.pick(twinsSeatingTwoPairs(left)) : rng.int(2, 5 + step);
        right = [twin, twin];
      } else if (index === 1) {
        const low = rng.int(1, spread);
        right = [low, low + rng.int(1, 2 + step)];
      } else {
        right = Array.from({ length: halfSize }, () => rng.int(1, spread));
      }

      const table = [...new Set(subsetSums(right))].sort((a, b) => a - b);
      // The target is built out of a real pair, so at least one left sum has a
      // partner waiting — a join that can never hit teaches nothing. Rung 4 is
      // the rung named for landing more than one, so it takes the target that
      // lands the most rather than merely one that lands one.
      // Both picks can land on the empty subset, and a target of 0 makes every
      // query but one search the table for a negative number no subset sum can
      // hold — a search that cannot hit on any board of non-negative items.
      const pairTarget = (): number => rng.pick(subsetSums(left)) + rng.pick(table);
      let target = index === 3 ? aimedTarget(left, table, rng) : pairTarget();
      for (let retry = 0; target <= 0 && retry < 8; retry += 1) target = pairTarget();
      if (target <= 0) target = Math.max(...subsetSums(left)) + Math.max(...table);

      const jumbled = [...table];
      const nudge = (): void => {
        const at = rng.int(0, jumbled.length - 2);
        [jumbled[at], jumbled[at + 1]] = [jumbled[at + 1]!, jumbled[at]!];
      };
      const nudges = phases === 3 ? 1 + ((attempt + step) % 2) : 2 + ((attempt + step) % 4);
      for (let count = 0; count < nudges; count += 1) nudge();
      // Two nudges that pick the same slot cancel, and a table handed over in
      // order gives the sort phase this rung names no legal swap at all — the
      // board would read "still jumbled" over an ordered table and refuse every
      // w. The table is strictly increasing, so one more nudge always breaks it.
      if (phases > 1) {
        while (jumbled.length > 1 && isSorted(jumbled)) nudge();
      }

      const draft: HalvesLevel = {
        id: arcadeLevelId(index),
        title,
        objective:
          phases === 1
            ? `Walk all ${countLabel(2 ** left.length, 'subset')} of the left half, take by take and skip by skip.`
            : phases === 2
              ? `Walk the left half, then bubble the far team's ${countLabel(table.length, 'row')} into order.`
              : `Walk, sort, then search the far table for ${target} minus each left sum.`,
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        items: [...left, ...right],
        target,
        phases,
        rightSums: jumbled,
        par: 12,
      };
      try {
        const run = simulateCanonical(draft);
        return {
          ...draft,
          par: run.actions,
          title: index === 3 ? pairsTitle(run.state.pairs.length) : title,
        };
      } catch {
        // A draft the canonical run cannot settle is not a level.
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[index]!);
  });
}
