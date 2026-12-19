/**
 * Pure next-permutation engine for the Dip & Flip dojo game.
 * Three scans, one cursor at a time, all from the right:
 *   1. dip — i walks left while the suffix from i is still non-increasing and
 *      is pinned on the first nums[i] < nums[i+1]. Walking off the left end
 *      means there is no dip: the row is the last arrangement.
 *   2. successor — j walks left past every value ≤ the dip and exchanges with
 *      the first bigger one: the rightmost value > nums[i], which in a
 *      non-increasing tail is the smallest value bigger than the dip.
 *   3. flip — lo and hi reverse the tail (still non-increasing after the
 *      exchange) into ascending order, one swap per pair, then seal.
 * Every key either is the algorithm's next step or is refused, so the board
 * can never drift from the textbook O(n), O(1)-space run.
 */

export type PermutePhase = 'dip' | 'successor' | 'flip' | 'done';

export interface PermuteLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** The row as handed over, before any scan. */
  nums: number[];
  par: number;
}

export interface PermuteState {
  row: readonly number[];
  phase: PermutePhase;
  /** The dip cursor while scanning; the pinned dip after that; -1 if the row had none. */
  i: number;
  /** The successor cursor; after the exchange, where the successor stood. -1 before. */
  j: number;
  /** The flip markers on the tail ends; -1 until the flip starts. */
  lo: number;
  hi: number;
}

export type PermuteMove =
  | { kind: 'step' }
  | { kind: 'pin' }
  | { kind: 'exchange' }
  | { kind: 'swap' }
  | { kind: 'seal' };

type PermuteMoveError =
  | 'done'
  /** A key that belongs to another phase of the recipe. */
  | 'wrongPhase'
  /** dip: h past a real dip. */
  | 'isDip'
  /** dip: p on a pair that does not rise. */
  | 'notDip'
  /** successor: h past the rightmost value bigger than the dip. */
  | 'isSuccessor'
  /** successor: x on a value that is not bigger than the dip. */
  | 'notBigger'
  /** flip: s once lo and hi have met or crossed. */
  | 'tailFlipped'
  /** flip: ↵ while lo and hi are still apart. */
  | 'tailOpen';

export type PermuteMoveResult =
  | {
      ok: true;
      state: PermuteState;
      kind: PermuteMove['kind'];
      /** Step: i walked off the left end — no dip, the whole row flips. */
      noDip?: boolean;
    }
  | {
      ok: false;
      reason: PermuteMoveError;
      /** The phase the refused key was pressed in. */
      phase: PermutePhase;
      /** The two values the refusal is about (cursor first). */
      left?: number;
      right?: number;
    };

/** The first state: i on the second-to-last tile, the one-tile suffix trivially non-increasing. */
export function createState(level: PermuteLevel): PermuteState {
  const n = level.nums.length;
  return { row: [...level.nums], phase: 'dip', i: Math.max(0, n - 2), j: -1, lo: -1, hi: -1 };
}

export function isComplete(state: PermuteState): boolean {
  return state.phase === 'done';
}

/** Where the flip phase starts: the tail after the dip, or the whole row when there is none. */
function startFlip(state: PermuteState, row: readonly number[], dip: number): PermuteState {
  return {
    ...state,
    row,
    phase: 'flip',
    i: dip,
    j: dip < 0 ? -1 : state.j,
    lo: dip + 1,
    hi: row.length - 1,
  };
}

/**
 * The suffix right of i: while scanning, the stretch the algorithm has proved
 * non-increasing so far; from the flip on, the tail being (or already) turned
 * ascending — the whole row when there was no dip. The board brackets it.
 */
export function tailRange(state: PermuteState): { lo: number; hi: number } {
  return { lo: state.i + 1, hi: state.row.length - 1 };
}

export function applyMove(
  level: PermuteLevel,
  state: PermuteState,
  move: PermuteMove,
): PermuteMoveResult {
  const { phase, row } = state;
  if (phase === 'done') return { ok: false, reason: 'done', phase };
  const n = level.nums.length;

  if (phase === 'dip') {
    const left = row[state.i]!;
    const right = row[state.i + 1]!;
    if (move.kind === 'step') {
      // A rising pair is the dip: walking past it would change a position
      // further left than needed and skip every arrangement in between.
      if (left < right) return { ok: false, reason: 'isDip', phase, left, right };
      if (state.i === 0) {
        // The whole row is non-increasing: the last arrangement wraps to the first.
        return { ok: true, kind: 'step', noDip: true, state: startFlip(state, row, -1) };
      }
      return { ok: true, kind: 'step', state: { ...state, i: state.i - 1 } };
    }
    if (move.kind === 'pin') {
      if (left >= right) return { ok: false, reason: 'notDip', phase, left, right };
      return { ok: true, kind: 'pin', state: { ...state, phase: 'successor', j: n - 1 } };
    }
    return { ok: false, reason: 'wrongPhase', phase, left, right };
  }

  if (phase === 'successor') {
    const dip = row[state.i]!;
    const value = row[state.j]!;
    if (move.kind === 'step') {
      // The first value bigger than the dip from the right is its successor;
      // anything further left is bigger still.
      if (value > dip) return { ok: false, reason: 'isSuccessor', phase, left: value, right: dip };
      return { ok: true, kind: 'step', state: { ...state, j: state.j - 1 } };
    }
    if (move.kind === 'exchange') {
      if (value <= dip) return { ok: false, reason: 'notBigger', phase, left: value, right: dip };
      const next = [...row];
      next[state.i] = value;
      next[state.j] = dip;
      return { ok: true, kind: 'exchange', state: startFlip(state, next, state.i) };
    }
    return { ok: false, reason: 'wrongPhase', phase, left: value, right: dip };
  }

  // Crossed markers on an even tail still stand on two tiles inside it.
  const left = row[state.lo]!;
  const right = row[state.hi]!;
  if (move.kind === 'swap') {
    // Once the markers meet (or cross on an even tail) every pair is swapped.
    if (state.lo >= state.hi) return { ok: false, reason: 'tailFlipped', phase, left, right };
    const next = [...row];
    next[state.lo] = right;
    next[state.hi] = left;
    return {
      ok: true,
      kind: 'swap',
      state: { ...state, row: next, lo: state.lo + 1, hi: state.hi - 1 },
    };
  }
  if (move.kind === 'seal') {
    if (state.lo < state.hi) return { ok: false, reason: 'tailOpen', phase, left, right };
    return { ok: true, kind: 'seal', state: { ...state, phase: 'done' } };
  }
  return { ok: false, reason: 'wrongPhase', phase, left, right };
}

/**
 * The textbook answer, computed directly: the row the board ends on. The
 * reference below checks it the slow way.
 */
export function goalRow(level: PermuteLevel): number[] {
  const row = [...level.nums];
  const n = row.length;
  let i = n - 2;
  while (i >= 0 && row[i]! >= row[i + 1]!) i -= 1;
  if (i >= 0) {
    let j = n - 1;
    while (row[j]! <= row[i]!) j -= 1;
    [row[i], row[j]] = [row[j]!, row[i]!];
  }
  for (let lo = i + 1, hi = n - 1; lo < hi; lo += 1, hi -= 1) {
    [row[lo], row[hi]] = [row[hi]!, row[lo]!];
  }
  return row;
}

/**
 * What the problem asks for, by brute force and independently of the scans:
 * walk the distinct arrangements of the multiset in sorted order and take the
 * one after the input — wrapping to the first (ascending) when the input is the
 * last. Fine for the n ≤ 9 boards this game plays.
 */
export function bruteForceNext(nums: readonly number[]): number[] {
  const values = [...new Set(nums)].sort((a, b) => a - b);
  const counts = values.map((value) => nums.filter((entry) => entry === value).length);
  const n = nums.length;
  const prefix: number[] = [];
  let first: number[] | null = null;
  let seenInput = false;
  let answer: number[] | null = null;

  const visit = (): boolean => {
    if (prefix.length === n) {
      const arrangement = [...prefix];
      first ??= arrangement;
      if (seenInput) {
        answer = arrangement;
        return true;
      }
      seenInput = arrangement.every((value, index) => value === nums[index]);
      return false;
    }
    for (let index = 0; index < values.length; index += 1) {
      const left = counts[index]!;
      if (left === 0) continue;
      counts[index] = left - 1;
      prefix.push(values[index]!);
      const stop = visit();
      prefix.pop();
      counts[index] = left;
      if (stop) return true;
    }
    return false;
  };

  visit();
  return answer ?? first ?? [];
}

export interface CanonicalRun {
  actions: number;
  state: PermuteState;
}

/**
 * The textbook run: step i while the suffix holds, pin the dip, step j past
 * values ≤ it, exchange, then swap the tail ends until they meet and seal.
 * There is one legal key at every moment, so this is also the only run that is
 * never refused — and its length is par.
 */
export function simulateCanonical(level: PermuteLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const n = level.nums.length;
  const limit = 3 * n + 4;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const { row } = state;
    let move: PermuteMove;
    if (state.phase === 'dip') {
      move = row[state.i]! < row[state.i + 1]! ? { kind: 'pin' } : { kind: 'step' };
    } else if (state.phase === 'successor') {
      move = row[state.j]! > row[state.i]! ? { kind: 'exchange' } : { kind: 'step' };
    } else {
      move = state.lo < state.hi ? { kind: 'swap' } : { kind: 'seal' };
    }
    const result = applyMove(level, state, move);
    if (!result.ok) {
      throw new Error(`canonical permute run blocked on ${level.id}: ${result.reason}`);
    }
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical permute run did not finish ${level.id}`);
}

export const LEVELS: PermuteLevel[] = [
  {
    id: 'np-01',
    title: 'The dip at the end',
    objective: 'Pin the dip, exchange it with its successor, and seal the one-tile tail.',
    lesson:
      'The next arrangement changes as little as possible, as far right as possible. When the last two values rise, the dip is right there: swap them and the one-tile tail is already in order.',
    nums: [1, 2, 3],
    par: 3,
  },
  {
    id: 'np-02',
    title: 'Scan the falling tail',
    objective:
      'Walk i left while the tail keeps falling, pin the dip, exchange, then flip the tail up.',
    lesson:
      'A tail that never rises is already its largest arrangement, so nothing inside it can grow. The first rise from the right is the dip — the rightmost position that can still get bigger.',
    nums: [1, 2, 7, 5, 4],
    par: 6,
  },
  {
    id: 'np-03',
    title: 'The smallest bigger value',
    objective:
      'After the dip, walk j left past every value ≤ it — the first bigger one is the successor.',
    lesson:
      'The tail falls, so scanning it from the right meets the bigger values last: the first one past the dip is the smallest value that can replace it, which keeps the step as small as possible.',
    nums: [2, 6, 3, 9, 7, 5, 1],
    par: 9,
  },
  {
    id: 'np-04',
    title: 'Equal is not a dip',
    objective:
      'Repeated values: step i over equal neighbours, and step j over the value equal to the dip.',
    lesson:
      'The dip needs a strict rise, nums[i] < nums[i+1]: equal neighbours are still non-increasing. Its successor must be strictly bigger — exchanging two equal values would leave the row exactly where it was.',
    nums: [3, 4, 2, 9, 9, 2, 1],
    par: 10,
  },
  {
    id: 'np-05',
    title: 'The last arrangement',
    objective:
      'No pair rises anywhere — walk i off the left end, then flip the whole row into ascending order.',
    lesson:
      'A row that falls from left to right is the largest arrangement there is, so it has no dip. The next one wraps around to the smallest: the same values ascending, which is the whole row flipped.',
    nums: [9, 7, 6, 4, 3, 1],
    par: 9,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
