/**
 * Pure shorter-wall engine for the Shorter Wall dojo game.
 * Two pointers stand on the outermost walls of a bar chart and close in. The
 * one law every level shares: only the shorter wall may move inward — the
 * taller wall is the one still worth keeping. What happens to the wall the
 * pointers stand on depends on the level's mode:
 *   area — the pair is a container; stamp its area when it beats the best.
 *   rain — the shorter wall is retired: it either fills to its side's running
 *          maximum (maxL / maxR) or, standing at or above it, becomes that max.
 */

export type WallsMode = 'area' | 'rain';

export type WallsSide = 'left' | 'right';

export interface WallsLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  mode: WallsMode;
  /** Wall heights, left to right. */
  heights: number[];
  par: number;
}

export interface WallsState {
  l: number;
  r: number;
  /** Which pointer retired each column, or null while it still stands between them. */
  retired: readonly (WallsSide | null)[];
  /** Area: the best container stamped so far, and the pair that set it. */
  best: number;
  bestPair: { l: number; r: number } | null;
  /** Area: how many pairs the player has actually stamped. */
  stamps: number;
  /** Rain: the tallest wall each side has retired so far. */
  maxL: number;
  maxR: number;
  /** Rain: water collected in total, and on each column. */
  water: number;
  fills: readonly number[];
  /** Rain: the wall the player has named as shorter and still owes a verdict. */
  open: WallsSide | null;
  done: boolean;
}

export type WallsMove =
  | { kind: 'left' }
  | { kind: 'right' }
  | { kind: 'stamp' }
  | { kind: 'fill' }
  | { kind: 'raise' };

type WallsMoveError =
  | 'done'
  | 'tallerWall'
  | 'missedBest'
  | 'notBetter'
  | 'alreadyStamped'
  | 'wallOpen'
  | 'noWallOpen'
  | 'notBelowMax'
  | 'notAboveMax'
  | 'wrongMode';

export type WallsMoveResult =
  | {
      ok: true;
      state: WallsState;
      kind: WallsMove['kind'];
      /** Rain: water this verdict added to the total. */
      added?: number;
    }
  | {
      ok: false;
      reason: WallsMoveError;
      /** The wall or amount the refused key was standing on. */
      value?: number;
      /** What it was measured against. */
      other?: number;
      /** The side the refusal is about. */
      side?: WallsSide;
    };

/** (r − l) · min(h[l], h[r]): what the two walls the pointers stand on can hold. */
export function pairArea(level: WallsLevel, state: Pick<WallsState, 'l' | 'r'>): number {
  const left = level.heights[state.l]!;
  const right = level.heights[state.r]!;
  return (state.r - state.l) * Math.min(left, right);
}

/** Which wall the law lets move: the shorter one, or either when they tie. */
export function shorterSide(
  level: WallsLevel,
  state: Pick<WallsState, 'l' | 'r'>,
): WallsSide | 'tie' {
  const left = level.heights[state.l]!;
  const right = level.heights[state.r]!;
  if (left === right) return 'tie';
  return left < right ? 'left' : 'right';
}

export function sideMax(state: WallsState, side: WallsSide): number {
  return side === 'left' ? state.maxL : state.maxR;
}

/** The column a side's pointer stands on. */
export function sideIndex(state: Pick<WallsState, 'l' | 'r'>, side: WallsSide): number {
  return side === 'left' ? state.l : state.r;
}

/** Brute force: the most water any two walls hold — the answer the area walk must reach. */
export function mostWater(heights: readonly number[]): number {
  let best = 0;
  for (let l = 0; l < heights.length; l += 1) {
    for (let r = l + 1; r < heights.length; r += 1) {
      best = Math.max(best, (r - l) * Math.min(heights[l]!, heights[r]!));
    }
  }
  return best;
}

/** Brute force: water trapped by prefix and suffix maxima — the answer the rain walk must reach. */
export function trappedWater(heights: readonly number[]): number {
  const n = heights.length;
  const suffix = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i -= 1) {
    suffix[i] = Math.max(heights[i]!, suffix[i + 1] ?? 0);
  }
  let prefix = 0;
  let water = 0;
  for (let i = 0; i < n; i += 1) {
    prefix = Math.max(prefix, heights[i]!);
    water += Math.min(prefix, suffix[i]!) - heights[i]!;
  }
  return water;
}

export function createState(level: WallsLevel): WallsState {
  const n = level.heights.length;
  return {
    l: 0,
    r: Math.max(0, n - 1),
    retired: new Array<WallsSide | null>(n).fill(null),
    best: 0,
    bestPair: null,
    stamps: 0,
    maxL: 0,
    maxR: 0,
    water: 0,
    fills: new Array<number>(n).fill(0),
    open: null,
    done: n <= 1,
  };
}

export function isComplete(state: WallsState): boolean {
  return state.done;
}

function retire(state: WallsState, side: WallsSide): WallsState {
  const column = sideIndex(state, side);
  const retired = [...state.retired];
  retired[column] = side;
  const l = side === 'left' ? state.l + 1 : state.l;
  const r = side === 'right' ? state.r - 1 : state.r;
  return { ...state, l, r, retired, open: null, done: l >= r };
}

export function applyMove(level: WallsLevel, state: WallsState, move: WallsMove): WallsMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const heights = level.heights;

  if (move.kind === 'left' || move.kind === 'right') {
    const side: WallsSide = move.kind;
    if (state.open !== null) {
      return { ok: false, reason: 'wallOpen', side: state.open };
    }
    const shorter = shorterSide(level, state);
    if (shorter !== 'tie' && shorter !== side) {
      return {
        ok: false,
        reason: 'tallerWall',
        side,
        value: heights[sideIndex(state, side)]!,
        other: heights[sideIndex(state, shorter)]!,
      };
    }
    if (level.mode === 'area') {
      const area = pairArea(level, state);
      if (area > state.best) {
        return { ok: false, reason: 'missedBest', value: area, other: state.best };
      }
      return { ok: true, kind: move.kind, state: retire(state, side) };
    }
    return { ok: true, kind: move.kind, state: { ...state, open: side } };
  }

  if (move.kind === 'stamp') {
    if (level.mode !== 'area') return { ok: false, reason: 'wrongMode' };
    const area = pairArea(level, state);
    if (state.bestPair && state.bestPair.l === state.l && state.bestPair.r === state.r) {
      return { ok: false, reason: 'alreadyStamped', value: area, other: state.best };
    }
    if (area <= state.best) {
      return { ok: false, reason: 'notBetter', value: area, other: state.best };
    }
    return {
      ok: true,
      kind: move.kind,
      state: {
        ...state,
        best: area,
        bestPair: { l: state.l, r: state.r },
        stamps: state.stamps + 1,
      },
    };
  }

  // fill / raise
  if (level.mode !== 'rain') return { ok: false, reason: 'wrongMode' };
  if (state.open === null) return { ok: false, reason: 'noWallOpen' };
  const side = state.open;
  const column = sideIndex(state, side);
  const height = heights[column]!;
  const max = sideMax(state, side);
  if (move.kind === 'fill') {
    if (height >= max) {
      return { ok: false, reason: 'notBelowMax', side, value: height, other: max };
    }
    const added = max - height;
    const fills = [...state.fills];
    fills[column] = added;
    return {
      ok: true,
      kind: move.kind,
      added,
      state: retire({ ...state, water: state.water + added, fills }, side),
    };
  }
  if (height < max) {
    return { ok: false, reason: 'notAboveMax', side, value: height, other: max };
  }
  const raised = side === 'left' ? { ...state, maxL: height } : { ...state, maxR: height };
  return { ok: true, kind: move.kind, added: 0, state: retire(raised, side) };
}

export interface CanonicalRun {
  actions: number;
  state: WallsState;
}

/**
 * The textbook run: stamp a pair the moment it beats the best, give an opened
 * wall its verdict, and otherwise move the shorter wall — the right one on a
 * tie, as the recipes' strict `height[l] < height[r]` does.
 */
export function simulateCanonical(level: WallsLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = level.heights.length * 4 + 8;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    let move: WallsMove;
    if (level.mode === 'rain' && state.open !== null) {
      const height = level.heights[sideIndex(state, state.open)]!;
      move = height < sideMax(state, state.open) ? { kind: 'fill' } : { kind: 'raise' };
    } else if (level.mode === 'area' && pairArea(level, state) > state.best) {
      move = { kind: 'stamp' };
    } else {
      move = shorterSide(level, state) === 'left' ? { kind: 'left' } : { kind: 'right' };
    }
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`canonical walls run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical walls run did not finish ${level.id}`);
}

export const LEVELS: WallsLevel[] = [
  {
    id: 'wl-01',
    title: 'Widest pair first',
    objective: 'Stamp the first pair, then close in — only ever moving the shorter wall.',
    lesson:
      'The outermost pair is the widest container there will ever be. Moving the taller wall inward can only lose width without gaining height; moving the shorter wall is the only move that can still win. Stamp a pair only when it beats the best.',
    mode: 'area',
    heights: [3, 6, 2, 5, 5],
    par: 6,
  },
  {
    id: 'wl-02',
    title: 'Tall and narrow',
    objective: 'Find the container that beats the wide-but-low outer pair.',
    lesson:
      'A narrower pair can hold more when both of its walls are tall. Each step throws away one wall for good, so every pair you stand on is judged once: better than the best, stamp it; not better, move on. When the two walls tie, either one may go.',
    mode: 'area',
    heights: [2, 8, 1, 7, 3, 6, 2],
    par: 8,
  },
  {
    id: 'wl-03',
    title: 'First rain',
    objective: 'Retire the shorter wall each time: fill it to its side max, or raise that max.',
    lesson:
      'Water over a wall stands as high as the lower of the tallest walls to its left and right. When the left wall is the shorter one, the right side already holds something taller, so its water depends only on maxL — the tallest wall the left pointer has retired. Below maxL it fills; at or above, it becomes the new maxL.',
    mode: 'rain',
    heights: [2, 0, 1, 3, 1, 2],
    par: 10,
  },
  {
    id: 'wl-04',
    title: 'Two basins',
    objective: 'Walk both pointers inward across two separate pools.',
    lesson:
      'maxL and maxR only ever climb. A wall that raises its side max holds no water itself; every lower wall retired after it on that side fills up to the max. The pointers meet on the last wall standing, which is never under water.',
    mode: 'rain',
    heights: [3, 1, 2, 0, 4, 1, 0, 2, 3],
    par: 16,
  },
  {
    id: 'wl-05',
    title: 'The long shore',
    objective: 'A wide, ragged shoreline: one pass, no wall visited twice.',
    lesson:
      'Every key here is one of the two comparisons the algorithm makes: which end is shorter, and whether that wall sits under its side max. n walls, n − 1 retirements, and the total is exact — that is O(n) with O(1) extra space.',
    mode: 'rain',
    heights: [1, 4, 2, 0, 3, 1, 5, 0, 2, 1, 3, 2],
    par: 22,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
