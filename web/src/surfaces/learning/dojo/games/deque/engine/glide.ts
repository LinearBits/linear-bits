/**
 * Pure monotonic-deque engine for the Glide Path dojo game.
 * The window slides one index at a time and the deque holds only the gliders
 * that can still lead a window: anyone slower than a newcomer behind them is
 * sent home, because they will never be the maximum again. Each index is
 * admitted once and dropped at most once — that is the whole reason a sweep
 * that looks like one scan per window costs one pass in total.
 */

export interface GlideLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** The runway the window slides along. */
  values: number[];
  /** How many values the window covers; always smaller than `values.length`. */
  width: number;
  par: number;
}

/**
 * `admit` — the incoming index has not joined the deque yet, so the back is
 * still being cleared. `settle` — it has joined, so the front is checked and
 * the window is reported.
 */
type GlidePhase = 'admit' | 'settle';

export interface GlideState {
  /** Index the sweep is standing on. */
  at: number;
  phase: GlidePhase;
  /** Indices still in the running, front first. */
  deque: readonly number[];
  /** One maximum per window already reported, left to right. */
  answers: readonly number[];
  /** The index that just left, so the board can fade it out. */
  left: { index: number; reason: 'popped' | 'expired' } | null;
  done: boolean;
}

export type GlideMoveKind = 'pop' | 'admit' | 'expire' | 'report';

export type GlideMove = { kind: GlideMoveKind };

type GlideMoveError =
  | 'done'
  | 'dequeEmpty'
  | 'backIsBigger'
  | 'popDone'
  | 'popFirst'
  | 'alreadyIn'
  | 'admitFirst'
  | 'frontIsFresh'
  | 'expireFirst'
  | 'windowNotFull';

export type GlideMoveResult =
  | { ok: true; state: GlideState; kind: GlideMoveKind; index: number; value: number }
  | { ok: false; reason: GlideMoveError };

export function createState(level: GlideLevel): GlideState {
  return {
    at: 0,
    phase: 'admit',
    deque: [],
    answers: [],
    left: null,
    done: level.values.length === 0,
  };
}

export function isComplete(state: GlideState): boolean {
  return state.done;
}

/** First index of the window resting on the current one; negative until it fills. */
export function windowStart(level: GlideLevel, state: GlideState): number {
  return state.at - level.width + 1;
}

/** True while the back is not above the incoming value, so it must be dropped. */
export function popPending(level: GlideLevel, state: GlideState): boolean {
  if (state.done || state.phase !== 'admit') return false;
  const back = state.deque[state.deque.length - 1];
  return back !== undefined && level.values[back]! <= level.values[state.at]!;
}

/** True once the front index has slid out of the window behind the sweep. */
export function expiryPending(level: GlideLevel, state: GlideState): boolean {
  if (state.done || state.phase !== 'settle') return false;
  const front = state.deque[0];
  return front !== undefined && front <= state.at - level.width;
}

/** The move the textbook run would make from here — the board's nudge. */
export function nextMove(level: GlideLevel, state: GlideState): GlideMoveKind | null {
  if (state.done) return null;
  if (state.phase === 'admit') return popPending(level, state) ? 'pop' : 'admit';
  return expiryPending(level, state) ? 'expire' : 'report';
}

export function applyMove(level: GlideLevel, state: GlideState, move: GlideMove): GlideMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const values = level.values;
  const at = state.at;
  const incoming = values[at]!;

  if (move.kind === 'pop') {
    if (state.phase !== 'admit') return { ok: false, reason: 'popDone' };
    const back = state.deque[state.deque.length - 1];
    if (back === undefined) return { ok: false, reason: 'dequeEmpty' };
    // A back that is still above the newcomer outlives it: it leads every window
    // they share, so dropping it would throw away a real answer.
    if (values[back]! > incoming) return { ok: false, reason: 'backIsBigger' };
    return {
      ok: true,
      kind: 'pop',
      index: back,
      value: values[back]!,
      state: {
        ...state,
        deque: state.deque.slice(0, -1),
        left: { index: back, reason: 'popped' },
      },
    };
  }

  if (move.kind === 'admit') {
    if (state.phase !== 'admit') return { ok: false, reason: 'alreadyIn' };
    if (popPending(level, state)) return { ok: false, reason: 'popFirst' };
    const deque = [...state.deque, at];
    // Before the window is full nothing can have expired and there is no window
    // to report, so the sweep simply steps on.
    if (at < level.width - 1) {
      return {
        ok: true,
        kind: 'admit',
        index: at,
        value: incoming,
        state: { ...state, deque, at: at + 1, phase: 'admit', left: null },
      };
    }
    return {
      ok: true,
      kind: 'admit',
      index: at,
      value: incoming,
      state: { ...state, deque, phase: 'settle', left: null },
    };
  }

  if (move.kind === 'expire') {
    if (state.phase === 'admit') {
      return { ok: false, reason: popPending(level, state) ? 'popFirst' : 'admitFirst' };
    }
    const front = state.deque[0]!;
    if (front > at - level.width) return { ok: false, reason: 'frontIsFresh' };
    return {
      ok: true,
      kind: 'expire',
      index: front,
      value: values[front]!,
      state: {
        ...state,
        deque: state.deque.slice(1),
        left: { index: front, reason: 'expired' },
      },
    };
  }

  // report: the front is the window's maximum, but only once the window is a
  // real window and holds nothing stale.
  if (at < level.width - 1) return { ok: false, reason: 'windowNotFull' };
  if (state.phase === 'admit') {
    return { ok: false, reason: popPending(level, state) ? 'popFirst' : 'admitFirst' };
  }
  if (expiryPending(level, state)) return { ok: false, reason: 'expireFirst' };
  const front = state.deque[0]!;
  const nextAt = at + 1;
  return {
    ok: true,
    kind: 'report',
    index: front,
    value: values[front]!,
    state: {
      ...state,
      answers: [...state.answers, values[front]!],
      at: nextAt,
      phase: 'admit',
      left: null,
      done: nextAt >= values.length,
    },
  };
}

export interface CanonicalRun {
  actions: number;
  state: GlideState;
}

/** The textbook run: clear the back, admit, expire the stale front, report. */
export function simulateCanonical(level: GlideLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = level.values.length * 4 + 8;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const kind = nextMove(level, state);
    if (!kind) throw new Error(`canonical glide sweep stalled on ${level.id}`);
    const result = applyMove(level, state, { kind });
    if (!result.ok)
      throw new Error(`canonical glide sweep blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical glide sweep did not finish ${level.id}`);
}

/** The answers the sweep must produce, computed the slow honest way. */
export function windowMaxima(level: GlideLevel): number[] {
  const out: number[] = [];
  for (let start = 0; start + level.width <= level.values.length; start += 1) {
    out.push(Math.max(...level.values.slice(start, start + level.width)));
  }
  return out;
}

export const LEVELS: GlideLevel[] = [
  {
    id: 'dq-01',
    title: 'Nothing to drop',
    objective: 'Sweep a falling run — the deque only grows and expires.',
    lesson:
      'Every glider here is slower than the one ahead of it, so no newcomer ever outranks the back and nothing is evicted. The deque fills with the whole window, and the front leaves only when the window slides past it.',
    values: [9, 7, 6, 4, 3, 1],
    width: 3,
    par: 13,
  },
  {
    id: 'dq-02',
    title: 'Every newcomer wins',
    objective: 'Sweep a rising run — each arrival clears the queue behind it.',
    lesson:
      'A rising run is the other extreme: each arrival outranks everything already queued, so admitting it empties the deque first. Those evictions are the only ones those indices will ever get, which is why the sweep stays linear.',
    values: [1, 3, 4, 6, 8, 9],
    width: 3,
    par: 15,
  },
  {
    id: 'dq-03',
    title: 'The front slides out',
    objective: 'Let the leader expire and watch a smaller value take the front.',
    lesson:
      'A front seat is lost two ways: a bigger arrival behind it, or the window sliding past it. When the leader expires, the value behind it takes over — and it was worth keeping precisely because it was still inside the window.',
    values: [8, 2, 5, 3, 4, 1, 6],
    width: 3,
    par: 18,
  },
  {
    id: 'dq-04',
    title: 'Ties are not free',
    objective: 'Evict equals as well as smalls, and see why the choice is safe.',
    lesson:
      'The back goes when it is smaller than OR EQUAL TO the arrival, so two equal values never both survive. Either of them would answer the same windows with the same number, but the code still has to pick one rule and hold it.',
    values: [5, 5, 3, 5, 2, 6, 6, 1],
    width: 3,
    par: 20,
  },
  {
    id: 'dq-05',
    title: 'The long glide',
    objective: 'Run the full sweep — pops, admissions, expiries, reports.',
    lesson:
      'Every index is admitted exactly once and leaves at most once, so the sweep costs a constant amount of work per value. That is the whole trick: each window looks like it needs its own scan, and not one of them gets one.',
    values: [3, 9, 5, 8, 2, 7, 6, 10, 1, 4],
    width: 4,
    par: 25,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
