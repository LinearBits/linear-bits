/**
 * Pure nearest-smaller-stack engine for the Valley Floor dojo game.
 * Bars are walked left→right over an index stack that reads low to high from
 * bottom to top. A newcomer no shorter than the top is pushed; a newcomer that
 * DROPS below the top pops it, and every pop pays out: in area mode the popped
 * bar settles its rectangle (height × the gap between the new top and the
 * newcomer), in chunk mode the popped chunk max folds into a carried max that
 * is pushed back once nothing taller is left. Once every bar is in, the end of
 * the row closes whatever still stands — the flush, one key per leftover bar.
 */

export type ValleyMode = 'area' | 'chunks';

export type ValleyPhase = 'scan' | 'flush' | 'done';

interface ValleyRect {
  /** Which row of the matrix this rectangle stood in (0 for a plain histogram). */
  row: number;
  /** Leftmost and rightmost bar the rectangle spans, inclusive. */
  left: number;
  right: number;
  height: number;
  area: number;
}

export interface ValleyLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  mode: ValleyMode;
  /**
   * Area mode: the histogram's bar heights. Chunk mode: the array to cut.
   * Ignored when `grid` is set — the rows derive their own heights.
   */
  values: number[];
  /**
   * Area mode only: a binary matrix whose rows become histograms in turn
   * (Maximal Rectangle). Every row is the same width.
   */
  grid?: number[][];
  par: number;
}

export interface ValleyState {
  /** Which row's histogram is on the board (always 0 without a grid). */
  row: number;
  /** The heights being walked: the row's derived histogram, or the values. */
  heights: readonly number[];
  /** Index of the incoming bar; heights.length once every bar is pushed. */
  next: number;
  /**
   * Area mode: indices of bars whose right edge is still unknown, heights
   * non-decreasing bottom→top. Chunk mode: each open chunk's max, low to high.
   */
  stack: readonly number[];
  /** Area mode: the largest rectangle settled so far, across every row. */
  best: number;
  /** Area mode: the rectangle the last pop settled. */
  lastRect: ValleyRect | null;
  /** Area mode: how many rectangles have been settled, across every row. */
  settled: number;
  /** Chunk mode: the max carried through a merge, or null outside one. */
  carry: number | null;
  /** Chunk mode: where each open chunk starts, parallel to `stack`. */
  chunkStarts: readonly number[];
  /** Chunk mode: where the chunk being merged starts, or null outside a merge. */
  carryStart: number | null;
  done: boolean;
}

export type ValleyMove = { kind: 'push' } | { kind: 'pop' } | { kind: 'flush' };

type ValleyMoveError =
  | 'done'
  | 'allPushed'
  | 'mustPop'
  | 'stackEmpty'
  | 'topNotTaller'
  | 'notFlushing';

export type ValleyMoveResult =
  | {
      ok: true;
      state: ValleyState;
      kind: ValleyMove['kind'];
      /** Area mode: the rectangle this pop or flush settled. */
      rect?: ValleyRect;
      /** The flush that emptied the stack moved the board on to the next row. */
      rowAdvanced?: boolean;
      /** Chunk mode: this pop folded the top into the carry, which now reads this. */
      carried?: number;
      /** Chunk mode: this push closed a merge by pushing the carried max. */
      pushedCarry?: boolean;
    }
  | {
      ok: false;
      reason: ValleyMoveError;
      /** The height (or chunk max) on top of the stack. */
      top?: number;
      /** The incoming bar's height (or value). */
      incoming?: number;
    };

export function rowCount(level: ValleyLevel): number {
  return level.grid ? level.grid.length : 1;
}

export function columnCount(level: ValleyLevel): number {
  return level.grid ? (level.grid[0]?.length ?? 0) : level.values.length;
}

/**
 * The histogram a row of the matrix stands for: each column is how many ones
 * stand on top of each other ending at that row — a one stacks on the height
 * above it, a zero resets the column. Without a grid the values are the bars.
 */
export function rowHeights(level: ValleyLevel, row: number): number[] {
  if (!level.grid) return [...level.values];
  let heights = new Array<number>(columnCount(level)).fill(0);
  for (let r = 0; r <= row; r += 1) {
    const cells = level.grid[r]!;
    heights = heights.map((height, column) => (cells[column] ? height + 1 : 0));
  }
  return heights;
}

export function phaseOf(state: ValleyState): ValleyPhase {
  if (state.done) return 'done';
  return state.next >= state.heights.length ? 'flush' : 'scan';
}

/** The bar or chunk max on top of the stack, in the units the mode stacks. */
export function topValue(state: ValleyState, mode: ValleyMode): number | null {
  const top = state.stack[state.stack.length - 1];
  if (top === undefined) return null;
  return mode === 'area' ? state.heights[top]! : top;
}

export function createState(level: ValleyLevel): ValleyState {
  return {
    row: 0,
    heights: rowHeights(level, 0),
    next: 0,
    stack: [],
    best: 0,
    lastRect: null,
    settled: 0,
    carry: null,
    chunkStarts: [],
    carryStart: null,
    done: false,
  };
}

export function isComplete(state: ValleyState): boolean {
  return state.done;
}

/** Brute force: the largest rectangle under a histogram, for checking the pass. */
export function largestRectangle(heights: readonly number[]): number {
  let best = 0;
  for (let left = 0; left < heights.length; left += 1) {
    let floor = Number.POSITIVE_INFINITY;
    for (let right = left; right < heights.length; right += 1) {
      floor = Math.min(floor, heights[right]!);
      best = Math.max(best, floor * (right - left + 1));
    }
  }
  return best;
}

/** Brute force: the largest rectangle any row's histogram of this level holds. */
export function bestAreaOf(level: ValleyLevel): number {
  let best = 0;
  for (let row = 0; row < rowCount(level); row += 1) {
    best = Math.max(best, largestRectangle(rowHeights(level, row)));
  }
  return best;
}

/**
 * Brute force: the most chunks the array splits into so that sorting each chunk
 * sorts the whole — a cut after i is legal when nothing left of it exceeds
 * anything right of it.
 */
export function chunkCount(values: readonly number[]): number {
  if (values.length === 0) return 0;
  let chunks = 1;
  let prefixMax = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < values.length - 1; i += 1) {
    prefixMax = Math.max(prefixMax, values[i]!);
    const suffixMin = Math.min(...values.slice(i + 1));
    if (prefixMax <= suffixMin) chunks += 1;
  }
  return chunks;
}

function settle(
  level: ValleyLevel,
  state: ValleyState,
  kind: 'pop' | 'flush',
  rightEdge: number,
): ValleyMoveResult {
  const stack = state.stack.slice(0, -1);
  const popped = state.stack[state.stack.length - 1]!;
  const newTop = stack[stack.length - 1] ?? -1;
  const height = state.heights[popped]!;
  const width = rightEdge - newTop - 1;
  const rect: ValleyRect = {
    row: state.row,
    left: newTop + 1,
    right: rightEdge - 1,
    height,
    area: height * width,
  };
  let next: ValleyState = {
    ...state,
    stack,
    best: Math.max(state.best, rect.area),
    lastRect: rect,
    settled: state.settled + 1,
  };
  let rowAdvanced = false;
  if (kind === 'flush' && stack.length === 0) {
    if (state.row + 1 < rowCount(level)) {
      rowAdvanced = true;
      next = { ...next, row: state.row + 1, heights: rowHeights(level, state.row + 1), next: 0 };
    } else {
      next = { ...next, done: true };
    }
  }
  return rowAdvanced
    ? { ok: true, kind, state: next, rect, rowAdvanced }
    : { ok: true, kind, state: next, rect };
}

function applyArea(level: ValleyLevel, state: ValleyState, move: ValleyMove): ValleyMoveResult {
  const n = state.heights.length;
  const top = state.stack[state.stack.length - 1];
  const topHeight = top === undefined ? undefined : state.heights[top]!;
  const incoming = state.heights[state.next];

  if (move.kind === 'flush') {
    if (state.next < n) {
      return { ok: false, reason: 'notFlushing', incoming: incoming! };
    }
    if (top === undefined) return { ok: false, reason: 'stackEmpty' };
    return settle(level, state, 'flush', n);
  }

  if (state.next >= n) {
    return {
      ok: false,
      reason: 'allPushed',
      ...(topHeight !== undefined ? { top: topHeight } : {}),
    };
  }

  if (move.kind === 'push') {
    if (topHeight !== undefined && topHeight > incoming!) {
      return { ok: false, reason: 'mustPop', top: topHeight, incoming: incoming! };
    }
    return {
      ok: true,
      kind: 'push',
      state: { ...state, stack: [...state.stack, state.next], next: state.next + 1 },
    };
  }

  if (top === undefined) return { ok: false, reason: 'stackEmpty', incoming: incoming! };
  if (topHeight! <= incoming!) {
    return { ok: false, reason: 'topNotTaller', top: topHeight!, incoming: incoming! };
  }
  return settle(level, state, 'pop', state.next);
}

function applyChunks(state: ValleyState, move: ValleyMove): ValleyMoveResult {
  const n = state.heights.length;
  const top = state.stack[state.stack.length - 1];
  const incoming = state.heights[state.next];

  if (move.kind === 'flush') {
    // Chunk mode has no sentinel: the last push is the last move.
    return { ok: false, reason: 'notFlushing', ...(incoming !== undefined ? { incoming } : {}) };
  }
  if (state.next >= n) {
    return { ok: false, reason: 'allPushed', ...(top !== undefined ? { top } : {}) };
  }

  if (move.kind === 'push') {
    if (top !== undefined && top > incoming!) {
      return { ok: false, reason: 'mustPop', top, incoming: incoming! };
    }
    const pushed = state.carry ?? incoming!;
    const next = state.next + 1;
    const nextState: ValleyState = {
      ...state,
      stack: [...state.stack, pushed],
      chunkStarts: [...state.chunkStarts, state.carryStart ?? state.next],
      carry: null,
      carryStart: null,
      next,
      done: next >= n,
    };
    return state.carry === null
      ? { ok: true, kind: 'push', state: nextState }
      : { ok: true, kind: 'push', state: nextState, pushedCarry: true };
  }

  if (top === undefined) return { ok: false, reason: 'stackEmpty', incoming: incoming! };
  if (top <= incoming!) return { ok: false, reason: 'topNotTaller', top, incoming: incoming! };
  const carried = Math.max(state.carry ?? Number.NEGATIVE_INFINITY, top);
  const poppedStart = state.chunkStarts[state.chunkStarts.length - 1] ?? state.next;
  return {
    ok: true,
    kind: 'pop',
    carried,
    state: {
      ...state,
      stack: state.stack.slice(0, -1),
      chunkStarts: state.chunkStarts.slice(0, -1),
      carry: carried,
      carryStart: Math.min(state.carryStart ?? poppedStart, poppedStart),
    },
  };
}

export function applyMove(
  level: ValleyLevel,
  state: ValleyState,
  move: ValleyMove,
): ValleyMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  return level.mode === 'area' ? applyArea(level, state, move) : applyChunks(state, move);
}

export interface CanonicalRun {
  actions: number;
  state: ValleyState;
}

/** The move the algorithm itself makes from here. */
export function canonicalMove(level: ValleyLevel, state: ValleyState): ValleyMove {
  const n = state.heights.length;
  if (state.next >= n) return { kind: 'flush' };
  const top = topValue(state, level.mode);
  if (top !== null && top > state.heights[state.next]!) return { kind: 'pop' };
  return { kind: 'push' };
}

/**
 * The textbook pass: push while the top is no taller, pop a taller top, and
 * once every bar is in, flush the leftovers against the end of the row — row
 * after row when there is a matrix.
 */
export function simulateCanonical(level: ValleyLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = rowCount(level) * columnCount(level) * 2 + 8;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const result = applyMove(level, state, canonicalMove(level, state));
    if (!result.ok) {
      throw new Error(`canonical valley run blocked on ${level.id}: ${result.reason}`);
    }
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical valley run did not finish ${level.id}`);
}

export const LEVELS: ValleyLevel[] = [
  {
    id: 'vy-01',
    title: 'Rising valley',
    objective: 'Walk a rising histogram, then let the end of the row close every bar.',
    lesson:
      'A bar joins the stack while it is no shorter than the top, so a rising histogram never pops until the row runs out. Then the flush settles each bar in turn: its own height across everything to its right.',
    mode: 'area',
    values: [1, 3, 4, 5, 7],
    par: 10,
  },
  {
    id: 'vy-02',
    title: 'The classic drop',
    objective: 'Settle the classic [2, 1, 5, 6, 2, 3] block, pop by pop.',
    lesson:
      'When a bar drops below the top, the top is finished: nothing further right can be as tall. Pop it and it settles a rectangle of its own height, as wide as the gap between the new top and the newcomer.',
    mode: 'area',
    values: [2, 1, 5, 6, 2, 3],
    par: 12,
  },
  {
    id: 'vy-03',
    title: 'Chunk the river',
    objective: 'Cut [2, 1, 3, 4, 4, 3, 5] into the most chunks that sort into place.',
    lesson:
      'Same stack, new payoff: each entry is one chunk’s max. A value under the top cannot open a chunk — it merges into the chunk that holds the top, popping every larger max and pushing the largest one back.',
    mode: 'chunks',
    values: [2, 1, 3, 4, 4, 3, 5],
    par: 10,
  },
  {
    id: 'vy-04',
    title: 'Row by row',
    objective: 'Treat each row of a 3 × 4 matrix of ones as a histogram and keep the best area.',
    lesson:
      'A row of a binary matrix is a histogram once each column counts the ones stacked above it. Every row runs the same pass, and the answer is the largest rectangle any row ever settled.',
    mode: 'area',
    values: [],
    grid: [
      [1, 0, 1, 1],
      [1, 1, 1, 1],
      [0, 1, 1, 1],
    ],
    par: 24,
  },
  {
    id: 'vy-05',
    title: 'Long valley',
    objective: 'Settle all seven bars of [6, 2, 5, 4, 5, 1, 6] in one pass.',
    lesson:
      'Seven bars, fourteen keys: every bar is pushed once and popped once, so the pass costs 2n however jagged the valley. The stack only ever holds bars whose right edge is still unknown.',
    mode: 'area',
    values: [6, 2, 5, 4, 5, 1, 6],
    par: 14,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
