/**
 * Pure two-pass engine for the Both Sides dojo game (product of the array
 * except self). out[i] must end as the product of every nums[k] with k ≠ i,
 * in O(n) and without division. Pass 1 walks right carrying `pre`, the
 * product of everything left of the cursor: write out[i] = pre, then fold
 * nums[i] into pre. Off the right end the cursor turns around and pass 2 walks
 * left carrying `suf`, the product of everything right of it: out[i] ×= suf,
 * then fold nums[i] into suf. Writing before folding is the whole trick — it
 * keeps nums[i] out of its own product — so a fold before the write is refused.
 */

export interface SidesLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** The input row. No move ever changes it. */
  nums: number[];
  par: number;
}

type SidesPass = 1 | 2;

/** What the loop owes at the cursor — the state, not the key that answers it. */
export type SidesPhase = 'write' | 'fold' | 'turn' | 'done';

/** What one out slot holds: nothing yet, its left product, or its answer. */
export type SidesCellStage = 'blank' | 'left' | 'final';

export interface SidesState {
  /** One slot per value; null until pass 1 writes it. */
  out: readonly (number | null)[];
  pass: SidesPass;
  /** The cursor. Pass 1 ends on i = n, pass 2 on i = -1. */
  i: number;
  /** Pass 1's register: the product of nums[0..i-1]. */
  pre: number;
  /** Pass 2's register: the product of nums[i+1..n-1]. */
  suf: number;
  /** out[i] has been written on this visit and is waiting for the fold. */
  wrote: boolean;
  done: boolean;
}

export type SidesMove = { kind: 'write' } | { kind: 'fold' } | { kind: 'turn' };

type SidesMoveError = 'done' | 'foldFirst' | 'written' | 'passOver' | 'turnEarly';

export type SidesMoveResult =
  | {
      ok: true;
      state: SidesState;
      kind: SidesMove['kind'];
      /** Write: what out[i] held before; fold: the register before nums[i] went in. */
      before?: number | null;
    }
  | {
      ok: false;
      reason: SidesMoveError;
      /** nums[i], the register in use and out[i] at the moment of refusal. */
      value?: number;
      register?: number;
      slot?: number | null;
    };

/** a × b, with JavaScript's -0 read as the 0 every board prints. */
export function times(a: number, b: number): number {
  return a * b || 0;
}

/** The product of nums[0..i-1] — what pass 1 writes into out[i]. */
export function leftProduct(nums: readonly number[], i: number): number {
  return nums.slice(0, Math.max(0, i)).reduce(times, 1);
}

/** The product of nums[i+1..n-1] — what pass 2 multiplies into out[i]. */
export function rightProduct(nums: readonly number[], i: number): number {
  return nums.slice(i + 1).reduce(times, 1);
}

/**
 * The answer computed the slow way — every slot multiplies every other value
 * afresh, O(n²) — and independently of the two passes, so a ladder whose loop
 * does not add up to its own problem is caught rather than played.
 */
export function bruteForceProducts(nums: readonly number[]): number[] {
  return nums.map((_, i) => {
    let product = 1;
    for (let k = 0; k < nums.length; k += 1) {
      if (k !== i) product = times(product, nums[k]!);
    }
    return product;
  });
}

export function expectedOut(level: SidesLevel): number[] {
  return bruteForceProducts(level.nums);
}

/**
 * A write and a fold at every cell, in both passes, and one turn between them.
 * The loop body is the same on the last cell of each pass as on the first, so
 * par never depends on what the row holds — zeros and negatives included.
 */
export function ladderPar(level: SidesLevel): number {
  return 4 * level.nums.length + 1;
}

export function phaseOf(state: SidesState): SidesPhase {
  if (state.done) return 'done';
  if (state.pass === 1 && state.i >= state.out.length) return 'turn';
  return state.wrote ? 'fold' : 'write';
}

/**
 * Pass 2 finishes a slot the moment it multiplies suf in, so on the way back
 * every slot right of the cursor — and the cursor's own once written — is final.
 */
export function cellStage(state: SidesState, index: number): SidesCellStage {
  if (state.out[index] === null || state.out[index] === undefined) return 'blank';
  if (state.done) return 'final';
  if (state.pass === 1) return 'left';
  return index > state.i || (index === state.i && state.wrote) ? 'final' : 'left';
}

export function createState(level: SidesLevel): SidesState {
  return {
    out: level.nums.map(() => null),
    pass: 1,
    i: 0,
    pre: 1,
    suf: 1,
    wrote: false,
    done: false,
  };
}

export function isComplete(state: SidesState): boolean {
  return state.done;
}

export function applyMove(level: SidesLevel, state: SidesState, move: SidesMove): SidesMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const n = state.out.length;
  const atEnd = state.pass === 1 && state.i >= n;

  if (move.kind === 'turn') {
    // Only the end of pass 1 has a turn. Earlier, slots still owe their left
    // product; in pass 2 the walk ends on its own once i leaves the row.
    if (!atEnd) return { ok: false, reason: 'turnEarly' };
    return {
      ok: true,
      kind: 'turn',
      state: { ...state, pass: 2, i: n - 1, suf: 1, wrote: false, done: n === 0 },
    };
  }

  if (atEnd) return { ok: false, reason: 'passOver' };

  const value = level.nums[state.i]!;
  const register = state.pass === 1 ? state.pre : state.suf;
  const slot = state.out[state.i] ?? null;

  if (move.kind === 'write') {
    // A second write would store the same left product again in pass 1 and
    // count the right side twice in pass 2.
    if (state.wrote) return { ok: false, reason: 'written', value, register, slot };
    const out = [...state.out];
    out[state.i] = state.pass === 1 ? state.pre : times(slot ?? 1, state.suf);
    return { ok: true, kind: 'write', before: slot, state: { ...state, out, wrote: true } };
  }

  // Folding first would put nums[i] into the register before out[i] reads it:
  // out[i] would hold its own value, and nothing later ever divides it out.
  if (!state.wrote) return { ok: false, reason: 'foldFirst', value, register, slot };
  if (state.pass === 1) {
    return {
      ok: true,
      kind: 'fold',
      before: state.pre,
      state: { ...state, pre: times(state.pre, value), i: state.i + 1, wrote: false },
    };
  }
  const i = state.i - 1;
  return {
    ok: true,
    kind: 'fold',
    before: state.suf,
    state: { ...state, suf: times(state.suf, value), i, wrote: false, done: i < 0 },
  };
}

export interface CanonicalRun {
  actions: number;
  state: SidesState;
}

/**
 * The textbook run: write then fold across the row, turn, write then fold back.
 * Exactly one key is legal at every moment, so this is also the only run that
 * is never refused.
 */
export function simulateCanonical(level: SidesLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = ladderPar(level) + 4;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const phase = phaseOf(state);
    const move: SidesMove =
      phase === 'write'
        ? { kind: 'write' }
        : phase === 'fold'
          ? { kind: 'fold' }
          : { kind: 'turn' };
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`canonical sides run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical sides run did not finish ${level.id}`);
}

export const LEVELS: SidesLevel[] = [
  {
    id: 'xs-01',
    title: 'Left, then right',
    objective:
      'Pass 1: write out[i] = pre, then fold nums[i] into pre. Turn at the end, and do the same with suf on the way back.',
    lesson:
      'Every out[i] is (product left of i) × (product right of i). One pass collects the left side, a second pass going the other way multiplies in the right — nums[i] itself is never in either.',
    nums: [2, 3, 5],
    par: 13,
  },
  {
    id: 'xs-02',
    title: 'A 1 changes nothing',
    objective: 'Four values, one of them a 1 — watch the register hold still as it folds in.',
    lesson:
      'Folding a 1 leaves pre and suf exactly where they were, so the slots on either side of it share a left or right product. The 1’s own slot is simply the product of the other three.',
    nums: [3, 1, 4, 2],
    par: 17,
  },
  {
    id: 'xs-03',
    title: 'One zero',
    objective: 'A 0 sits inside the row. Run both passes and see which slot survives it.',
    lesson:
      'Once 0 is folded into pre, every later left product is 0; once it is folded into suf, every earlier right product is 0. Only the zero’s own slot never multiplies it in — it holds the product of all the others.',
    nums: [2, 0, 3, 4],
    par: 17,
  },
  {
    id: 'xs-04',
    title: 'Signs ride along',
    objective: 'Two negatives in the row: let the signs multiply through pre and suf as they come.',
    lesson:
      'A negative folds in like any other value and flips the register’s sign. out[i] ends negative exactly when an odd number of the OTHER values are negative — no special case, just multiplication.',
    nums: [-2, 3, -1, 4],
    par: 17,
  },
  {
    id: 'xs-05',
    title: 'The whole row',
    objective: 'Five values, signs mixed: two passes, write before fold at every cell.',
    lesson:
      'Longer rows are the same loop, longer: 4n + 1 keys, O(n) time, and only out plus two running products. Division never enters, which is why a 0 in the row could never break it.',
    nums: [2, -1, 3, 1, -2],
    par: 21,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
