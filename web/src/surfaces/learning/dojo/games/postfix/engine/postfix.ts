/**
 * Pure postfix-reduce engine for the Reverse Polish dojo game.
 * A tape of tokens is scanned one way — left to right for postfix, right to
 * left for prefix — and a stack holds the unresolved work. An operand is
 * pushed; an operator pops two items, one slot at a time, combines them into
 * one result and pushes that back; when the tape is spent, the single item
 * left on the stack is the answer. Three problems run that loop with three
 * kinds of result: a number, an expression-tree node, or a postfix string.
 */

export type PostfixMode = 'evaluate' | 'tree' | 'prefix';

export type PostfixOperator = '+' | '-' | '*' | '/';

export type PostfixSlot = 'left' | 'right';

export const OPERATORS: readonly PostfixOperator[] = ['+', '-', '*', '/'];

export interface PostfixLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** What a reduce produces: a number, a tree node, or a postfix string. */
  mode: PostfixMode;
  /**
   * The expression in its written order. Postfix for `evaluate` and `tree`,
   * prefix for `prefix` — the scan direction follows the mode.
   */
  tokens: string[];
  par: number;
}

/** One item on the stack: a leaf operand or the result of a reduce. */
export interface PostfixItem {
  /** How the item reads on the board: a number, an infix tree, or a postfix string. */
  label: string;
  /** Its numeric worth, or null when the operands are letters. */
  value: number | null;
  /** Reduced items remember what built them — the expression tree. */
  op?: PostfixOperator;
  left?: PostfixItem;
  right?: PostfixItem;
}

/** The reduce in progress: an operator waiting for its two operands. */
interface PostfixBench {
  op: PostfixOperator;
  left: PostfixItem | null;
  right: PostfixItem | null;
  /** How many pops the bench has taken so far: 0, 1 or 2. */
  pops: 0 | 1 | 2;
}

export interface PostfixState {
  /** How many tokens the scan has consumed, in scan order. */
  scanned: number;
  /** Bottom first; the last entry is the top. */
  stack: readonly PostfixItem[];
  bench: PostfixBench | null;
  done: boolean;
}

export type PostfixMove =
  | { kind: 'push' }
  | { kind: 'pop'; slot: PostfixSlot }
  | { kind: 'reduce'; value?: number }
  | { kind: 'answer' };

type PostfixMoveError =
  | 'done'
  | 'tapeDone'
  | 'benchOpen'
  | 'notOperand'
  | 'notOperator'
  | 'stackStarved'
  | 'benchFull'
  | 'operandOrder'
  | 'slotTaken'
  | 'noBench'
  | 'benchIncomplete'
  | 'noValue'
  | 'wrongResult'
  | 'tapeLeft'
  | 'stackNotSingleton';

export type PostfixMoveResult =
  | {
      ok: true;
      state: PostfixState;
      kind: PostfixMove['kind'];
      /** Reduce: the item the operator produced. */
      produced?: PostfixItem;
    }
  | {
      ok: false;
      reason: PostfixMoveError;
      /** The token under the scan head, when it matters. */
      token?: string;
      /** The item on top of the stack, when it matters. */
      top?: PostfixItem;
      /** The slot the top actually belongs in. */
      slot?: PostfixSlot;
      /** How many items the stack holds, when the count is the problem. */
      count?: number;
    };

export function isOperator(token: string): token is PostfixOperator {
  return (OPERATORS as readonly string[]).includes(token);
}

/** Prefix is read from the end; postfix from the start. */
export function scansRightToLeft(mode: PostfixMode): boolean {
  return mode === 'prefix';
}

/**
 * The slot the FIRST pop binds to. Scanning postfix left to right, the top is
 * the operand written last — the right one. Scanning prefix right to left, the
 * top is the operand written first — the left one. The rule is the same in
 * both: the top is the operand nearest the operator in scan direction.
 */
export function firstSlot(mode: PostfixMode): PostfixSlot {
  return scansRightToLeft(mode) ? 'left' : 'right';
}

export function secondSlot(mode: PostfixMode): PostfixSlot {
  return firstSlot(mode) === 'right' ? 'left' : 'right';
}

/** The tape index the scan head stands on after `scanned` tokens. */
export function scanIndex(level: PostfixLevel, scanned: number): number {
  return scansRightToLeft(level.mode) ? level.tokens.length - 1 - scanned : scanned;
}

export function incoming(level: PostfixLevel, state: PostfixState): string | null {
  if (state.scanned >= level.tokens.length) return null;
  return level.tokens[scanIndex(level, state.scanned)]!;
}

function topItem(state: PostfixState): PostfixItem | null {
  return state.stack[state.stack.length - 1] ?? null;
}

/** What the player is being asked for right now. */
export type PostfixPhase = 'push' | 'first' | 'second' | 'type' | 'reduce' | 'answer' | 'done';

/**
 * The bench outranks the tape: a half-finished reduce already advanced the
 * scan head, so while an operator sits on the bench the incoming token is not
 * the move on offer. Every surface that prompts the player reads this.
 */
export function phaseOf(level: PostfixLevel, state: PostfixState): PostfixPhase {
  if (state.done) return 'done';
  const bench = state.bench;
  if (bench !== null) {
    if (bench.pops < 2) return 'second';
    return level.mode === 'evaluate' ? 'type' : 'reduce';
  }
  const token = incoming(level, state);
  if (token === null) return 'answer';
  return isOperator(token) ? 'first' : 'push';
}

/** Integer arithmetic with division truncated toward zero, as the problems specify. */
export function applyOperator(op: PostfixOperator, left: number, right: number): number {
  switch (op) {
    case '+':
      return left + right;
    case '-':
      return left - right;
    case '*':
      return left * right;
    case '/':
      // `|| 0` turns the -0 of 6 / -132 into a plain 0.
      return Math.trunc(left / right) || 0;
  }
}

function leafItem(_mode: PostfixMode, token: string): PostfixItem {
  const numeric = /^-?\d+$/.test(token);
  return { label: token, value: numeric ? Number(token) : null };
}

/** What one operator makes of its two operands in this mode. */
export function combine(
  mode: PostfixMode,
  op: PostfixOperator,
  left: PostfixItem,
  right: PostfixItem,
): PostfixItem {
  const value =
    left.value !== null && right.value !== null && !(op === '/' && right.value === 0)
      ? applyOperator(op, left.value, right.value)
      : null;
  if (mode === 'evaluate') return { label: String(value), value, op, left, right };
  if (mode === 'tree')
    return { label: `(${left.label} ${op} ${right.label})`, value, op, left, right };
  return { label: `${left.label}${right.label}${op}`, value, op, left, right };
}

function bindSlot(bench: PostfixBench, slot: PostfixSlot, item: PostfixItem): PostfixBench {
  return slot === 'left' ? { ...bench, left: item } : { ...bench, right: item };
}

export function createState(_level: PostfixLevel): PostfixState {
  return { scanned: 0, stack: [], bench: null, done: false };
}

export function isComplete(state: PostfixState): boolean {
  return state.done;
}

export function applyMove(
  level: PostfixLevel,
  state: PostfixState,
  move: PostfixMove,
): PostfixMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const token = incoming(level, state);
  const bench = state.bench;

  if (move.kind === 'push') {
    if (bench) return { ok: false, reason: 'benchOpen', token: bench.op };
    if (token === null) return { ok: false, reason: 'tapeDone' };
    if (isOperator(token)) return { ok: false, reason: 'notOperand', token };
    return {
      ok: true,
      kind: move.kind,
      state: {
        ...state,
        scanned: state.scanned + 1,
        stack: [...state.stack, leafItem(level.mode, token)],
      },
    };
  }

  if (move.kind === 'pop') {
    const top = topItem(state);
    if (bench === null) {
      if (token === null) return { ok: false, reason: 'tapeDone' };
      if (!isOperator(token)) return { ok: false, reason: 'notOperator', token };
      if (top === null) return { ok: false, reason: 'stackStarved', token, count: 0 };
      const wanted = firstSlot(level.mode);
      if (move.slot !== wanted)
        return { ok: false, reason: 'operandOrder', top, slot: wanted, token };
      return {
        ok: true,
        kind: move.kind,
        state: {
          ...state,
          scanned: state.scanned + 1,
          stack: state.stack.slice(0, -1),
          bench: bindSlot({ op: token, left: null, right: null, pops: 1 }, wanted, top),
        },
      };
    }
    if (bench.pops === 2) return { ok: false, reason: 'benchFull', token: bench.op };
    if (top === null) return { ok: false, reason: 'stackStarved', token: bench.op, count: 0 };
    const wanted = secondSlot(level.mode);
    if (move.slot !== wanted)
      return { ok: false, reason: 'slotTaken', top, slot: wanted, token: bench.op };
    return {
      ok: true,
      kind: move.kind,
      state: {
        ...state,
        stack: state.stack.slice(0, -1),
        bench: { ...bench, pops: 2, [wanted]: top },
      },
    };
  }

  if (move.kind === 'reduce') {
    if (bench === null) return { ok: false, reason: 'noBench' };
    if (bench.pops < 2 || bench.left === null || bench.right === null) {
      return {
        ok: false,
        reason: 'benchIncomplete',
        token: bench.op,
        slot: secondSlot(level.mode),
      };
    }
    const produced = combine(level.mode, bench.op, bench.left, bench.right);
    if (level.mode === 'evaluate') {
      if (move.value === undefined || !Number.isFinite(move.value)) {
        return { ok: false, reason: 'noValue', token: bench.op };
      }
      if (move.value !== produced.value)
        return { ok: false, reason: 'wrongResult', token: bench.op };
    }
    return {
      ok: true,
      kind: move.kind,
      produced,
      state: { ...state, stack: [...state.stack, produced], bench: null },
    };
  }

  if (bench) return { ok: false, reason: 'benchOpen', token: bench.op };
  if (token !== null)
    return { ok: false, reason: 'tapeLeft', token, count: level.tokens.length - state.scanned };
  if (state.stack.length !== 1) {
    return { ok: false, reason: 'stackNotSingleton', count: state.stack.length };
  }
  return { ok: true, kind: move.kind, state: { ...state, done: true } };
}

export interface CanonicalRun {
  actions: number;
  state: PostfixState;
}

/**
 * The textbook scan: push operands, pop the top into the slot the scan
 * direction dictates, reduce with the true result, then hand back the one
 * item left. Throws when the tape is not a well-formed expression.
 */
export function simulateCanonical(level: PostfixLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = level.tokens.length * 3 + 2;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    let move: PostfixMove;
    const bench = state.bench;
    if (bench) {
      if (bench.pops === 1) move = { kind: 'pop', slot: secondSlot(level.mode) };
      else {
        const produced = combine(level.mode, bench.op, bench.left!, bench.right!);
        move =
          level.mode === 'evaluate' && produced.value !== null
            ? { kind: 'reduce', value: produced.value }
            : { kind: 'reduce' };
      }
    } else {
      const token = incoming(level, state);
      if (token === null) move = { kind: 'answer' };
      else if (isOperator(token)) move = { kind: 'pop', slot: firstSlot(level.mode) };
      else move = { kind: 'push' };
    }
    const result = applyMove(level, state, move);
    if (!result.ok)
      throw new Error(`canonical postfix run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical postfix run did not finish ${level.id}`);
}

function operandCount(level: PostfixLevel): number {
  return level.tokens.filter((token) => !isOperator(token)).length;
}

export function operatorCount(level: PostfixLevel): number {
  return level.tokens.filter(isOperator).length;
}

/** One push per operand, two pops and one reduce per operator, one answer. */
export function canonicalPar(level: PostfixLevel): number {
  return operandCount(level) + operatorCount(level) * 3 + 1;
}

/**
 * A straight reference reduction of the tape, independent of the move engine:
 * the item the canonical run must end holding.
 */
export function referenceResult(level: PostfixLevel): PostfixItem {
  const stack: PostfixItem[] = [];
  const order = scansRightToLeft(level.mode) ? [...level.tokens].reverse() : level.tokens;
  for (const token of order) {
    if (!isOperator(token)) {
      stack.push(leafItem(level.mode, token));
      continue;
    }
    const first = stack.pop();
    const second = stack.pop();
    if (!first || !second) throw new Error(`malformed tape on ${level.id}`);
    const [left, right] = firstSlot(level.mode) === 'right' ? [second, first] : [first, second];
    stack.push(combine(level.mode, token, left, right));
  }
  if (stack.length !== 1) throw new Error(`malformed tape on ${level.id}`);
  return stack[0]!;
}

/** Split a written expression on whitespace, keeping negative numbers whole. */
export function tokens(text: string): string[] {
  return text.trim().split(/\s+/);
}

export const LEVELS: PostfixLevel[] = [
  {
    id: 'px-01',
    title: 'Five three minus',
    objective: 'Push the two numbers, pop them into their slots, and reduce to one answer.',
    lesson:
      'Postfix needs no parentheses because the operator arrives after both operands, and the stack remembers them in order. The top of the stack is the operand written LAST — the right one — so 5 3 - is 5 minus 3, not 3 minus 5.',
    mode: 'evaluate',
    tokens: tokens('5 3 -'),
    par: 6,
  },
  {
    id: 'px-02',
    title: 'A result goes back on',
    objective: 'Reduce twice: the first result is an operand of the second operator.',
    lesson:
      'What an operator pushes back is just another operand. That is the whole reason the loop is one pass: a reduce leaves one item where two stood, and the next operator cannot tell a leaf from a result.',
    mode: 'evaluate',
    tokens: tokens('2 3 4 * +'),
    par: 10,
  },
  {
    id: 'px-03',
    title: 'Build the tree',
    objective: 'Same scan, but each reduce attaches its operands under a new operator node.',
    lesson:
      'Swap the arithmetic for a constructor and the same stack builds the expression tree: pop right, pop left, hang both under the operator, push the node. Evaluating that tree later is a recursion the stack already did once, bottom-up.',
    mode: 'tree',
    tokens: tokens('3 4 + 2 * 7 /'),
    par: 14,
  },
  {
    id: 'px-04',
    title: 'Read it backwards',
    objective: 'Prefix scans right to left, so the operand on top is now the LEFT one.',
    lesson:
      'Prefix is postfix mirrored: scan from the end and every operator meets its operands already on the stack. The rule that does not change is "the top is the operand nearest the operator in scan direction" — which is now the left one, so the first pop binds left.',
    mode: 'prefix',
    tokens: tokens('- * + a b c / d e'),
    par: 18,
  },
  {
    id: 'px-05',
    title: 'The long tape',
    objective:
      'Evaluate the classic thirteen-token tape, negative operand and truncating division included.',
    lesson:
      'Every token costs a push or one reduce, so the pass is O(n) whatever the nesting. Division truncates toward zero, and a negative operand is still one token — the scanner never confuses it with the subtraction operator.',
    mode: 'evaluate',
    tokens: tokens('10 6 9 3 + -11 * / * 17 + 5 +'),
    par: 26,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
