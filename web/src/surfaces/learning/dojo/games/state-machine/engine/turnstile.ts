/**
 * Pure state-machine engine for the Turnstile dojo game.
 *
 * A station of gates, one gate per state a traveller can be in. Appending one
 * character pushes every traveller through the gate that character opens — or
 * drops the traveller when the constraint leaves no gate at all. Counting how
 * many travellers stand in each gate after each step IS the DP: the string is
 * never kept, only the little bit of it the constraint still needs to remember.
 */

export type TurnstileMode = 'flow' | 'block' | 'chain' | 'grid' | 'station';

interface TurnstileGate {
  id: string;
  label: string;
}

export interface TurnstileLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** The gates, in board order; every traveller starts in the first one. */
  states: TurnstileGate[];
  /**
   * The input alphabet — one to three symbols. A step appends each of them
   * once, in this order, because a step counts every string that could come
   * next, not one particular string.
   */
  symbols: string[];
  /** gate id → symbol → the gate it opens, or null when the constraint forbids it. */
  transitions: Record<string, Record<string, string | null>>;
  /** How many characters the fold appends. */
  steps: number;
  mode: TurnstileMode;
  par: number;
}

type TurnstilePhase = 'resolve' | 'answer';

export interface TurnstileState {
  /** Travellers standing in each gate at the start of the current step. */
  counts: readonly number[];
  /** What the passes of this step have accumulated for the next one. */
  next: readonly number[];
  /** Which character is being appended, 0-based. */
  step: number;
  /** Which symbol of the alphabet this pass appends. */
  pass: number;
  /** How many of the occupied gates this pass has already resolved. */
  cursor: number;
  /** Digits of the final total, lowest first. */
  digits: readonly number[];
  phase: TurnstilePhase;
  done: boolean;
}

export type TurnstileMove =
  | { kind: 'forward' }
  | { kind: 'blocked' }
  | { kind: 'digit'; digit: number };

type TurnstileMoveError =
  | 'done'
  | 'noGate'
  | 'gateOpen'
  | 'notCounting'
  | 'notResolving'
  | 'wrongDigit';

export type TurnstileMoveResult =
  | {
      ok: true;
      state: TurnstileState;
      kind: TurnstileMove['kind'];
      /** How many travellers the move moved or dropped. */
      carried: number;
      /** Label of the gate they went to, or null when they were dropped. */
      target: string | null;
    }
  | { ok: false; reason: TurnstileMoveError; gate?: string; symbol?: string; target?: string };

function zeros(length: number): number[] {
  return Array.from({ length }, () => 0);
}

/** Gate indices that hold at least one traveller, lowest first. */
export function occupiedGates(state: TurnstileState): number[] {
  const out: number[] = [];
  state.counts.forEach((count, index) => {
    if (count > 0) out.push(index);
  });
  return out;
}

/** The gate the player has to answer for right now, or null off the resolve phase. */
export function activeGate(state: TurnstileState): number | null {
  if (state.phase !== 'resolve' || state.done) return null;
  return occupiedGates(state)[state.cursor] ?? null;
}

export function currentSymbol(level: TurnstileLevel, state: TurnstileState): string | null {
  if (state.phase !== 'resolve' || state.done) return null;
  return level.symbols[state.pass] ?? null;
}

/** Where `symbol` leads from a gate, or null when the constraint blocks it. */
export function gateTarget(
  level: TurnstileLevel,
  gate: number,
  symbol: string | null,
): number | null {
  const from = level.states[gate];
  if (!from || symbol === null) return null;
  const targetId = level.transitions[from.id]?.[symbol] ?? null;
  if (targetId === null) return null;
  const index = level.states.findIndex((state) => state.id === targetId);
  return index === -1 ? null : index;
}

export function totalIn(state: TurnstileState): number {
  return state.counts.reduce((sum, count) => sum + count, 0);
}

/** The digits of a total, lowest first — the order the station is answered in. */
export function digitsOf(total: number): number[] {
  if (total <= 0) return [0];
  const out: number[] = [];
  let left = total;
  while (left > 0) {
    out.push(left % 10);
    left = Math.floor(left / 10);
  }
  return out;
}

/** Engine-side only: the board must never show this, it is the answer. */
function expectedDigit(state: TurnstileState): number | null {
  if (state.phase !== 'answer' || state.done) return null;
  return digitsOf(totalIn(state))[state.digits.length] ?? null;
}

/** How many (gate, symbol) pairs the constraint leaves with no exit at all. */
export function blockedGates(level: TurnstileLevel): number {
  let blocked = 0;
  for (const gate of level.states) {
    for (const symbol of level.symbols) {
      if ((level.transitions[gate.id]?.[symbol] ?? null) === null) blocked += 1;
    }
  }
  return blocked;
}

/** Every gate names an outcome for every symbol: a gate that exists, or null. */
export function stationIsWellFormed(level: TurnstileLevel): boolean {
  const ids = new Set(level.states.map((gate) => gate.id));
  if (!level.states.length || !level.symbols.length) return false;
  if (ids.size !== level.states.length) return false;
  return level.states.every((gate) => {
    const row = level.transitions[gate.id];
    if (!row) return false;
    return level.symbols.every((symbol) => {
      if (!(symbol in row)) return false;
      const target = row[symbol];
      return target === null || (target !== undefined && ids.has(target));
    });
  });
}

function toAnswer(state: TurnstileState): TurnstileState {
  return { ...state, phase: 'answer', pass: 0, cursor: 0 };
}

export function createState(level: TurnstileLevel): TurnstileState {
  const counts = zeros(level.states.length);
  if (counts.length) counts[0] = 1;
  const opening: TurnstileState = {
    counts,
    next: zeros(counts.length),
    step: 0,
    pass: 0,
    cursor: 0,
    digits: [],
    phase: 'resolve',
    done: false,
  };
  return level.steps > 0 ? opening : toAnswer(opening);
}

export function isComplete(state: TurnstileState): boolean {
  return state.done;
}

function advance(level: TurnstileLevel, state: TurnstileState, next: number[]): TurnstileState {
  const occupied = occupiedGates(state);
  const cursor = state.cursor + 1;
  if (cursor < occupied.length) return { ...state, next, cursor };

  const pass = state.pass + 1;
  if (pass < level.symbols.length) return { ...state, next, pass, cursor: 0 };

  // The step is folded: what the passes accumulated becomes the distribution.
  const step = state.step + 1;
  const settled: TurnstileState = {
    ...state,
    counts: next,
    next: zeros(next.length),
    step,
    pass: 0,
    cursor: 0,
  };
  // A station the constraint has emptied stays empty, so the steps left over
  // cannot change the answer — there is nothing left to push through a gate.
  if (step >= level.steps || settled.counts.every((count) => count === 0)) return toAnswer(settled);
  return settled;
}

export function applyMove(
  level: TurnstileLevel,
  state: TurnstileState,
  move: TurnstileMove,
): TurnstileMoveResult {
  if (state.done) return { ok: false, reason: 'done' };

  if (state.phase === 'answer') {
    if (move.kind !== 'digit') return { ok: false, reason: 'notResolving' };
    const wanted = expectedDigit(state);
    if (wanted === null || move.digit !== wanted) return { ok: false, reason: 'wrongDigit' };
    const digits = [...state.digits, move.digit];
    return {
      ok: true,
      kind: move.kind,
      carried: 0,
      target: null,
      state: { ...state, digits, done: digits.length >= digitsOf(totalIn(state)).length },
    };
  }

  if (move.kind === 'digit') return { ok: false, reason: 'notCounting' };

  const gate = activeGate(state);
  const symbol = currentSymbol(level, state);
  if (gate === null || symbol === null) return { ok: false, reason: 'done' };
  const target = gateTarget(level, gate, symbol);
  const carried = state.counts[gate]!;
  const label = level.states[gate]!.label;

  if (move.kind === 'forward') {
    if (target === null) return { ok: false, reason: 'noGate', gate: label, symbol };
    const next = [...state.next];
    next[target] = (next[target] ?? 0) + carried;
    return {
      ok: true,
      kind: move.kind,
      carried,
      target: level.states[target]!.label,
      state: advance(level, state, next),
    };
  }

  // blocked: only honest when the constraint really leaves this gate no exit.
  if (target !== null) {
    return {
      ok: false,
      reason: 'gateOpen',
      gate: label,
      symbol,
      target: level.states[target]!.label,
    };
  }
  return {
    ok: true,
    kind: move.kind,
    carried,
    target: null,
    state: advance(level, state, [...state.next]),
  };
}

export interface CanonicalRun {
  actions: number;
  state: TurnstileState;
  /** Travellers the canonical fold turned away at a gate with no exit. */
  dropped: number;
}

/**
 * The textbook run: resolve every occupied gate under every symbol of every
 * step, then read the total off the gates. Nothing is ever backtracked, which
 * is why the fold costs the same whatever the alphabet spells.
 */
export function simulateCanonical(level: TurnstileLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  let dropped = 0;
  const limit = level.steps * level.states.length * level.symbols.length + 12;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state, dropped };
    let move: TurnstileMove;
    if (state.phase === 'answer') {
      const digit = expectedDigit(state);
      if (digit === null) throw new Error(`canonical turnstile run stalled on ${level.id}`);
      move = { kind: 'digit', digit };
    } else {
      const gate = activeGate(state);
      const symbol = currentSymbol(level, state);
      if (gate === null || symbol === null) {
        throw new Error(`canonical turnstile run stalled on ${level.id}`);
      }
      move = gateTarget(level, gate, symbol) === null ? { kind: 'blocked' } : { kind: 'forward' };
    }
    const result = applyMove(level, state, move);
    if (!result.ok) {
      throw new Error(`canonical turnstile run blocked on ${level.id}: ${result.reason}`);
    }
    if (result.kind === 'blocked') dropped += result.carried;
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical turnstile run did not settle ${level.id}`);
}

export interface StationShape {
  states: TurnstileGate[];
  transitions: TurnstileLevel['transitions'];
}

/**
 * The attendance-record machine: one axis counts a mark over the whole word,
 * the other counts a mark in a row, and the state is simply the pair. The safe
 * symbol keeps the first axis and resets the second, which is the entire reason
 * two independent limits still need only a handful of gates.
 *
 * Both numbers are counts of a mark, so the label has to say which kind each
 * one is: "1 A · 2 L" would render a whole-word total and a run identically,
 * and telling those two apart is the only thing this machine teaches.
 */
export function attendanceStation(
  absences: number,
  lates: number,
  marks: { present: string; absent: string; late: string },
): StationShape {
  const id = (a: number, l: number): string => `a${a}l${l}`;
  const states: TurnstileGate[] = [];
  const transitions: TurnstileLevel['transitions'] = {};
  for (let a = 0; a <= absences; a += 1) {
    for (let l = 0; l <= lates; l += 1) {
      states.push({
        id: id(a, l),
        label: `${a} ${marks.absent} total · ${l} ${marks.late} in a row`,
      });
      transitions[id(a, l)] = {
        [marks.present]: id(a, 0),
        [marks.absent]: a < absences ? id(a + 1, 0) : null,
        [marks.late]: l < lates ? id(a, l + 1) : null,
      };
    }
  }
  return { states, transitions };
}

/**
 * The run machine: one gate for "no run pending" plus a gate per length of a
 * run of each marked symbol. A different symbol always starts its own run over,
 * so the state remembers the run it is inside and nothing else about the word.
 *
 * The clean gate is named after the RUNS, never after `safe`: `safe` is the one
 * symbol that can never have a run pending — it is what empties the chains —
 * so labelling the gate with it would name the only symbol the gate is not about.
 */
export function runStation(safe: string, runs: { mark: string; cap: number }[]): StationShape {
  const clean = 'r0';
  const pending = runs.length === 1 ? `no ${runs[0]!.mark} pending` : 'no run pending';
  const states: TurnstileGate[] = [{ id: clean, label: `clean · ${pending}` }];
  const transitions: TurnstileLevel['transitions'] = {};
  const opening: Record<string, string | null> = { [safe]: clean };
  for (const run of runs) opening[run.mark] = `${run.mark}1`;
  transitions[clean] = opening;

  for (const run of runs) {
    for (let length = 1; length <= run.cap; length += 1) {
      const id = `${run.mark}${length}`;
      states.push({ id, label: `${length} ${run.mark} in a row` });
      const row: Record<string, string | null> = { [safe]: clean };
      for (const other of runs) {
        row[other.mark] =
          other.mark === run.mark
            ? length < run.cap
              ? `${run.mark}${length + 1}`
              : null
            : `${other.mark}1`;
      }
      transitions[id] = row;
    }
  }
  return { states, transitions };
}

const CHAIN = runStation('P', [{ mark: 'L', cap: 2 }]);
const GRID = attendanceStation(1, 1, { present: 'P', absent: 'A', late: 'L' });
const STATION = attendanceStation(1, 2, { present: 'P', absent: 'A', late: 'L' });

export const LEVELS: TurnstileLevel[] = [
  {
    id: 'sm-01',
    title: 'One lane, nothing blocked',
    objective: 'Push the count through three times, then read the station.',
    lesson:
      'The state is not the whole string, only what the constraint still needs to remember. Here it needs one bit — has an L gone by — so two gates hold every traveller there will ever be.',
    states: [
      { id: 's0', label: 'no L yet' },
      { id: 's1', label: 'an L has gone by' },
    ],
    symbols: ['L'],
    transitions: { s0: { L: 's1' }, s1: { L: 's1' } },
    steps: 3,
    mode: 'flow',
    par: 4,
  },
  {
    id: 'sm-02',
    title: 'The bricked gate',
    objective: 'Fold three steps over two gates — one of them has no exit on A.',
    lesson:
      'A second A has nowhere to go, so that count is dropped rather than forwarded. Dropping is how a counting DP enforces a limit: the forbidden strings simply stop being counted.',
    states: [
      { id: 'a0', label: 'no A yet' },
      { id: 'a1', label: 'one A spent' },
    ],
    symbols: ['P', 'A'],
    transitions: { a0: { P: 'a0', A: 'a1' }, a1: { P: 'a1', A: null } },
    steps: 3,
    mode: 'block',
    par: 11,
  },
  {
    id: 'sm-03',
    title: 'Never three in a row',
    objective: 'Walk a run of three gates for three steps, then total the station.',
    lesson:
      'A run of L walks a chain, and the gate at the cap has no exit on L at all, so a third L stops being counted. Every step is the same fold over that fixed, tiny chain — the word gets longer, the machine never does.',
    states: CHAIN.states,
    symbols: ['P', 'L'],
    transitions: CHAIN.transitions,
    steps: 3,
    mode: 'chain',
    par: 13,
  },
  {
    id: 'sm-04',
    title: 'Absences times lateness',
    objective: 'Fold three steps over a two-by-two grid of gates.',
    lesson:
      'Two independent limits make a grid, and the state is the pair. Nothing else about the record survives the fold — the counts are the only memory the machine keeps.',
    states: GRID.states,
    symbols: ['P', 'A', 'L'],
    transitions: GRID.transitions,
    steps: 3,
    mode: 'grid',
    par: 26,
  },
  {
    id: 'sm-05',
    title: 'The whole station',
    objective: 'Run the full attendance machine for three steps, then total it.',
    lesson:
      'Six gates, three symbols, one fold repeated: this is exactly the machine behind “at most one absence, never three lates in a row”. Length changes nothing but the number of folds.',
    states: STATION.states,
    symbols: ['P', 'A', 'L'],
    transitions: STATION.transitions,
    steps: 3,
    mode: 'station',
    par: 29,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
