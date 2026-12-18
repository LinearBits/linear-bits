/**
 * Pure elementary-sort engine for the Ripple Row dojo game.
 * One strip of tiles, sorted in place by the three O(n²) sorts every course
 * opens with. Every key is one verdict on one comparison: bubble asks "is this
 * adjacent pair inverted?", insertion asks "is the neighbour to the left of the
 * key larger?", selection asks "is this tile below the running minimum?". The
 * bookkeeping keys — seal a pass, take a key, place a key, place a minimum —
 * are the lines of the recipe that are not comparisons.
 */

export type RippleMode = 'bubble' | 'insertion' | 'selection';

export interface RippleLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  mode: RippleMode;
  /** The strip as it is handed over, left to right. */
  values: number[];
  par: number;
}

export interface RippleState {
  values: readonly number[];
  /**
   * Bubble: the first index of the sealed suffix — everything from here on is
   * final. Insertion and selection: the length of the sealed prefix.
   */
  boundary: number;
  /**
   * Bubble: the left tile of the pair under the cursor; equal to boundary − 1
   * once every pair of the pass has its verdict. Selection: the tile being
   * examined; equal to values.length once the scan is over. Insertion: unused.
   */
  cursor: number;
  /** Insertion: where the lifted key currently sits, or null between keys. */
  key: number | null;
  /** Selection: the running minimum of the scan. */
  min: number;
  /** Bubble: swaps made in the current pass — zero at the seal means sorted. */
  passSwaps: number;
  swaps: number;
  comparisons: number;
  /** Bubble: passes sealed. Insertion: keys placed. Selection: minima placed. */
  rounds: number;
  done: boolean;
}

export type RippleMove =
  | { kind: 'advance' }
  | { kind: 'swap' }
  | { kind: 'mark' }
  | { kind: 'take' }
  | { kind: 'place' };

type RippleMoveError =
  | 'done'
  | 'wrongMode'
  | 'inverted'
  | 'inOrder'
  | 'passOver'
  | 'passNotOver'
  | 'noKey'
  | 'keyLifted'
  | 'atEdge'
  | 'neighbourLarger'
  | 'neighbourNotLarger'
  | 'newMinimum'
  | 'notSmaller'
  | 'scanOver'
  | 'scanNotOver';

export type RippleMoveResult =
  | {
      ok: true;
      state: RippleState;
      kind: RippleMove['kind'];
      /** The tile values the key just judged, left then right. */
      left?: number | undefined;
      right?: number | undefined;
      /** This key ended a pass, a key, or a scan. */
      roundOver?: boolean;
      /** Bubble: the seal found a zero-swap pass and closed the whole strip. */
      earlyExit?: boolean;
    }
  | {
      ok: false;
      reason: RippleMoveError;
      /** The two values the refused key was standing on, where there are two. */
      left?: number | undefined;
      right?: number | undefined;
    };

export function isSortedValues(values: readonly number[]): boolean {
  return values.every((value, index) => index === 0 || values[index - 1]! <= value);
}

/** Pairs i < j with values[i] > values[j]: what an adjacent-swap sort has to undo. */
export function inversionCount(values: readonly number[]): number {
  let count = 0;
  for (let i = 0; i < values.length; i += 1) {
    for (let j = i + 1; j < values.length; j += 1) {
      if (values[i]! > values[j]!) count += 1;
    }
  }
  return count;
}

/**
 * Is this tile inside the shaded region behind the cursor. Bubble's sealed
 * suffix and selection's placed prefix are final — never touched again — but
 * insertion's prefix is only SORTED: a later key still shifts those tiles
 * right, so callers must not call it final in that mode. The lifted key is
 * never inside the region, even once it has shifted below the boundary.
 */
export function isSealed(level: RippleLevel, state: RippleState, index: number): boolean {
  if (state.done) return true;
  if (level.mode === 'bubble') return index >= state.boundary;
  if (level.mode === 'selection') return index < state.boundary;
  return index < state.boundary && index !== state.key;
}

export function createState(level: RippleLevel): RippleState {
  const n = level.values.length;
  const base = {
    values: [...level.values],
    key: null,
    passSwaps: 0,
    swaps: 0,
    comparisons: 0,
    rounds: 0,
    done: false,
  };
  if (level.mode === 'bubble') {
    const state: RippleState = { ...base, boundary: n, cursor: 0, min: -1 };
    return n <= 1 ? { ...state, boundary: 0, done: true } : state;
  }
  if (level.mode === 'insertion') {
    const state: RippleState = { ...base, boundary: Math.min(1, n), cursor: -1, min: -1 };
    return n <= 1 ? { ...state, done: true } : state;
  }
  const state: RippleState = { ...base, boundary: 0, cursor: 1, min: 0 };
  return n <= 1 ? { ...state, boundary: n, done: true } : state;
}

export function isComplete(state: RippleState): boolean {
  return state.done;
}

function swapped(values: readonly number[], i: number, j: number): number[] {
  const next = [...values];
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}

const BUBBLE_KEYS = new Set<RippleMove['kind']>(['advance', 'swap', 'place']);
const INSERTION_KEYS = new Set<RippleMove['kind']>(['take', 'swap', 'place']);
const SELECTION_KEYS = new Set<RippleMove['kind']>(['advance', 'mark', 'place']);

function bubbleMove(state: RippleState, move: RippleMove): RippleMoveResult {
  const passOver = state.cursor >= state.boundary - 1;
  const left = state.values[state.cursor];
  const right = state.values[state.cursor + 1];

  if (move.kind === 'place') {
    if (!passOver) return { ok: false, reason: 'passNotOver', left, right };
    const earlyExit = state.passSwaps === 0;
    const boundary = earlyExit ? 0 : state.boundary - 1;
    const done = boundary <= 1;
    return {
      ok: true,
      kind: move.kind,
      roundOver: true,
      earlyExit,
      state: {
        ...state,
        boundary: done ? 0 : boundary,
        cursor: 0,
        passSwaps: 0,
        rounds: state.rounds + 1,
        done,
      },
    };
  }

  if (passOver) return { ok: false, reason: 'passOver' };
  const inverted = left! > right!;
  if (move.kind === 'advance') {
    if (inverted) return { ok: false, reason: 'inverted', left, right };
    return {
      ok: true,
      kind: move.kind,
      left,
      right,
      state: { ...state, cursor: state.cursor + 1, comparisons: state.comparisons + 1 },
    };
  }
  if (!inverted) return { ok: false, reason: 'inOrder', left, right };
  return {
    ok: true,
    kind: move.kind,
    left,
    right,
    state: {
      ...state,
      values: swapped(state.values, state.cursor, state.cursor + 1),
      cursor: state.cursor + 1,
      comparisons: state.comparisons + 1,
      passSwaps: state.passSwaps + 1,
      swaps: state.swaps + 1,
    },
  };
}

function insertionMove(state: RippleState, move: RippleMove): RippleMoveResult {
  const n = state.values.length;
  if (move.kind === 'take') {
    if (state.key !== null) return { ok: false, reason: 'keyLifted' };
    return { ok: true, kind: move.kind, state: { ...state, key: state.boundary } };
  }
  if (state.key === null) return { ok: false, reason: 'noKey' };
  const key = state.key;
  const value = state.values[key]!;
  const neighbour = key > 0 ? state.values[key - 1] : undefined;
  const larger = neighbour !== undefined && neighbour > value;

  if (move.kind === 'swap') {
    if (neighbour === undefined) return { ok: false, reason: 'atEdge', right: value };
    if (!larger) return { ok: false, reason: 'neighbourNotLarger', left: neighbour, right: value };
    return {
      ok: true,
      kind: move.kind,
      left: neighbour,
      right: value,
      state: {
        ...state,
        values: swapped(state.values, key - 1, key),
        key: key - 1,
        comparisons: state.comparisons + 1,
        swaps: state.swaps + 1,
      },
    };
  }
  if (larger) return { ok: false, reason: 'neighbourLarger', left: neighbour, right: value };
  const boundary = state.boundary + 1;
  const done = boundary >= n;
  return {
    ok: true,
    kind: move.kind,
    roundOver: true,
    ...(neighbour !== undefined ? { left: neighbour } : {}),
    right: value,
    state: {
      ...state,
      key: null,
      boundary,
      comparisons: neighbour === undefined ? state.comparisons : state.comparisons + 1,
      rounds: state.rounds + 1,
      done,
    },
  };
}

function selectionMove(state: RippleState, move: RippleMove): RippleMoveResult {
  const n = state.values.length;
  const scanOver = state.cursor >= n;
  const minValue = state.values[state.min];
  const tile = state.values[state.cursor];

  if (move.kind === 'place') {
    if (!scanOver) return { ok: false, reason: 'scanNotOver', left: minValue, right: tile };
    const boundary = state.boundary + 1;
    const done = boundary >= n - 1;
    const moved = state.min !== state.boundary;
    return {
      ok: true,
      kind: move.kind,
      roundOver: true,
      left: minValue,
      right: state.values[state.boundary],
      state: {
        ...state,
        values: moved ? swapped(state.values, state.boundary, state.min) : state.values,
        boundary: done ? n : boundary,
        cursor: boundary + 1,
        min: boundary,
        swaps: moved ? state.swaps + 1 : state.swaps,
        rounds: state.rounds + 1,
        done,
      },
    };
  }

  if (scanOver) return { ok: false, reason: 'scanOver', left: minValue };
  const smaller = tile! < minValue!;
  if (move.kind === 'advance') {
    if (smaller) return { ok: false, reason: 'newMinimum', left: minValue, right: tile };
    return {
      ok: true,
      kind: move.kind,
      left: minValue,
      right: tile,
      state: { ...state, cursor: state.cursor + 1, comparisons: state.comparisons + 1 },
    };
  }
  if (!smaller) return { ok: false, reason: 'notSmaller', left: minValue, right: tile };
  return {
    ok: true,
    kind: move.kind,
    left: minValue,
    right: tile,
    state: {
      ...state,
      min: state.cursor,
      cursor: state.cursor + 1,
      comparisons: state.comparisons + 1,
    },
  };
}

export function applyMove(
  level: RippleLevel,
  state: RippleState,
  move: RippleMove,
): RippleMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const allowed =
    level.mode === 'bubble'
      ? BUBBLE_KEYS
      : level.mode === 'insertion'
        ? INSERTION_KEYS
        : SELECTION_KEYS;
  if (!allowed.has(move.kind)) return { ok: false, reason: 'wrongMode' };
  if (level.mode === 'bubble') return bubbleMove(state, move);
  if (level.mode === 'insertion') return insertionMove(state, move);
  return selectionMove(state, move);
}

/** The single legal verdict the recipe gives from this position. */
export function canonicalMove(level: RippleLevel, state: RippleState): RippleMove {
  if (level.mode === 'bubble') {
    if (state.cursor >= state.boundary - 1) return { kind: 'place' };
    return state.values[state.cursor]! > state.values[state.cursor + 1]!
      ? { kind: 'swap' }
      : { kind: 'advance' };
  }
  if (level.mode === 'insertion') {
    if (state.key === null) return { kind: 'take' };
    return state.key > 0 && state.values[state.key - 1]! > state.values[state.key]!
      ? { kind: 'swap' }
      : { kind: 'place' };
  }
  if (state.cursor >= state.values.length) return { kind: 'place' };
  return state.values[state.cursor]! < state.values[state.min]!
    ? { kind: 'mark' }
    : { kind: 'advance' };
}

export interface CanonicalRun {
  actions: number;
  state: RippleState;
}

/**
 * The textbook run of the level's own sort: one verdict per comparison, one
 * bookkeeping key per pass, key or scan. Deterministic, so it sets par.
 */
export function simulateCanonical(level: RippleLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const n = level.values.length;
  const limit = n * n * 2 + n * 3 + 8;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const result = applyMove(level, state, canonicalMove(level, state));
    if (!result.ok)
      throw new Error(`canonical ripple run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical ripple run did not finish ${level.id}`);
}

export const MODE_NAME: Record<RippleMode, string> = {
  bubble: 'bubble sort',
  insertion: 'insertion sort',
  selection: 'selection sort',
};

export const LEVELS: RippleLevel[] = [
  {
    id: 'rp-01',
    title: 'First ripple',
    objective: 'Bubble sort four tiles: judge each adjacent pair, seal each pass.',
    lesson:
      'Bubble sort walks adjacent pairs and swaps the inverted ones. Each swap undoes exactly one inversion, and by the end of a pass the largest unsorted tile has floated to the edge of the sealed suffix — that tile is final.',
    mode: 'bubble',
    values: [3, 1, 4, 2],
    par: 9,
  },
  {
    id: 'rp-02',
    title: 'Carry the key',
    objective: 'Insertion sort four tiles: take a key, shift it left past larger tiles, place it.',
    lesson:
      'Insertion sort grows a sorted prefix one key at a time. Each shift is one adjacent swap of the key with a larger left neighbour, so it also undoes exactly one inversion; the first neighbour that is not larger is where the key belongs.',
    mode: 'insertion',
    values: [4, 2, 3, 1],
    par: 11,
  },
  {
    id: 'rp-03',
    title: 'Hunt the minimum',
    objective: 'Selection sort five tiles: scan the suffix for its minimum, then place it.',
    lesson:
      'Selection sort never swaps mid-scan: it walks the whole unsorted suffix keeping a running minimum, then makes at most one swap per round. Even a nearly sorted strip costs the full scan — the comparison count does not depend on the input.',
    mode: 'selection',
    values: [1, 3, 2, 5, 4],
    par: 14,
  },
  {
    id: 'rp-04',
    title: 'Early exit',
    objective: 'Bubble sort six tiles, and let a zero-swap pass end the sort early.',
    lesson:
      'A pass that swaps nothing has proved every pair is in order, so the whole strip can be sealed at once. That early exit is what makes bubble sort linear on sorted input — and why the per-pass swap count is worth watching.',
    mode: 'bubble',
    values: [4, 1, 3, 2, 6, 5],
    par: 15,
  },
  {
    id: 'rp-05',
    title: 'Almost in order',
    objective: 'Insertion sort six nearly sorted tiles in about two actions per tile.',
    lesson:
      'Insertion sort is adaptive: a key that is already larger than its left neighbour costs one comparison and no shift. On nearly sorted input the whole sort runs in about 2n actions — the O(n) best case selection sort can never reach.',
    mode: 'insertion',
    values: [1, 2, 4, 3, 5, 6],
    par: 11,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
