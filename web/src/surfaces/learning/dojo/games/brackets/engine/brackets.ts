/**
 * Pure bracket-matching engine for the Bracket Bay dojo game.
 * Tokens arrive left to right; an opener is pushed, a closer may only pop a
 * matching top, and the moment neither is legal the string is provably invalid.
 * That is the whole "valid parentheses" family in one keyboard loop.
 */

const OPENERS = ['(', '[', '{'] as const;

export type Opener = (typeof OPENERS)[number];
export type Closer = ')' | ']' | '}';
export type BracketToken = Opener | Closer;

const PARTNER: Readonly<Record<Closer, Opener>> = { ')': '(', ']': '[', '}': '{' };

export function isOpener(token: BracketToken): token is Opener {
  return (OPENERS as readonly string[]).includes(token);
}

export function partnerOf(closer: Closer): Opener {
  return PARTNER[closer];
}

export interface BracketLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  tokens: BracketToken[];
  par: number;
}

export interface BracketState {
  /** Index of the incoming token. */
  next: number;
  /** Indices of unmatched openers, bottom first. */
  stack: readonly number[];
  /** Indices matched by a pop, for the board's pairing lines. */
  matched: Readonly<Record<number, number>>;
  verdict: 'open' | 'valid' | 'invalid';
}

export type BracketMove = 'push' | 'pop' | 'declareInvalid';

type BracketMoveError =
  | 'decided'
  | 'inputDone'
  | 'notOpener'
  | 'notCloser'
  | 'emptyStack'
  | 'mismatch'
  | 'stillLegal'
  | 'stillOpen';

export type BracketMoveResult =
  | { ok: true; state: BracketState; kind: BracketMove }
  | { ok: false; reason: BracketMoveError; top?: BracketToken };

export function createState(_level: BracketLevel): BracketState {
  return { next: 0, stack: [], matched: {}, verdict: 'open' };
}

export function incoming(level: BracketLevel, state: BracketState): BracketToken | null {
  return state.next < level.tokens.length ? level.tokens[state.next]! : null;
}

export function topToken(level: BracketLevel, state: BracketState): BracketToken | null {
  const top = state.stack[state.stack.length - 1];
  return top === undefined ? null : level.tokens[top]!;
}

export function isComplete(state: BracketState): boolean {
  return state.verdict !== 'open';
}

/** True when the string cannot be completed: the game's whole failure lesson. */
export function isBroken(level: BracketLevel, state: BracketState): boolean {
  const token = incoming(level, state);
  if (token === null) return state.stack.length > 0;
  if (isOpener(token)) return false;
  const top = topToken(level, state);
  return top === null || top !== partnerOf(token);
}

export function applyMove(
  level: BracketLevel,
  state: BracketState,
  move: BracketMove,
): BracketMoveResult {
  if (isComplete(state)) return { ok: false, reason: 'decided' };
  const token = incoming(level, state);

  if (move === 'declareInvalid') {
    if (!isBroken(level, state)) return { ok: false, reason: 'stillLegal' };
    return { ok: true, kind: move, state: { ...state, verdict: 'invalid' } };
  }

  if (token === null) return { ok: false, reason: 'inputDone' };

  if (move === 'push') {
    if (!isOpener(token)) return { ok: false, reason: 'notOpener' };
    const next: BracketState = {
      ...state,
      next: state.next + 1,
      stack: [...state.stack, state.next],
    };
    return { ok: true, kind: move, state: next };
  }

  if (isOpener(token)) return { ok: false, reason: 'notCloser' };
  const openIndex = state.stack[state.stack.length - 1];
  if (openIndex === undefined) return { ok: false, reason: 'emptyStack' };
  const open = level.tokens[openIndex]!;
  if (open !== partnerOf(token)) return { ok: false, reason: 'mismatch', top: open };
  const next: BracketState = {
    ...state,
    next: state.next + 1,
    stack: state.stack.slice(0, -1),
    matched: { ...state.matched, [openIndex]: state.next },
  };
  const finished = next.next === level.tokens.length && next.stack.length === 0;
  return { ok: true, kind: move, state: finished ? { ...next, verdict: 'valid' } : next };
}

export interface CanonicalRun {
  actions: number;
  state: BracketState;
  outcome: 'valid' | 'invalid';
}

/** The textbook scan: push openers, pop matching closers, declare the break. */
export function simulateCanonical(level: BracketLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  for (let guard = 0; guard <= level.tokens.length + 1; guard += 1) {
    if (isComplete(state)) {
      return { actions, state, outcome: state.verdict === 'valid' ? 'valid' : 'invalid' };
    }
    const move: BracketMove = isBroken(level, state)
      ? 'declareInvalid'
      : isOpener(incoming(level, state)!)
        ? 'push'
        : 'pop';
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`canonical scan blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical scan did not settle ${level.id}`);
}

const tokens = (text: string): BracketToken[] => [...text] as BracketToken[];

export const LEVELS: BracketLevel[] = [
  {
    id: 'bk-01',
    title: 'Nest and unwind',
    objective: 'Scan the string and decide: valid or not?',
    lesson:
      'A stack is the only structure that remembers "what am I still inside of". Push every opener; when a closer arrives, the ONLY bracket it may close is the one on top — the most recently opened one. Match, pop, move on.',
    tokens: tokens('([]{})'),
    par: 6,
  },
  {
    id: 'bk-02',
    title: 'Deep nesting',
    objective: 'Unwind four levels of nesting without losing your place.',
    lesson:
      'Depth costs nothing but stack height. The scan is still one pass: every token is pushed once or pops once, so a thousand-deep nest is still O(n) time and O(depth) memory.',
    tokens: tokens('{[([])]}'),
    par: 8,
  },
  {
    id: 'bk-03',
    title: 'The wrong partner',
    objective: 'Find the exact token where the string breaks, and declare it.',
    lesson:
      'Invalid strings fail at a precise moment: a closer arrives whose partner is not on top. Nothing later can rescue it — the top is the only bracket that closer could ever match — so the scan stops right there with x.',
    tokens: tokens('([)]'),
    par: 3,
  },
  {
    id: 'bk-04',
    title: 'Closing thin air',
    objective: 'A closer arrives with nothing open — call it.',
    lesson:
      'An empty stack means there is nothing to close. Popping thin air is the second failure mode, and it is why the empty check comes before the match check in every correct implementation.',
    tokens: tokens('[]}'),
    par: 3,
  },
  {
    id: 'bk-05',
    title: 'The long bay',
    objective: 'Scan the boss string to its verdict.',
    lesson:
      'One pass, one stack, three rules: push openers, pop matching tops, and at the end a leftover opener means the string never closed. That is the entire algorithm every "valid parentheses" question is asking about.',
    tokens: tokens('{[()]}([]{()})'),
    par: 14,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
