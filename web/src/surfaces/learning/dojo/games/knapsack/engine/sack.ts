/**
 * Pure knapsack-sweep engine for the Sack Sweep dojo game.
 * One item at a time is walked across a single capacity row dp[0..W]. The
 * whole content of the drill is the direction of that walk: an item that may
 * be packed once sweeps right-to-left, so dp[w - wt] still reads the row from
 * before this item; a coin that may be used any number of times sweeps
 * left-to-right, so dp[w - c] may already count this coin. At every cell the
 * sweep visits, the player either writes the recurrence or skips a cell it
 * cannot change.
 */

export type SackMode = 'once' | 'count';

export type SackDirection = 'left' | 'right';

export interface SackItem {
  /** Weight for a 0/1 item, denomination for a coin. */
  weight: number;
  /** Value of a 0/1 item; ignored (and 0) for coins. */
  value: number;
}

export interface SackLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** once: max value, each item at most once. count: ways to make the amount, coins unbounded. */
  mode: SackMode;
  /** The row runs dp[0..capacity]. */
  capacity: number;
  items: SackItem[];
  par: number;
}

export interface SackState {
  dp: readonly number[];
  /** Index of the item on the sweep; items.length once the last one has swept. */
  item: number;
  /** The direction chosen for the current item, or null before the sweep starts. */
  direction: SackDirection | null;
  /** The capacity cell the sweep stands on, or null when no sweep is running. */
  cursor: number | null;
  /** The row as it stood after each finished item — the 0/1 traceback reads these. */
  rows: readonly (readonly number[])[];
  done: boolean;
}

export type SackMove =
  | { kind: 'sweepLeft' }
  | { kind: 'sweepRight' }
  | { kind: 'write' }
  | { kind: 'skip' };

type SackMoveError =
  | 'done'
  | 'sweepRunning'
  | 'wrongDirection'
  | 'needDirection'
  | 'noGain'
  | 'gain'
  | 'noWays'
  | 'hasWays';

export type SackMoveResult =
  | {
      ok: true;
      state: SackState;
      kind: SackMove['kind'];
      /** The cell this key wrote, and what it now holds. */
      wrote?: { cell: number; value: number };
      /** This key finished an item's sweep. */
      itemDone?: boolean;
    }
  | {
      ok: false;
      reason: SackMoveError;
      /** What the cell under the cursor holds now. */
      have?: number;
      /** What the recurrence would put there (once), or the ways it would add (count). */
      offer?: number;
      /** The cell the recurrence reads: cursor − weight. */
      read?: number;
    };

/** The cells an item's sweep visits, in sweep order, for a given direction. */
export function sweepCells(level: SackLevel, item: number, direction: SackDirection): number[] {
  const weight = level.items[item]?.weight;
  if (weight === undefined || weight > level.capacity) return [];
  const cells: number[] = [];
  for (let w = weight; w <= level.capacity; w += 1) cells.push(w);
  return direction === 'left' ? cells.reverse() : cells;
}

/** The direction the mode's algorithm needs: once-only right-to-left, unbounded left-to-right. */
export function requiredDirection(mode: SackMode): SackDirection {
  return mode === 'once' ? 'left' : 'right';
}

export function createState(level: SackLevel): SackState {
  const dp = Array.from({ length: level.capacity + 1 }, () => 0);
  if (level.mode === 'count') dp[0] = 1;
  return { dp, item: 0, direction: null, cursor: null, rows: [], done: false };
}

export function isComplete(state: SackState): boolean {
  return state.done;
}

export interface CellOffer {
  /** cursor − weight: the earlier subproblem the recurrence reads. */
  read: number;
  have: number;
  /** once: dp[read] + value. count: dp[read], the ways being added. */
  offer: number;
  /** Whether the recurrence changes the cell at all. */
  improves: boolean;
}

/** What the recurrence proposes at the cell under the cursor, or null when no sweep runs. */
export function offerAt(level: SackLevel, state: SackState): CellOffer | null {
  if (state.cursor === null) return null;
  const item = level.items[state.item];
  if (!item) return null;
  const read = state.cursor - item.weight;
  const have = state.dp[state.cursor]!;
  if (level.mode === 'once') {
    const offer = state.dp[read]! + item.value;
    return { read, have, offer, improves: offer > have };
  }
  const offer = state.dp[read]!;
  return { read, have, offer, improves: offer > 0 };
}

function advanceCursor(level: SackLevel, state: SackState, dp: readonly number[]): SackState {
  const cells = sweepCells(level, state.item, state.direction!);
  const at = cells.indexOf(state.cursor!);
  const nextCell = cells[at + 1];
  if (nextCell !== undefined) return { ...state, dp, cursor: nextCell };
  return finishItem(level, { ...state, dp });
}

function finishItem(level: SackLevel, state: SackState): SackState {
  const item = state.item + 1;
  const rows = [...state.rows, [...state.dp]];
  return {
    ...state,
    item,
    rows,
    direction: null,
    cursor: null,
    done: item >= level.items.length,
  };
}

export function applyMove(level: SackLevel, state: SackState, move: SackMove): SackMoveResult {
  if (state.done) return { ok: false, reason: 'done' };

  if (move.kind === 'sweepLeft' || move.kind === 'sweepRight') {
    if (state.direction !== null) return { ok: false, reason: 'sweepRunning' };
    const direction: SackDirection = move.kind === 'sweepLeft' ? 'left' : 'right';
    // The wrong way round is the classic bug: a once-only item swept upward
    // reads a cell it already rewrote, so it can pack itself over and over —
    // the unbounded answer; a coin swept downward never sees itself and counts
    // subsets instead of multisets.
    if (direction !== requiredDirection(level.mode)) {
      return { ok: false, reason: 'wrongDirection' };
    }
    const cells = sweepCells(level, state.item, direction);
    const started: SackState = { ...state, direction, cursor: cells[0] ?? null };
    // An item heavier than the whole sack has no cell to visit: its loop runs
    // zero times and the next item is up.
    if (cells.length === 0) {
      return { ok: true, kind: move.kind, itemDone: true, state: finishItem(level, started) };
    }
    return { ok: true, kind: move.kind, state: started };
  }

  if (state.direction === null || state.cursor === null) {
    return { ok: false, reason: 'needDirection' };
  }
  const offer = offerAt(level, state)!;

  if (move.kind === 'write') {
    if (!offer.improves) {
      return {
        ok: false,
        reason: level.mode === 'once' ? 'noGain' : 'noWays',
        have: offer.have,
        offer: offer.offer,
        read: offer.read,
      };
    }
    const dp = [...state.dp];
    const value = level.mode === 'once' ? offer.offer : offer.have + offer.offer;
    dp[state.cursor] = value;
    const next = advanceCursor(level, state, dp);
    return {
      ok: true,
      kind: move.kind,
      wrote: { cell: state.cursor, value },
      itemDone: next.item !== state.item,
      state: next,
    };
  }

  if (offer.improves) {
    return {
      ok: false,
      reason: level.mode === 'once' ? 'gain' : 'hasWays',
      have: offer.have,
      offer: offer.offer,
      read: offer.read,
    };
  }
  const next = advanceCursor(level, state, state.dp);
  return { ok: true, kind: move.kind, itemDone: next.item !== state.item, state: next };
}

/** The finished row the algorithm itself produces — what the board must end on. */
export function solveReference(level: SackLevel): number[] {
  const dp = Array.from({ length: level.capacity + 1 }, () => 0);
  if (level.mode === 'count') dp[0] = 1;
  for (const item of level.items) {
    if (level.mode === 'once') {
      for (let w = level.capacity; w >= item.weight; w -= 1) {
        dp[w] = Math.max(dp[w]!, dp[w - item.weight]! + item.value);
      }
    } else {
      for (let w = item.weight; w <= level.capacity; w += 1) {
        dp[w] = dp[w]! + dp[w - item.weight]!;
      }
    }
  }
  return dp;
}

/** Brute force over every subset: the best value a once-only sack can hold. */
export function bestValueBruteForce(level: SackLevel): number {
  let best = 0;
  const n = level.items.length;
  for (let mask = 0; mask < 1 << n; mask += 1) {
    let weight = 0;
    let value = 0;
    for (let i = 0; i < n; i += 1) {
      if (mask & (1 << i)) {
        weight += level.items[i]!.weight;
        value += level.items[i]!.value;
      }
    }
    if (weight <= level.capacity) best = Math.max(best, value);
  }
  return best;
}

/** Brute force over multisets: the ways to make the amount, order ignored. */
export function waysBruteForce(level: SackLevel): number {
  const coins = level.items.map((item) => item.weight);
  const walk = (from: number, left: number): number => {
    if (left === 0) return 1;
    let total = 0;
    for (let i = from; i < coins.length; i += 1) {
      if (coins[i]! <= left) total += walk(i, left - coins[i]!);
    }
    return total;
  };
  return walk(0, level.capacity);
}

/**
 * Which items the finished once-only sack holds, read off the per-item rows:
 * an item that lifted dp[w] over the row before it is in the sack at w.
 */
export function packedItems(level: SackLevel, state: SackState): number[] {
  if (level.mode !== 'once' || state.rows.length !== level.items.length) return [];
  const packed: number[] = [];
  let w = level.capacity;
  for (let i = level.items.length - 1; i >= 0; i -= 1) {
    const before = i === 0 ? 0 : state.rows[i - 1]![w]!;
    if (state.rows[i]![w]! !== before) {
      packed.push(i);
      w -= level.items[i]!.weight;
    }
  }
  return packed.reverse();
}

export interface CanonicalRun {
  actions: number;
  writes: number;
  skips: number;
  state: SackState;
}

/**
 * The textbook run: point each item the way its mode demands, then write every
 * cell the recurrence improves and skip every cell it cannot.
 */
export function simulateCanonical(level: SackLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  let writes = 0;
  let skips = 0;
  const limit = level.items.length * (level.capacity + 2) + 8;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, writes, skips, state };
    let move: SackMove;
    if (state.direction === null) {
      move = { kind: requiredDirection(level.mode) === 'left' ? 'sweepLeft' : 'sweepRight' };
    } else {
      const offer = offerAt(level, state)!;
      move = { kind: offer.improves ? 'write' : 'skip' };
      if (offer.improves) writes += 1;
      else skips += 1;
    }
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`canonical sack run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical sack run did not finish ${level.id}`);
}

function once(weight: number, value: number): SackItem {
  return { weight, value };
}

function coin(weight: number): SackItem {
  return { weight, value: 0 };
}

export const LEVELS: SackLevel[] = [
  {
    id: 'ks-01',
    title: 'One row, two items',
    objective: 'Sweep two once-only items across dp[0..5] and read the best value off dp[5].',
    lesson:
      'A 0/1 knapsack needs no grid: one capacity row is enough, as long as each item walks it from the right. Reading dp[w − wt] on the way down means you read the row as it stood before this item, so the item can only ever be packed once.',
    mode: 'once',
    capacity: 5,
    items: [once(3, 4), once(2, 3)],
    par: 9,
  },
  {
    id: 'ks-02',
    title: 'Once means once',
    objective:
      'Three items, capacity 7: write only where dp[w − wt] + value beats what the cell holds.',
    lesson:
      'Every cell is a decision: does packing this item on top of the best sack of the remaining room beat the best sack without it? The max keeps the old answer when it does not, and skipping that cell is as much a move as writing it.',
    mode: 'once',
    capacity: 7,
    items: [once(2, 3), once(3, 4), once(4, 6)],
    par: 18,
  },
  {
    id: 'ks-03',
    title: 'Count the ways',
    objective:
      'Coins {2, 3}, amount 6: start from dp[0] = 1 and add dp[w − c] into dp[w] for each coin.',
    lesson:
      'Counting ways is the same sweep in the other direction. A coin may be reused, so dp[w − c] should already include this coin — sweep left-to-right and it does. The row starts from one way to make nothing.',
    mode: 'count',
    capacity: 6,
    items: [coin(2), coin(3)],
    par: 11,
  },
  {
    id: 'ks-04',
    title: 'Combinations, not orders',
    objective: 'Coins {2, 3, 4}, amount 9: one coin at a time, each swept upward through the row.',
    lesson:
      'Coin-outer, amount-inner is what makes these combinations rather than orderings: every way is built in one coin order, smallest coin first, so 2 + 3 and 3 + 2 are one way. Swap the loops and the same row counts permutations.',
    mode: 'count',
    capacity: 9,
    items: [coin(2), coin(3), coin(4)],
    par: 24,
  },
  {
    id: 'ks-05',
    title: 'Full sack',
    objective:
      'Four once-only items, capacity 8: sweep each from the right and then read the packed set back.',
    lesson:
      'The per-item rows are the proof: an item that lifted dp[w] over the row before it is in the sack at w, and stepping down by its weight finds the next. Right-to-left is the only reason those rows stay honest.',
    mode: 'once',
    capacity: 8,
    items: [once(2, 3), once(3, 4), once(4, 5), once(5, 8)],
    par: 26,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
