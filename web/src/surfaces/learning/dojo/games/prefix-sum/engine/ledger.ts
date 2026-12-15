/**
 * Pure prefix-sum engine for the Ledger Line dojo game.
 * One accumulation pass writes the ledger P[0..n]; after that every range
 * question sum(l..r) is settled by picking exactly two entries — P[r] first,
 * then P[l-1] — because the subtraction removes everything before the range.
 * The P[0] = 0 sentinel is what keeps l = 1 from being a special case.
 */

export interface LedgerQuery {
  /** 1-based inclusive bounds over the value strip. */
  l: number;
  r: number;
}

export interface LedgerLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** Amounts on the value strip, 1–9 each. */
  values: number[];
  queries: LedgerQuery[];
  par: number;
}

export type LedgerPhase = 'build' | 'query';

export interface LedgerState {
  /** Ledger entries written so far; prefix[i] = P[i], and prefix[0] = 0 always. */
  prefix: readonly number[];
  /** Ledger cell the cursor is standing on. */
  cursor: number;
  queryAt: number;
  /** Index of the picked P[r] entry, or null before the right pick. */
  pickedRight: number | null;
  done: boolean;
}

export type LedgerMove = { kind: 'extend' } | { kind: 'move'; dir: -1 | 1 } | { kind: 'pick' };

type LedgerMoveError =
  | 'done'
  | 'ledgerBuilt'
  | 'passForward'
  | 'notBuiltYet'
  | 'edge'
  | 'wrongOrder'
  | 'wrongRight'
  | 'offByOne'
  | 'wrongLeft';

export type LedgerMoveResult =
  | { ok: true; state: LedgerState; kind: LedgerMove['kind']; costs: boolean; settled: boolean }
  | { ok: false; reason: LedgerMoveError; expected?: number; picked?: number };

/** The finished ledger for a value strip — what the build pass must produce. */
export function prefixOf(values: readonly number[]): number[] {
  const out = [0];
  for (const value of values) out.push(out[out.length - 1]! + value);
  return out;
}

export function createState(level: LedgerLevel): LedgerState {
  return {
    prefix: [0],
    cursor: 0,
    queryAt: 0,
    pickedRight: null,
    done: level.values.length === 0 && level.queries.length === 0,
  };
}

export function phaseOf(level: LedgerLevel, state: LedgerState): LedgerPhase {
  return state.prefix.length <= level.values.length ? 'build' : 'query';
}

export function currentQuery(level: LedgerLevel, state: LedgerState): LedgerQuery | null {
  if (phaseOf(level, state) === 'build') return null;
  return level.queries[state.queryAt] ?? null;
}

export function isComplete(state: LedgerState): boolean {
  return state.done;
}

/** The settled answer for query `index`, read off the ledger itself. */
export function answerFor(level: LedgerLevel, state: LedgerState, index: number): number {
  const query = level.queries[index]!;
  return state.prefix[query.r]! - state.prefix[query.l - 1]!;
}

export function applyMove(
  level: LedgerLevel,
  state: LedgerState,
  move: LedgerMove,
): LedgerMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const phase = phaseOf(level, state);

  if (move.kind === 'extend') {
    if (phase !== 'build') return { ok: false, reason: 'ledgerBuilt' };
    const at = state.prefix.length;
    const prefix = [...state.prefix, state.prefix[at - 1]! + level.values[at - 1]!];
    const done = prefix.length > level.values.length && level.queries.length === 0;
    return {
      ok: true,
      kind: move.kind,
      costs: true,
      settled: false,
      state: { ...state, prefix, cursor: at, done },
    };
  }

  if (move.kind === 'move') {
    if (phase === 'build') return { ok: false, reason: 'passForward' };
    const cursor = state.cursor + move.dir;
    if (cursor < 0 || cursor >= state.prefix.length) return { ok: false, reason: 'edge' };
    return { ok: true, kind: move.kind, costs: false, settled: false, state: { ...state, cursor } };
  }

  // pick: P[r] first, then P[l-1] — the identity's own order.
  if (phase === 'build') return { ok: false, reason: 'notBuiltYet' };
  const query = level.queries[state.queryAt]!;
  if (state.pickedRight === null) {
    if (state.cursor === query.r) {
      return {
        ok: true,
        kind: move.kind,
        costs: true,
        settled: false,
        state: { ...state, pickedRight: query.r },
      };
    }
    if (state.cursor === query.l - 1) {
      return { ok: false, reason: 'wrongOrder', expected: query.r, picked: state.cursor };
    }
    return { ok: false, reason: 'wrongRight', expected: query.r, picked: state.cursor };
  }
  if (state.cursor === query.l - 1) {
    const queryAt = state.queryAt + 1;
    return {
      ok: true,
      kind: move.kind,
      costs: true,
      settled: true,
      state: { ...state, queryAt, pickedRight: null, done: queryAt >= level.queries.length },
    };
  }
  // Landing on P[l] instead of P[l-1] is THE prefix-sum fumble — call it out.
  if (state.cursor === query.l) {
    return { ok: false, reason: 'offByOne', expected: query.l - 1, picked: state.cursor };
  }
  return { ok: false, reason: 'wrongLeft', expected: query.l - 1, picked: state.cursor };
}

export interface CanonicalRun {
  actions: number;
  state: LedgerState;
}

/**
 * The textbook run: one pass to build the ledger, then two picks per query.
 * Cursor moves are free, so par is exactly values.length + 2 * queries.length.
 */
export function simulateCanonical(level: LedgerLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = level.values.length + level.queries.length * (2 * level.values.length + 6) + 8;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    let move: LedgerMove;
    if (phaseOf(level, state) === 'build') {
      move = { kind: 'extend' };
    } else {
      const query = level.queries[state.queryAt]!;
      const target = state.pickedRight === null ? query.r : query.l - 1;
      move =
        state.cursor === target
          ? { kind: 'pick' }
          : { kind: 'move', dir: state.cursor < target ? 1 : -1 };
    }
    const result = applyMove(level, state, move);
    if (!result.ok)
      throw new Error(`canonical ledger run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    if (result.costs) actions += 1;
  }
  throw new Error(`canonical ledger run did not finish ${level.id}`);
}

export const LEVELS: LedgerLevel[] = [
  {
    id: 'ps-01',
    title: 'Open the ledger',
    objective: 'Run the pass, then answer one range with two picks.',
    lesson:
      'One accumulation pass writes the whole ledger. After that, sum(l..r) is not a rescan — it is P[r] minus P[l−1], two entries picked straight off the page.',
    values: [3, 1, 4, 1, 5],
    queries: [{ l: 2, r: 4 }],
    par: 7,
  },
  {
    id: 'ps-02',
    title: 'Build once, answer twice',
    objective: 'Reuse one build for two different ranges.',
    lesson:
      'The second question costs no new arithmetic: the same ledger serves every range. That reuse is the whole trade — pay one pass, then answer any number of questions.',
    values: [2, 7, 1, 8, 2, 8],
    queries: [
      { l: 2, r: 5 },
      { l: 3, r: 6 },
    ],
    par: 10,
  },
  {
    id: 'ps-03',
    title: 'The sentinel at work',
    objective: 'Answer ranges that start at entry 1.',
    lesson:
      'l = 1 asks for everything up to r, and the identity still holds because P[0] = 0 sits on the page. The sentinel exists precisely so the first entry is not a special case.',
    values: [1, 6, 1, 8, 3],
    queries: [
      { l: 1, r: 3 },
      { l: 1, r: 5 },
    ],
    par: 9,
  },
  {
    id: 'ps-04',
    title: 'One cell is still a range',
    objective: 'Settle two single-entry ranges, r = l.',
    lesson:
      'When r = l the subtraction still holds: P[l] − P[l−1] is exactly the one value. The left pick stays l−1 — the identity has no small-range exception.',
    values: [4, 2, 9, 3, 6],
    queries: [
      { l: 3, r: 3 },
      { l: 1, r: 1 },
    ],
    par: 9,
  },
  {
    id: 'ps-05',
    title: 'The full page',
    objective: 'A longer pass, then three ranges of every shape.',
    lesson:
      'Eight additions buy three answers — and would buy three hundred. Once the ledger exists, every range question is two lookups, whatever the range looks like.',
    values: [5, 3, 8, 1, 9, 2, 6, 4],
    queries: [
      { l: 2, r: 6 },
      { l: 1, r: 8 },
      { l: 4, r: 4 },
    ],
    par: 14,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
