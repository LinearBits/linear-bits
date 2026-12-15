/**
 * Pure digit-loop engine for the Digit Mill dojo game.
 * Every op is the same two-line loop: n mod 10 claims the last digit, n / 10
 * drops it. Reversing appends what mod gives, digit-sum folds it into a total,
 * and column addition is the loop run on two numbers with a carry riding along.
 */

type DigitOpKind = 'reverse' | 'sum' | 'add';

export type DigitOp =
  | { kind: 'reverse'; n: number }
  | { kind: 'sum'; n: number }
  | { kind: 'add'; a: number; b: number };

export interface DigitsLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  ops: DigitOp[];
  par: number;
}

interface DigitOpResult {
  kind: DigitOpKind;
  /** What the finished op produced: the reversed number, the total, or a + b. */
  value: number;
}

export interface DigitsState {
  opAt: number;
  /** What is left of n for reverse/sum ops; ground down to 0. */
  remaining: number;
  /** Value built so far: reversed number, running total, or partial sum. */
  built: number;
  /** Digits claimed for the current op, in the order they were typed. */
  claimed: readonly number[];
  /** Column an add op is standing on; 0 is the ones column. */
  column: number;
  carry: 0 | 1;
  /** One settled value per finished op. */
  results: readonly DigitOpResult[];
  done: boolean;
}

export type DigitsMove = { kind: 'digit'; digit: number };

type DigitsMoveError = 'done' | 'wrongPeel' | 'wrongSum' | 'wrongColumn' | 'wrongCarry';

export type DigitsMoveResult =
  | { ok: true; state: DigitsState; kind: 'digit'; settled: boolean; carryOut: boolean }
  | {
      ok: false;
      reason: DigitsMoveError;
      remaining?: number;
      colA?: number;
      colB?: number;
      hadCarry?: boolean;
    };

function digitCount(n: number): number {
  return String(n).length;
}

function digitAt(n: number, place: number): number {
  return Math.floor(n / 10 ** place) % 10;
}

/** Digits of n, most significant first — the way the tiles read. */
export function digitsOf(n: number): number[] {
  return [...String(n)].map(Number);
}

/** How many columns an add op grinds through (the final carry is extra). */
export function columnsOf(op: Extract<DigitOp, { kind: 'add' }>): number {
  return Math.max(digitCount(op.a), digitCount(op.b));
}

/** What the reverse loop settles at, for tests and invariants. */
export function decimalReverse(n: number): number {
  let out = 0;
  let rest = n;
  while (rest > 0) {
    out = out * 10 + (rest % 10);
    rest = Math.floor(rest / 10);
  }
  return out;
}

/** What the digit-sum loop settles at, for tests and invariants. */
export function digitSum(n: number): number {
  let out = 0;
  let rest = n;
  while (rest > 0) {
    out += rest % 10;
    rest = Math.floor(rest / 10);
  }
  return out;
}

type OpScratch = Pick<DigitsState, 'remaining' | 'built' | 'claimed' | 'column' | 'carry'>;

const EMPTY_SCRATCH: OpScratch = { remaining: 0, built: 0, claimed: [], column: 0, carry: 0 };

function opInit(op: DigitOp | undefined): OpScratch {
  if (!op || op.kind === 'add') return EMPTY_SCRATCH;
  return { ...EMPTY_SCRATCH, remaining: op.n };
}

export function createState(level: DigitsLevel): DigitsState {
  return { ...opInit(level.ops[0]), opAt: 0, results: [], done: level.ops.length === 0 };
}

export function currentOp(level: DigitsLevel, state: DigitsState): DigitOp | null {
  return level.ops[state.opAt] ?? null;
}

export function isComplete(state: DigitsState): boolean {
  return state.done;
}

/** The digit the mill needs next, or null once the level is settled. */
export function expectedDigit(level: DigitsLevel, state: DigitsState): number | null {
  const op = currentOp(level, state);
  if (!op) return null;
  if (op.kind === 'add') {
    const cols = columnsOf(op);
    if (state.column < cols) {
      return (digitAt(op.a, state.column) + digitAt(op.b, state.column) + state.carry) % 10;
    }
    return state.carry === 1 ? 1 : null;
  }
  return state.remaining % 10;
}

function settleOp(level: DigitsLevel, state: DigitsState, value: number): DigitsState {
  const opAt = state.opAt + 1;
  return {
    ...state,
    ...opInit(level.ops[opAt]),
    opAt,
    results: [...state.results, { kind: level.ops[state.opAt]!.kind, value }],
    done: opAt >= level.ops.length,
  };
}

export function applyMove(
  level: DigitsLevel,
  state: DigitsState,
  move: DigitsMove,
): DigitsMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const op = level.ops[state.opAt]!;
  const { digit } = move;

  if (op.kind === 'add') {
    const cols = columnsOf(op);
    if (state.column < cols) {
      const colA = digitAt(op.a, state.column);
      const colB = digitAt(op.b, state.column);
      const sum = colA + colB + state.carry;
      if (digit !== sum % 10) {
        return { ok: false, reason: 'wrongColumn', colA, colB, hadCarry: state.carry === 1 };
      }
      const carry: 0 | 1 = sum >= 10 ? 1 : 0;
      const moved: DigitsState = {
        ...state,
        built: state.built + digit * 10 ** state.column,
        carry,
        column: state.column + 1,
        claimed: [...state.claimed, digit],
      };
      // The op only settles when the last column leaves nothing to carry.
      const settled = moved.column === cols && carry === 0;
      return {
        ok: true,
        kind: 'digit',
        settled,
        carryOut: carry === 1,
        state: settled ? settleOp(level, moved, moved.built) : moved,
      };
    }
    // Every column is ground; the surviving carry is the final digit.
    if (digit !== 1) return { ok: false, reason: 'wrongCarry' };
    const moved: DigitsState = {
      ...state,
      built: state.built + 10 ** cols,
      carry: 0,
      claimed: [...state.claimed, 1],
    };
    return {
      ok: true,
      kind: 'digit',
      settled: true,
      carryOut: false,
      state: settleOp(level, moved, moved.built),
    };
  }

  const wanted = state.remaining % 10;
  if (digit !== wanted) {
    return {
      ok: false,
      reason: op.kind === 'reverse' ? 'wrongPeel' : 'wrongSum',
      remaining: state.remaining,
    };
  }
  const moved: DigitsState = {
    ...state,
    remaining: Math.floor(state.remaining / 10),
    built: op.kind === 'reverse' ? state.built * 10 + digit : state.built + digit,
    claimed: [...state.claimed, digit],
  };
  const settled = moved.remaining === 0;
  return {
    ok: true,
    kind: 'digit',
    settled,
    carryOut: false,
    state: settled ? settleOp(level, moved, moved.built) : moved,
  };
}

export interface CanonicalRun {
  actions: number;
  state: DigitsState;
}

function opActionBound(op: DigitOp): number {
  return op.kind === 'add' ? columnsOf(op) + 1 : digitCount(op.n);
}

/** The textbook run: always type the digit the loop computes next. */
export function simulateCanonical(level: DigitsLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = level.ops.reduce((total, op) => total + opActionBound(op) + 2, 8);
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const digit = expectedDigit(level, state);
    if (digit === null) throw new Error(`canonical mill run stuck on ${level.id}`);
    const result = applyMove(level, state, { kind: 'digit', digit });
    if (!result.ok) throw new Error(`canonical mill run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical mill run did not finish ${level.id}`);
}

const reverse = (n: number): DigitOp => ({ kind: 'reverse', n });
const sum = (n: number): DigitOp => ({ kind: 'sum', n });
const add = (a: number, b: number): DigitOp => ({ kind: 'add', a, b });

export const LEVELS: DigitsLevel[] = [
  {
    id: 'dm-01',
    title: 'Peel a number',
    objective: 'Reverse 1583 — claim the last digit until nothing is left.',
    lesson:
      'Reversing a number is a two-line loop: n mod 10 hands you the last digit, n divided by 10 throws it away. Append what mod gives you and the number comes out backwards — no strings involved.',
    ops: [reverse(1583)],
    par: 4,
  },
  {
    id: 'dm-02',
    title: 'Same loop, new fold',
    objective: 'Sum the digits of 27194 with the very same peel.',
    lesson:
      'Digit-sum runs the identical loop — mod 10, then divide — but folds each digit into a running total instead of building a new number. Change one line and the loop answers a different question.',
    ops: [sum(27194)],
    par: 5,
  },
  {
    id: 'dm-03',
    title: 'Columns without spill',
    objective: 'Add 2314 + 4652 column by column, right to left.',
    lesson:
      'Column addition is the digit loop on two numbers at once: each turn adds one pair of ones digits. While every pair stays under ten the carry lamp never lights, and each column stands alone.',
    ops: [add(2314, 4652)],
    par: 4,
  },
  {
    id: 'dm-04',
    title: 'The carry ripple',
    objective: 'Add 999 + 1 and watch one carry knock down every column.',
    lesson:
      'When a column reaches ten it keeps the ones digit and passes a one to its neighbour — and 999 + 1 chains that spill through every column until it falls off the end as a brand-new digit.',
    ops: [add(999, 1)],
    par: 4,
  },
  {
    id: 'dm-05',
    title: 'The whole mill',
    objective: 'Reverse 6021, then add 4275 + 1486 — one loop, both jobs.',
    lesson:
      'Every one of these problems is the same two lines — take n mod 10, then n / 10 — and addition is that loop with a carry riding along. Master the peel and the whole math family opens up.',
    ops: [reverse(6021), add(4275, 1486)],
    par: 8,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
