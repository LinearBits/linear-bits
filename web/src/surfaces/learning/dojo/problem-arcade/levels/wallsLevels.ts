import {
  mostWater,
  simulateCanonical,
  trappedWater,
  type WallsLevel,
  type WallsMode,
} from '@/surfaces/learning/dojo/games/shorter-wall/engine/walls';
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

/**
 * Which record rule a problem runs. The move law is the same for every problem
 * here — only the shorter wall moves — but what the wall is FOR differs: the
 * container problem stamps (r − l) · min(h[l], h[r]); the rain problems retire
 * the wall against its side max. The table is the source of truth; the phrases
 * below are the same problems' own recipe text, for a seed the table has not met.
 */
const MODE_BY_PLUGIN: Record<string, WallsMode> = {
  'prep-arrays-trap-most-water': 'area',
  'prep-arrays-trap-rain-water': 'rain',
  'prep-stacks-queues-trapping-rain-water': 'rain',
};

const MODE_PHRASES: readonly [phrase: string, mode: WallsMode][] = [
  ['area=(r-l)*min(h[l],h[r])', 'area'],
  ['add sidemax-height', 'rain'],
  ['track `maxl` and `maxr`', 'rain'],
];

export function wallsModeFor(spec: ProblemArcadeSpec): WallsMode {
  const tabled = MODE_BY_PLUGIN[spec.pluginId];
  if (tabled) return tabled;
  const haystack = `${spec.pattern} ${spec.nextMove}`.toLowerCase();
  const phrased = MODE_PHRASES.find(([phrase]) => haystack.includes(phrase));
  return phrased ? phrased[1] : 'rain';
}

/** Walls on each rung before the difficulty step widens the shore. */
const BASE_SIZES = [5, 6, 8, 10, 12] as const;

const TITLES: Record<WallsMode, readonly string[]> = {
  area: [
    'Widest pair first',
    'Tied at the ends',
    'Tall and narrow',
    'Two candidates',
    'The long shore',
  ],
  rain: ['First rain', 'Tied at the ends', 'The valley', 'Two basins', 'The long shore'],
};

/**
 * Rung for rung, what the board is built to show. MECHANICS is written against
 * this list — the same index must describe the same shape.
 */
const SHAPES = ['ragged', 'tiedEnds', 'valley', 'twoBasins', 'wide'] as const;
type Shape = (typeof SHAPES)[number];

const MECHANICS: Record<WallsMode, readonly string[]> = {
  area: [
    'The outer pair is the widest container; only moving the shorter wall can still win.',
    'When the two walls tie, either may move — both lose the same width for the same height.',
    'A narrower pair beats a wide one when both of its walls are tall: stamp only what beats the best.',
    'Every wall is judged once and retired for good — n − 1 moves settle every pair worth checking.',
    'One pass from both ends, no pair revisited: that is O(n) over the n(n − 1)/2 pairs a brute force would list.',
  ],
  rain: [
    'Retire the shorter wall: below its side max it fills, at or above it becomes the max.',
    'When the two walls tie, either may retire — the far side already holds a wall at least as tall.',
    'maxL and maxR only climb, so every wall below its side max fills exactly to that max.',
    'Two pools, one law: the wall that raises a side max holds nothing; walls under it fill.',
    'n − 1 retirements, two comparisons each, no prefix or suffix table: O(n) time, O(1) space.',
  ],
};

/** Area rungs: how many pairs must beat the best for the stamp to be a real call. */
const STAMPS_WANTED = [2, 2, 3, 3, 3] as const;

/**
 * Rain rungs: how many walls must actually FILL. Rain par is 2(n − 1) whatever
 * the heights are, so the par window cannot tell a real shoreline from a dry
 * one — without this a rung that teaches the fill/raise split can hold a single
 * fill. Rung 3 additionally has to hold the two pools its lesson names.
 */
const FILLS_WANTED = [3, 3, 4, 5, 6] as const;

/** Calibrated against the authored Shorter Wall ladder: area 6, 8 · rain 10, 16, 22. */
const PAR_WINDOWS: Record<WallsMode, readonly ParWindow[]> = {
  area: [
    { min: 5, max: 9 },
    { min: 6, max: 11 },
    { min: 8, max: 15 },
    { min: 11, max: 19 },
    { min: 13, max: 24 },
  ],
  rain: [
    { min: 6, max: 12 },
    { min: 10, max: 16 },
    { min: 14, max: 20 },
    { min: 18, max: 24 },
    { min: 22, max: 28 },
  ],
};

function ragged(rng: ArcadeRng, n: number, low: number, high: number): number[] {
  return Array.from({ length: n }, () => rng.int(low, high));
}

/** Tall shoulders, low floor: the water sits in one pool. */
function valley(rng: ArcadeRng, n: number, low: number, high: number): number[] {
  const heights = ragged(rng, n, low, Math.max(low, high - 2));
  heights[0] = rng.int(high - 1, high);
  heights[n - 1] = rng.int(high - 1, high);
  const dip = rng.int(1, n - 2);
  heights[dip] = low;
  return heights;
}

/**
 * Three tall walls with two dips between them. The divider has to stand at
 * least as tall as both shoulders, or the water simply spills over it and the
 * two basins are one pool — which is the shape this rung's lesson is about.
 */
function twoBasins(rng: ArcadeRng, n: number, low: number, high: number): number[] {
  const heights = ragged(rng, n, low, Math.max(low, high - 3));
  const middle = rng.int(2, n - 3);
  heights[0] = rng.int(high - 1, high);
  heights[n - 1] = rng.int(high - 1, high);
  heights[middle] = Math.max(heights[0]!, heights[n - 1]!);
  heights[rng.int(1, middle - 1)] = low;
  heights[rng.int(middle + 1, n - 2)] = low;
  return heights;
}

/** How many separate pools of water a shoreline holds. */
export function waterPools(heights: readonly number[]): number {
  const n = heights.length;
  const suffix = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i -= 1) suffix[i] = Math.max(heights[i]!, suffix[i + 1] ?? 0);
  let prefix = 0;
  let pools = 0;
  let wet = false;
  for (let i = 0; i < n; i += 1) {
    prefix = Math.max(prefix, heights[i]!);
    const depth = Math.min(prefix, suffix[i]!) - heights[i]!;
    if (depth > 0) {
      if (!wet) pools += 1;
      wet = true;
    } else {
      wet = false;
    }
  }
  return pools;
}

function buildHeights(
  shape: Shape,
  rng: ArcadeRng,
  n: number,
  low: number,
  high: number,
): number[] {
  switch (shape) {
    case 'valley':
      return valley(rng, n, low, high);
    case 'twoBasins':
      return twoBasins(rng, n, low, high);
    case 'tiedEnds': {
      const heights = ragged(rng, n, low, high);
      const end = rng.int(Math.max(low, 1), high - 1);
      heights[0] = end;
      heights[n - 1] = end;
      return heights;
    }
    default: {
      const heights = ragged(rng, n, low, high);
      // A ragged shore still needs one tall wall a side, or nothing pools.
      if (shape === 'wide') {
        heights[rng.int(0, 1)] = high;
        heights[rng.int(n - 2, n - 1)] = high;
      }
      return heights;
    }
  }
}

/**
 * One shorter-wall ladder — this problem's own shoreline.
 *
 * Rain rungs cost exactly two keys a wall (name the shorter one, give it its
 * verdict), so the shore widens rung by rung; area rungs cost one move a wall
 * plus one stamp per new best, and never use a wall of height 0, which would
 * make the first pair worth nothing.
 */
export function buildWallsArcadeLevels(spec: ProblemArcadeSpec): WallsLevel[] {
  const mode = wallsModeFor(spec);
  const rng = arcadeRng(`${spec.pluginId}|walls`);
  const step = difficultyStep(spec.difficulty);
  return SHAPES.map((shape, index) => {
    const title = TITLES[mode][index]!;
    return pickArcadeLevel<WallsLevel>((attempt) => {
      const n = BASE_SIZES[index]! + step + (attempt % 2);
      const low = mode === 'area' ? 1 : 0;
      const high = 4 + step + Math.min(index, 2);
      const heights = buildHeights(shape, rng, n, low, high);
      if (mode === 'area') {
        // Tall outer walls make the first pair the answer and the rest of the
        // walk a formality; low shoulders leave the best container inside.
        heights[0] = rng.int(1, Math.max(1, high - 2));
        heights[n - 1] = shape === 'tiedEnds' ? heights[0]! : rng.int(1, Math.max(1, high - 2));
      }
      const answer = mode === 'area' ? mostWater(heights) : trappedWater(heights);
      const draft: WallsLevel = {
        id: arcadeLevelId(index),
        title,
        objective:
          mode === 'area'
            ? `Close ${countLabel(n, 'wall')} in from both ends, stamping each container that beats the best.`
            : `Retire ${countLabel(n - 1, 'wall')} shorter-first, filling each to its side max or raising it.`,
        lesson: arcadeLesson(spec, index, MECHANICS[mode][index]!),
        mode,
        heights,
        par: 12,
      };
      // A shore that traps nothing, or a container worth nothing, teaches nothing.
      if (answer <= 0) return { ...draft, par: Number.MAX_SAFE_INTEGER };
      try {
        const run = simulateCanonical(draft);
        const par = run.actions;
        // An area walk that stamps once and then only moves is a rain walk
        // without the rain: each rung wants at least this many new bests.
        const stamps = par - (n - 1);
        if (mode === 'area' && stamps < STAMPS_WANTED[index]!) {
          return { ...draft, par: Number.MAX_SAFE_INTEGER };
        }
        if (mode === 'rain') {
          const fills = run.state.fills.filter((fill) => fill > 0).length;
          if (fills < FILLS_WANTED[index]!) return { ...draft, par: Number.MAX_SAFE_INTEGER };
          if (shape === 'twoBasins' && waterPools(heights) < 2) {
            return { ...draft, par: Number.MAX_SAFE_INTEGER };
          }
        }
        return { ...draft, par };
      } catch {
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[mode][index]!);
  });
}
