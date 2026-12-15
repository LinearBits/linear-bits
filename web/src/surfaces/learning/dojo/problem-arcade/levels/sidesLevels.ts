import {
  bruteForceProducts,
  simulateCanonical,
  type SidesLevel,
} from '@/surfaces/learning/dojo/games/prefix-suffix/engine/sides';
import { countLabel } from '@/lib/utils/plural';
import {
  arcadeLesson,
  arcadeLevelId,
  arcadeRng,
  pickArcadeLevel,
  type ArcadeRng,
  type ParWindow,
  type ProblemArcadeSpec,
} from './arcadeSpec';

/** Every product a board shows stays small enough to check in your head. */
const MAX_PRODUCT = 120;

/** What a rung's board is made of. */
type RungShape = 'positives' | 'one' | 'zero' | 'negatives' | 'mixed';

interface Rung {
  title: string;
  shape: RungShape;
  mechanic: string;
  window: ParWindow;
}

/**
 * One ladder; every rung's MECHANIC is written against the board that rung
 * builds, and its window against the closed-form par 4n + 1 of that board
 * (13 for three values, 17 for four, 21–25 for five or six). Calibrated
 * against the authored Both Sides ladder (13, 17, 17, 17, 21 actions).
 *
 * The rungs name their value counts, so a harder problem does not grow them:
 * the one problem on this board is Easy.
 */
const RUNGS: readonly Rung[] = [
  {
    title: 'Left, then right',
    shape: 'positives',
    mechanic:
      'Three small positives: pass 1 writes the product left of each slot, pass 2 multiplies in the product right of it, and nums[i] never lands in its own out[i].',
    window: { min: 13, max: 13 },
  },
  {
    title: 'A 1 changes nothing',
    shape: 'one',
    mechanic:
      'Four values, one of them a 1: folding the 1 leaves the register where it was, and out at the 1’s own slot is the product of the other three.',
    window: { min: 17, max: 17 },
  },
  {
    title: 'One zero',
    shape: 'zero',
    mechanic:
      'One 0 sits inside the row: pass 1 zeroes every slot to its right, pass 2 zeroes every slot to its left, and only the zero’s own slot — the product of all the others — survives.',
    window: { min: 17, max: 17 },
  },
  {
    title: 'Signs ride along',
    shape: 'negatives',
    mechanic:
      'Negatives fold into pre and suf like any value, each one flipping the register’s sign — so out[i] ends negative exactly when an odd number of the other values are.',
    window: { min: 17, max: 17 },
  },
  {
    title: 'The whole row',
    shape: 'mixed',
    mechanic:
      'Five or six values with signs mixed are the same loop, longer: write then fold at every cell in both passes, 4n + 1 keys, O(n) time — and no division, so no zero can break it.',
    window: { min: 21, max: 25 },
  },
];

/** A magnitude from 1..5, leaning small so five-value products stay readable. */
const MAGNITUDES = [1, 2, 2, 3, 3, 4, 5] as const;

function placeAt(values: number[], index: number, value: number): number[] {
  const row = [...values];
  row.splice(index, 0, value);
  return row;
}

function numsFor(shape: RungShape, rng: ArcadeRng): number[] {
  if (shape === 'positives') return Array.from({ length: 3 }, () => rng.int(2, 5));
  if (shape === 'one') {
    const rest = Array.from({ length: 3 }, () => rng.int(2, 5));
    return placeAt(rest, rng.int(0, 3), 1);
  }
  if (shape === 'zero') {
    // Inside the row, never on an end: then each pass zeroes a side of it.
    const rest = Array.from({ length: 3 }, () => rng.int(1, 5));
    return placeAt(rest, rng.int(1, 2), 0);
  }
  if (shape === 'negatives') {
    const negatives = rng.int(1, 2);
    const row = Array.from({ length: 4 }, (_, index) => {
      const magnitude = rng.int(1, 5);
      return index < negatives ? -magnitude : magnitude;
    });
    return rng.shuffle(row);
  }
  // Five or six values, at least one of each sign, and at most one zero. Two
  // zeros would be a true board — every slot's others still hold a 0, so every
  // slot ends 0 — but an all-zero answer is a quiet capstone for the ladder.
  const n = rng.int(5, 6);
  const zeros = rng.int(0, 1);
  const row = Array.from({ length: n }, (_, index) => {
    if (index < zeros) return 0;
    const magnitude = rng.pick(MAGNITUDES);
    if (index === zeros) return -magnitude;
    if (index === zeros + 1) return magnitude;
    return rng.int(0, 1) === 0 ? -magnitude : magnitude;
  });
  return rng.shuffle(row);
}

/** A drawn row that is not this rung's board: products past readable, or no contrast. */
function rejects(shape: RungShape, nums: readonly number[]): boolean {
  const out = bruteForceProducts(nums);
  if (out.some((product) => Math.abs(product) > MAX_PRODUCT)) return true;
  // Three equal values would print one number three times: no left and right to tell apart.
  if (shape === 'positives') return new Set(nums).size === 1;
  return false;
}

function objectiveFor(nums: readonly number[]): string {
  const n = nums.length;
  const zeros = nums.filter((value) => value === 0).length;
  const negatives = nums.filter((value) => value < 0).length;
  const extra =
    zeros >= 2
      ? ' Two zeros: every slot’s others hold a 0.'
      : zeros === 1
        ? ' One of them is 0.'
        : negatives > 0
          ? ` ${countLabel(negatives, 'value is', 'values are')} negative.`
          : '';
  return `Fill out[0..${n - 1}] with the product of every other value: write pre and fold going right, turn, then multiply in suf going left.${extra}`;
}

/**
 * One prefix × suffix ladder — this problem's own rows. The par of a board is
 * closed-form (4n + 1), so the window does the sizing and the canonical run
 * only confirms it; a row whose products grow past readable is redrawn.
 */
export function buildPrefixSuffixArcadeLevels(spec: ProblemArcadeSpec): SidesLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|sides`);

  return RUNGS.map((rung, index) =>
    pickArcadeLevel<SidesLevel>(() => {
      const nums = numsFor(rung.shape, rng);
      const draft: SidesLevel = {
        id: arcadeLevelId(index),
        title: rung.title,
        objective: objectiveFor(nums),
        lesson: arcadeLesson(spec, index, rung.mechanic),
        nums,
        par: 3,
      };
      if (rejects(rung.shape, nums)) return { ...draft, par: Number.MAX_SAFE_INTEGER };
      try {
        return { ...draft, par: simulateCanonical(draft).actions };
      } catch {
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, rung.window),
  );
}
