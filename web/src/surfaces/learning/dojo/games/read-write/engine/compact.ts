/**
 * Pure read/write-pointer engine for the Write Head dojo game.
 * One array, two pointers: r reads every slot exactly once, left to right, and
 * w marks the slot the next keeper is written to. At each read the player
 * decides keep (nums[w] = nums[r], w++) or skip (only r moves); the engine
 * refuses whichever one the recipe would not take. Every write lands at w ≤ r,
 * so a write never clobbers a slot r has yet to read — which is the whole
 * reason the compaction needs no second array.
 *
 * Move zeroes keeps every non-zero, then zero-fills the tail from w. Remove
 * duplicates keeps a value only when it differs from the slot before it (the
 * row is sorted), then returns k = w and leaves the tail as it lies.
 */

export type CompactMode = 'zeros' | 'dedupe';

/**
 * scan: r is reading. fill (zeros only): every keeper is written and zeros go
 * in from w. answer (dedupe only): the scan is over and k = w is due.
 */
export type CompactPhase = 'scan' | 'fill' | 'answer' | 'done';

export interface CompactLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  mode: CompactMode;
  /** The row as handed in. A dedupe row is sorted non-decreasing. */
  values: number[];
  par: number;
}

export interface CompactState {
  row: readonly number[];
  /** The read pointer: the next slot to classify. Equal to n once the scan is over. */
  r: number;
  /** The write pointer: where the next keeper — or the next fill zero — lands. */
  w: number;
  /** Dedupe: the k returned once the scan is over; null until then. */
  k: number | null;
  done: boolean;
}

export type CompactMove =
  | { kind: 'keep' }
  | { kind: 'skip' }
  | { kind: 'fill' }
  | { kind: 'return' };

type CompactMoveError =
  | 'done'
  | 'scanOver'
  | 'notKeeper'
  | 'keeper'
  | 'scanOpen'
  | 'noFill'
  | 'noReturn';

export type CompactMoveResult =
  | {
      ok: true;
      state: CompactState;
      kind: CompactMove['kind'];
      /** Keep and fill: the slot just written. */
      wrote?: number;
      /** Keep and skip: the value r just read. */
      read?: number;
    }
  | {
      ok: false;
      reason: CompactMoveError;
      /** nums[r] at the moment of refusal, while r is still on the row. */
      value?: number;
      /** Dedupe: nums[r − 1], the value nums[r] is compared against. */
      prev?: number;
    };

/**
 * Where both pointers start. Slot 0 of a dedupe row is always kept — no value
 * comes before it to repeat — so the scan opens on slot 1 with w already past it.
 */
export function startPointer(level: CompactLevel): number {
  return level.mode === 'dedupe' ? Math.min(1, level.values.length) : 0;
}

/**
 * The recipe's test at slot r. Comparing with row[r − 1] in the row being
 * written is safe in place: the only write that can land on slot r − 1 is the
 * self-copy made when w and r stood together, so it still holds its original
 * value when r reads the slot after it.
 */
function keeps(mode: CompactMode, row: readonly number[], r: number): boolean {
  return mode === 'zeros' ? row[r] !== 0 : row[r] !== row[r - 1];
}

/** How many values the problem keeps, counted the slow way from the input. */
export function keeperCount(level: CompactLevel): number {
  return level.mode === 'zeros'
    ? level.values.filter((value) => value !== 0).length
    : new Set(level.values).size;
}

/**
 * What the problem itself asks for, computed independently of the pointers so
 * a run that drifts from its problem is caught rather than played. Move zeroes
 * is judged on the whole row; remove duplicates only on its first k slots.
 */
export function expectedRow(level: CompactLevel): number[] {
  if (level.mode === 'zeros') {
    const kept = level.values.filter((value) => value !== 0);
    return [...kept, ...level.values.filter((value) => value === 0)];
  }
  return [...new Set(level.values)];
}

/** The part of a finished row the problem checks: all of it, or nums[0..k−1]. */
export function answerOf(level: CompactLevel, state: CompactState): number[] {
  return level.mode === 'zeros' ? [...state.row] : state.row.slice(0, state.k ?? state.w);
}

/**
 * One key per read, whatever the slot holds, plus the tail: one fill per zero
 * for move zeroes, one return for remove duplicates (whose first slot is never
 * read — it is kept before the scan starts).
 */
export function ladderPar(level: CompactLevel): number {
  const n = level.values.length;
  if (level.mode === 'zeros') return n + (n - keeperCount(level));
  return n - startPointer(level) + 1;
}

export function phaseOf(level: CompactLevel, state: CompactState): CompactPhase {
  if (state.done) return 'done';
  if (state.r < state.row.length) return 'scan';
  return level.mode === 'zeros' ? 'fill' : 'answer';
}

export function createState(level: CompactLevel): CompactState {
  const start = startPointer(level);
  const state: CompactState = { row: [...level.values], r: start, w: start, k: null, done: false };
  return level.mode === 'zeros' ? settle(state) : state;
}

/** Move zeroes is finished the moment both pointers have walked off the row. */
function settle(state: CompactState): CompactState {
  const n = state.row.length;
  return state.r >= n && state.w >= n ? { ...state, done: true } : state;
}

export function isComplete(state: CompactState): boolean {
  return state.done;
}

export function applyMove(
  level: CompactLevel,
  state: CompactState,
  move: CompactMove,
): CompactMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const n = state.row.length;
  const scanning = state.r < n;
  const value = scanning ? state.row[state.r] : undefined;
  const prev = level.mode === 'dedupe' && scanning ? state.row[state.r - 1] : undefined;
  const seen = {
    ...(value !== undefined ? { value } : {}),
    ...(prev !== undefined ? { prev } : {}),
  };

  if (move.kind === 'keep' || move.kind === 'skip') {
    if (!scanning) return { ok: false, reason: 'scanOver' };
    const keeper = keeps(level.mode, state.row, state.r);
    if (move.kind === 'keep' && !keeper) return { ok: false, reason: 'notKeeper', ...seen };
    if (move.kind === 'skip' && keeper) return { ok: false, reason: 'keeper', ...seen };
    if (move.kind === 'skip') {
      const next = { ...state, r: state.r + 1 };
      return {
        ok: true,
        kind: 'skip',
        read: value!,
        state: level.mode === 'zeros' ? settle(next) : next,
      };
    }
    const row = [...state.row];
    row[state.w] = value!;
    const next = { ...state, row, r: state.r + 1, w: state.w + 1 };
    return {
      ok: true,
      kind: 'keep',
      read: value!,
      wrote: state.w,
      state: level.mode === 'zeros' ? settle(next) : next,
    };
  }

  if (move.kind === 'fill') {
    // Remove duplicates never fills: whatever lies past k is not part of the answer.
    if (level.mode === 'dedupe') return { ok: false, reason: 'noFill', ...seen };
    if (scanning) return { ok: false, reason: 'scanOpen', ...seen };
    const row = [...state.row];
    row[state.w] = 0;
    return {
      ok: true,
      kind: 'fill',
      wrote: state.w,
      state: settle({ ...state, row, w: state.w + 1 }),
    };
  }

  // Move zeroes returns nothing: the row itself is the answer.
  if (level.mode === 'zeros') return { ok: false, reason: 'noReturn', ...seen };
  if (scanning) return { ok: false, reason: 'scanOpen', ...seen };
  return { ok: true, kind: 'return', state: { ...state, k: state.w, done: true } };
}

export interface CanonicalRun {
  actions: number;
  state: CompactState;
}

/**
 * The textbook run: keep every slot the recipe keeps, skip every one it drops,
 * then fill (or return). Exactly one key is legal at every moment, so this is
 * also the only run that is never refused.
 */
export function simulateCanonical(level: CompactLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = 2 * level.values.length + 4;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const phase = phaseOf(level, state);
    const move: CompactMove =
      phase === 'scan'
        ? { kind: keeps(level.mode, state.row, state.r) ? 'keep' : 'skip' }
        : phase === 'fill'
          ? { kind: 'fill' }
          : { kind: 'return' };
    const result = applyMove(level, state, move);
    if (!result.ok)
      throw new Error(`canonical compact run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical compact run did not finish ${level.id}`);
}

export const LEVELS: CompactLevel[] = [
  {
    id: 'wh-01',
    title: 'Keep or skip',
    objective:
      'Read all 5 slots once: keep each non-zero at w, skip the zero, then fill zeros from w to the end.',
    lesson:
      'r reads every slot and w marks where the next keeper goes. A keeper is copied down to w and both pointers move; a zero is skipped, so only r moves — and the gap it leaves is where the next keeper lands.',
    mode: 'zeros',
    values: [4, 0, 6, 9, 2],
    par: 6,
  },
  {
    id: 'wh-02',
    title: 'Zeros up front',
    objective:
      'Two zeros open the row: skip them, keep the 4 non-zeros at w, then fill the last 2 slots with zeros.',
    lesson:
      'Skipping leaves w behind r, so the first keeper travels the furthest — from slot 2 down to slot 0. Every write lands at w ≤ r, so nothing r has yet to read is ever overwritten.',
    mode: 'zeros',
    values: [0, 0, 5, 3, 8, 1],
    par: 8,
  },
  {
    id: 'wh-03',
    title: 'Sorted repeats',
    objective:
      'Remove the duplicates in place: keep a value only when it differs from the one before it, then return k.',
    lesson:
      'In a sorted row every copy of a value sits next to the others, so comparing nums[r] with nums[r − 1] is enough to spot a repeat. Slot 0 is kept before the scan starts: nothing comes before it.',
    mode: 'dedupe',
    values: [1, 1, 2, 3, 3, 3, 5],
    par: 7,
  },
  {
    id: 'wh-04',
    title: 'Negatives repeat too',
    objective:
      'Keep each distinct value once — negatives included — and return k; the slots past k do not matter.',
    lesson:
      'The answer is the first k slots and the count k. Whatever is left past slot k − 1 is never cleaned up: the problem says it does not matter, so the loop never spends a write on it.',
    mode: 'dedupe',
    values: [-3, -3, 1, 2, 2, 2, 6, 8, 8],
    par: 9,
  },
  {
    id: 'wh-05',
    title: 'The long row',
    objective:
      'Ten slots, four zeros, two negatives: keep every non-zero in order, skip every zero, then fill the tail.',
    lesson:
      'Negatives are keepers too — the test is v ≠ 0, not v > 0. One pass reads n slots and the fill writes one zero per zero skipped: O(n) time, O(1) extra space, and the non-zeros keep their order.',
    mode: 'zeros',
    values: [0, -4, 7, 0, 0, 2, -1, 0, 9, 3],
    par: 14,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
