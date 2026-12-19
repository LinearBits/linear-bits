/**
 * Pure singly-linked-list engine for the Chain Gang dojo game.
 *
 * Two modes, both drilled by hand:
 * - `reverse` walks the textbook four-step loop (save → rewire → prev → curr),
 *   so losing the rest of the list is something you do, not something you read.
 * - `cycle` runs Floyd's slow/fast pointers until they meet or the fast one
 *   falls off the end.
 */

type ChainMode = 'reverse' | 'cycle';

export interface ChainLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  mode: ChainMode;
  /** Node values, head first. */
  values: number[];
  /** Cycle mode: index the tail links back to, or null for a straight list. */
  cycleAt?: number | null;
  par: number;
}

export type ReversePhase = 'save' | 'rewire' | 'movePrev' | 'moveCurr';

interface ReverseState {
  mode: 'reverse';
  /** Live next-pointers; index → next index, null for the end. */
  next: readonly (number | null)[];
  prev: number | null;
  curr: number | null;
  /** The saved `next` temp — null until this pass saves it. */
  saved: number | null;
  phase: ReversePhase;
  done: boolean;
}

interface CycleState {
  mode: 'cycle';
  slow: number | null;
  fast: number | null;
  /**
   * Floyd's step is one round: slow hops once, THEN fast hops twice, and only
   * then are they compared. Half a round is not a meeting — that is why the
   * phase is part of the state.
   */
  phase: 'slow' | 'fast';
  met: boolean;
  verdict: 'open' | 'cycle' | 'none';
}

export type ChainState = ReverseState | CycleState;

export type ChainMove =
  | 'save'
  | 'rewire'
  | 'movePrev'
  | 'moveCurr'
  | 'slow'
  | 'fast'
  | 'declareCycle'
  | 'declareNone';

type ChainMoveError =
  | 'decided'
  | 'wrongMode'
  | 'wrongPhase'
  | 'lostTail'
  | 'offList'
  | 'notMet'
  | 'stillRunning';

export type ChainMoveResult =
  | { ok: true; state: ChainState; kind: ChainMove }
  | { ok: false; reason: ChainMoveError; phase?: ReversePhase };

export function nextPointers(level: ChainLevel): (number | null)[] {
  const last = level.values.length - 1;
  return level.values.map((_, index) => {
    if (index < last) return index + 1;
    return level.mode === 'cycle' ? (level.cycleAt ?? null) : null;
  });
}

export function createState(level: ChainLevel): ChainState {
  if (level.mode === 'cycle') {
    return { mode: 'cycle', slow: 0, fast: 0, phase: 'slow', met: false, verdict: 'open' };
  }
  return {
    mode: 'reverse',
    next: nextPointers(level),
    prev: null,
    curr: level.values.length ? 0 : null,
    saved: null,
    phase: 'save',
    done: false,
  };
}

export function isComplete(state: ChainState): boolean {
  return state.mode === 'reverse' ? state.done : state.verdict !== 'open';
}

/** Where the fast pointer lands after two hops, or null when it runs off the end. */
function hopTwice(next: readonly (number | null)[], from: number | null): number | null {
  if (from === null) return null;
  const one = next[from] ?? null;
  if (one === null) return null;
  return next[one] ?? null;
}

export function applyMove(level: ChainLevel, state: ChainState, move: ChainMove): ChainMoveResult {
  if (isComplete(state)) return { ok: false, reason: 'decided' };

  if (state.mode === 'reverse') {
    if (move === 'slow' || move === 'fast' || move === 'declareCycle' || move === 'declareNone') {
      return { ok: false, reason: 'wrongMode' };
    }
    if (move !== state.phase) return { ok: false, reason: 'wrongPhase', phase: state.phase };
    const { curr, prev, saved, next } = state;

    if (move === 'save') {
      if (curr === null) return { ok: false, reason: 'offList' };
      return {
        ok: true,
        kind: move,
        state: { ...state, saved: next[curr] ?? null, phase: 'rewire' },
      };
    }
    if (move === 'rewire') {
      if (curr === null) return { ok: false, reason: 'offList' };
      const rewired = [...next];
      rewired[curr] = prev;
      return { ok: true, kind: move, state: { ...state, next: rewired, phase: 'movePrev' } };
    }
    if (move === 'movePrev') {
      return { ok: true, kind: move, state: { ...state, prev: curr, phase: 'moveCurr' } };
    }
    // moveCurr closes the pass; a null saved pointer means the list is reversed.
    const done = saved === null;
    return {
      ok: true,
      kind: move,
      state: { ...state, curr: saved, saved: null, phase: 'save', done },
    };
  }

  if (move === 'save' || move === 'rewire' || move === 'movePrev' || move === 'moveCurr') {
    return { ok: false, reason: 'wrongMode' };
  }
  const next = nextPointers(level);

  if (move === 'declareCycle') {
    if (!state.met) return { ok: false, reason: 'notMet' };
    return { ok: true, kind: move, state: { ...state, verdict: 'cycle' } };
  }
  if (move === 'declareNone') {
    if (state.fast !== null) return { ok: false, reason: 'stillRunning' };
    return { ok: true, kind: move, state: { ...state, verdict: 'none' } };
  }
  if (move === 'slow') {
    if (state.phase !== 'slow') return { ok: false, reason: 'wrongPhase' };
    if (state.slow === null) return { ok: false, reason: 'offList' };
    return {
      ok: true,
      kind: move,
      state: { ...state, slow: next[state.slow] ?? null, phase: 'fast' },
    };
  }
  if (state.phase !== 'fast') return { ok: false, reason: 'wrongPhase' };
  if (state.fast === null) return { ok: false, reason: 'offList' };
  const fast = hopTwice(next, state.fast);
  // The comparison closes the round: half a round proves nothing.
  const met = fast !== null && fast === state.slow;
  return { ok: true, kind: move, state: { ...state, fast, phase: 'slow', met: state.met || met } };
}

export interface CanonicalRun {
  actions: number;
  state: ChainState;
}

/** The textbook run: the four-step loop, or alternating slow/fast hops. */
export function simulateCanonical(level: ChainLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = (level.values.length + 2) * 8;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    let move: ChainMove;
    if (state.mode === 'reverse') {
      move = state.phase;
    } else if (state.met) {
      move = 'declareCycle';
    } else if (state.fast === null) {
      move = 'declareNone';
    } else {
      // Slow first, then fast: a round is only over once both have hopped.
      move = state.phase;
    }
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`canonical chain blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical chain did not settle ${level.id}`);
}

/** Head-first order of the live list, for the board and for tests. */
export function chainOrder(level: ChainLevel, state: ChainState): number[] {
  const next = state.mode === 'reverse' ? state.next : nextPointers(level);
  const head = state.mode === 'reverse' && state.done ? (state.prev ?? 0) : 0;
  const out: number[] = [];
  let cursor: number | null = head;
  while (cursor !== null && out.length <= level.values.length) {
    if (out.includes(cursor)) break;
    out.push(cursor);
    cursor = next[cursor] ?? null;
  }
  return out;
}

export const LEVELS: ChainLevel[] = [
  {
    id: 'ch-01',
    title: 'Save before you rewire',
    objective: 'Reverse a four-node list, one pointer at a time.',
    lesson:
      'The loop is four steps and the order is the whole lesson: SAVE next, rewire curr backwards, walk prev forward, walk curr forward. Rewire before you save and the rest of the list is gone — nothing points at it any more, and nothing can get it back.',
    mode: 'reverse',
    values: [1, 2, 3, 4],
    par: 16,
  },
  {
    id: 'ch-02',
    title: 'Six links',
    objective: 'Reverse a six-node list without losing the tail.',
    lesson:
      'Same four beats, one per node: reversal is O(n) time and O(1) extra memory — the only storage is three pointers, no matter how long the chain gets.',
    mode: 'reverse',
    values: [5, 8, 13, 21, 34, 55],
    par: 24,
  },
  {
    id: 'ch-03',
    title: 'The long chain',
    objective: 'Reverse an eight-node list — feel the rhythm.',
    lesson:
      'By now the loop should feel automatic. That rhythm is exactly what interviewers are checking for: reversal shows up inside palindrome checks, k-group reversals, and every "reorder the list" problem.',
    mode: 'reverse',
    values: [2, 4, 6, 8, 10, 12, 14, 16],
    par: 32,
  },
  {
    id: 'ch-04',
    title: 'Tortoise and hare',
    objective: 'Prove this list ends — the hare runs off the edge.',
    lesson:
      'Floyd’s pointers: slow hops one node, fast hops two. On a straight list the fast pointer runs off the end, and that fall IS the proof there is no cycle — no visited set, no extra memory.',
    mode: 'cycle',
    values: [3, 6, 9, 12, 15],
    cycleAt: null,
    par: 7,
  },
  {
    id: 'ch-05',
    title: 'Around the loop',
    objective: 'Catch the cycle: run the pointers until they meet.',
    lesson:
      'Inside a cycle the fast pointer gains exactly one node per round on the slow one, so it can never jump over it — they must land on the same node. That is why the meeting is guaranteed, and why O(1) memory is enough to detect a loop.',
    mode: 'cycle',
    values: [1, 2, 3, 4, 5, 6],
    cycleAt: 2,
    par: 9,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
