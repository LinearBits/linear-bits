/**
 * Pure bitmask engine for the Mask Vault dojo game.
 * One idea, four ops: a set IS an integer. Adding an element is an OR, asking
 * about one is a shift and an &, the size of the set is a popcount, and
 * `(sub - 1) & mask` walks exactly the submasks of a mask — which is why subset
 * DP can visit masks in increasing numeric order and find every part already
 * solved.
 */

export type MaskOp =
  /** Compose `want` from the empty set, one OR per element. */
  | { kind: 'build'; want: number }
  /** Is item `bit` in `mask`? The shift-and-test question. */
  | { kind: 'test'; mask: number; bit: number }
  /** Walk every submask of `mask`, high to low, ending at 0. */
  | { kind: 'enumerate'; mask: number }
  /** How many items does `mask` hold? */
  | { kind: 'popcount'; mask: number };

export interface MaskLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** Dials on the vault; item `i` is bit `i`, pressed as digit `i + 1`. */
  n: number;
  items: string[];
  ops: MaskOp[];
  par: number;
}

export interface MaskState {
  /** The register the dials show right now. */
  mask: number;
  /** Submasks visited so far in the current enumerate op, newest last. */
  trail: readonly number[];
  opAt: number;
  done: boolean;
}

export type MaskMove =
  /** A digit key: a dial during a build, the answer during a popcount. */
  | { kind: 'digit'; digit: number }
  /** `n` — one step of `sub = (sub - 1) & mask`. */
  | { kind: 'next' }
  | { kind: 'yes' }
  | { kind: 'no' };

type MaskMoveError =
  | 'done'
  | 'noDial'
  | 'alreadySet'
  | 'notWanted'
  | 'wrongCount'
  | 'notTyping'
  | 'noStep'
  | 'walkDone'
  | 'bitClear'
  | 'bitSet'
  | 'stillWalking'
  | 'noReject'
  | 'noVerdict';

export type MaskMoveResult =
  | {
      ok: true;
      state: MaskState;
      kind: MaskMove['kind'];
      settled: boolean;
      /**
       * The register the op the player just acted on ended at, read BEFORE the
       * board advances. A settling move hands back a state already reset for the
       * next op, so anything narrating the move itself must read this instead of
       * `state.mask` or it reports the next op's register as the player's own.
       */
      register: number;
    }
  | { ok: false; reason: MaskMoveError; expected?: number };

/** How many items the subset holds — Kernighan's loop, one turn per set bit. */
export function popcount(mask: number): number {
  let count = 0;
  for (let bits = mask; bits !== 0; bits &= bits - 1) count += 1;
  return count;
}

/** Dial states left to right, dial 1 (bit 0) first — the order the keys read. */
export function maskBits(mask: number, n: number): boolean[] {
  return Array.from({ length: n }, (_, index) => ((mask >> index) & 1) === 1);
}

/** The subset as names, for the marquee and the complete card. */
export function itemsIn(level: MaskLevel, mask: number): string[] {
  return level.items.filter((_, index) => ((mask >> index) & 1) === 1);
}

/** What makes two ops the same question — the whole op, not just its kind. */
export function opKey(op: MaskOp): string {
  if (op.kind === 'build') return `build:${op.want}`;
  if (op.kind === 'test') return `test:${op.mask}:${op.bit}`;
  return `${op.kind}:${op.mask}`;
}

/**
 * A vault that asks the identical question twice is not a level: the repeat
 * teaches nothing new and still costs par. Authored ladders keep this false by
 * hand; generated ones have to check, because their masks are drawn per op.
 */
export function hasRepeatedOp(ops: readonly MaskOp[]): boolean {
  return new Set(ops.map(opKey)).size !== ops.length;
}

/** The register an op starts from: a build starts empty, everything else reads. */
function opStartMask(op: MaskOp): number {
  return op.kind === 'build' ? 0 : op.mask;
}

export function createState(level: MaskLevel): MaskState {
  const first = level.ops[0];
  return {
    mask: first ? opStartMask(first) : 0,
    trail: first && first.kind === 'enumerate' ? [first.mask] : [],
    opAt: 0,
    done: level.ops.length === 0,
  };
}

export function currentOp(level: MaskLevel, state: MaskState): MaskOp | null {
  return level.ops[state.opAt] ?? null;
}

export function isComplete(state: MaskState): boolean {
  return state.done;
}

function advanceOp(level: MaskLevel, state: MaskState): MaskState {
  const opAt = state.opAt + 1;
  const next = level.ops[opAt];
  return {
    // With nothing left to run, the last register and its walk stay on the
    // board — the complete card reads the finished vault, not a blank one.
    mask: next ? opStartMask(next) : state.mask,
    trail: next ? (next.kind === 'enumerate' ? [next.mask] : []) : state.trail,
    opAt,
    done: opAt >= level.ops.length,
  };
}

export function applyMove(level: MaskLevel, state: MaskState, move: MaskMove): MaskMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const op = level.ops[state.opAt]!;

  if (move.kind === 'digit') {
    if (op.kind === 'build') {
      const index = move.digit - 1;
      if (index < 0 || index >= level.n) return { ok: false, reason: 'noDial', expected: level.n };
      const bit = 1 << index;
      // OR is idempotent, so a second press of a lit dial is a wasted action.
      if ((state.mask & bit) !== 0)
        return { ok: false, reason: 'alreadySet', expected: move.digit };
      if ((op.want & bit) === 0) return { ok: false, reason: 'notWanted', expected: move.digit };
      const mask = state.mask | bit;
      if (mask === op.want) {
        return {
          ok: true,
          kind: move.kind,
          settled: true,
          register: mask,
          state: advanceOp(level, { ...state, mask }),
        };
      }
      return {
        ok: true,
        kind: move.kind,
        settled: false,
        register: mask,
        state: { ...state, mask },
      };
    }
    if (op.kind === 'popcount') {
      const size = popcount(op.mask);
      if (move.digit !== size) return { ok: false, reason: 'wrongCount', expected: size };
      return {
        ok: true,
        kind: move.kind,
        settled: true,
        register: state.mask,
        state: advanceOp(level, state),
      };
    }
    return { ok: false, reason: 'notTyping' };
  }

  if (move.kind === 'next') {
    if (op.kind !== 'enumerate') return { ok: false, reason: 'noStep' };
    if (state.mask === 0) return { ok: false, reason: 'walkDone' };
    // The whole trick: subtracting one borrows through the low zeros, and the &
    // puts the mask's own bits back — so the step lands on the next submask down.
    const sub = (state.mask - 1) & op.mask;
    return {
      ok: true,
      kind: move.kind,
      settled: false,
      register: sub,
      state: { ...state, mask: sub, trail: [...state.trail, sub] },
    };
  }

  if (op.kind === 'test') {
    const set = ((op.mask >> op.bit) & 1) === 1;
    if (move.kind === 'yes') {
      if (!set) return { ok: false, reason: 'bitClear' };
      return {
        ok: true,
        kind: move.kind,
        settled: true,
        register: state.mask,
        state: advanceOp(level, state),
      };
    }
    if (set) return { ok: false, reason: 'bitSet' };
    return {
      ok: true,
      kind: move.kind,
      settled: true,
      register: state.mask,
      state: advanceOp(level, state),
    };
  }

  if (op.kind === 'enumerate') {
    if (move.kind === 'no') return { ok: false, reason: 'noReject' };
    if (state.mask !== 0) return { ok: false, reason: 'stillWalking' };
    return {
      ok: true,
      kind: move.kind,
      settled: true,
      register: state.mask,
      state: advanceOp(level, state),
    };
  }

  // A build settles itself, and a popcount wants a typed digit: neither has a verdict.
  return { ok: false, reason: 'noVerdict' };
}

export interface CanonicalRun {
  actions: number;
  state: MaskState;
}

/**
 * The textbook run: OR in the wanted dials low bit first, answer each membership
 * question the way the shift reads it, type the popcount, and step the submask
 * walk down to 0 before settling it.
 */
export function simulateCanonical(level: MaskLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = level.ops.reduce(
    (total, op) => total + (op.kind === 'enumerate' ? 1 << Math.max(level.n, 1) : level.n) + 2,
    8,
  );
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const op = level.ops[state.opAt]!;
    let move: MaskMove;
    if (op.kind === 'build') {
      const missing = op.want & ~state.mask;
      // Lowest missing bit first, so the reference run is one fixed order.
      move = { kind: 'digit', digit: missing === 0 ? 0 : popcount((missing & -missing) - 1) + 1 };
    } else if (op.kind === 'popcount') {
      move = { kind: 'digit', digit: popcount(op.mask) };
    } else if (op.kind === 'test') {
      move = ((op.mask >> op.bit) & 1) === 1 ? { kind: 'yes' } : { kind: 'no' };
    } else {
      move = state.mask === 0 ? { kind: 'yes' } : { kind: 'next' };
    }
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`canonical vault run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical vault run did not finish ${level.id}`);
}

const build = (want: number): MaskOp => ({ kind: 'build', want });
const test = (mask: number, bit: number): MaskOp => ({ kind: 'test', mask, bit });
const enumerate = (mask: number): MaskOp => ({ kind: 'enumerate', mask });
const count = (mask: number): MaskOp => ({ kind: 'popcount', mask });

export const LEVELS: MaskLevel[] = [
  {
    id: 'bm-01',
    title: 'Set the dials',
    objective: 'Compose two target subsets from the empty vault, one OR at a time.',
    lesson:
      'A subset is not a list — it is one integer, and item i lives in bit i. Adding an element is `mask |= 1 << i`, which sets that one bit and leaves every other item exactly where it was.',
    n: 3,
    items: ['ruby', 'coin', 'seal'],
    ops: [build(0b101), build(0b111)],
    par: 5,
  },
  {
    id: 'bm-02',
    title: 'Ask the register',
    objective: 'Answer four membership questions — two yes, two no.',
    lesson:
      'Membership is one shift and one &: `(mask >> i) & 1` is 1 when item i is in the set. No scan, no lookup table — the question costs the same whether the set holds one item or all of them.',
    n: 4,
    items: ['ruby', 'coin', 'seal', 'gem'],
    ops: [test(0b1010, 1), test(0b1010, 2), test(0b1101, 0), test(0b1101, 1)],
    par: 4,
  },
  {
    id: 'bm-03',
    title: 'Count the dials',
    objective: 'Type the size of a subset, rebuild it, then size a second one.',
    lesson:
      'The size of the set is the number of lit dials — a popcount. Because the set is an integer, its size, its union and its membership test are all arithmetic on the same value.',
    n: 4,
    items: ['ruby', 'coin', 'seal', 'gem'],
    ops: [count(0b1011), build(0b1011), count(0b0110)],
    par: 5,
  },
  {
    id: 'bm-04',
    title: 'Walk the submasks',
    objective: 'Step every submask of one mask, down to the empty set.',
    lesson:
      'Subtracting one borrows through the low zeros; the & puts the mask’s own bits back. So `sub = (sub - 1) & mask` lands on the next submask down and never on anything outside the mask — every subset once, in decreasing order.',
    n: 4,
    items: ['ruby', 'coin', 'seal', 'gem'],
    ops: [enumerate(0b1011)],
    par: 8,
  },
  {
    id: 'bm-05',
    title: 'Open the vault',
    objective: 'Run the full log — build, test, count, and one submask walk.',
    lesson:
      'Subset DP works because masks grow numerically: every submask of a mask is a smaller integer, so by the time you reach a mask its parts are already solved. The walk you just did is that inner loop.',
    n: 5,
    items: ['ruby', 'coin', 'seal', 'gem', 'key'],
    ops: [build(0b10101), test(0b10101, 2), test(0b10101, 1), count(0b11010), enumerate(0b10100)],
    par: 10,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
