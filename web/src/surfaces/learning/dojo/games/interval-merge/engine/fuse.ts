/**
 * Pure interval-sweep engine for the Fuse Line dojo game.
 * A row of closed integer intervals is swept once, left to right, holding one
 * open interval: the next bar either stretches the open one (extend) or the
 * open one is stamped to the tray and the next bar takes its place (emit).
 * Three problems run that same loop with three laws:
 *  - merge: sort by start, then extend while `next.start <= open.end`.
 *  - coverage: the same sweep, but touching integer ranges fuse too
 *    (`next.start <= open.end + 1`) and every closed group adds `end - start + 1`.
 *  - insert: the row is already sorted and disjoint; the open interval is the
 *    NEW one, bars before it are copied through, overlappers are absorbed into
 *    it (both bounds), and once it is stamped the rest is copied through.
 */

export type FuseMode = 'merge' | 'coverage' | 'insert';

type FusePhase = 'sort' | 'sweep' | 'done';

/**
 * What the sweep actually did with a row bar, recorded as the move is applied.
 * Guessing this back from the board is not possible — a bar that merely became
 * the open one looks exactly like one that fused, and an absorbed bar can share
 * its bounds with a stamped one — so the fate is written down here instead.
 */
export type FuseFate = 'opened' | 'fused' | 'absorbed' | 'copied';

export interface FuseInterval {
  start: number;
  end: number;
}

export interface FuseLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  mode: FuseMode;
  /** The intervals as handed over, in the order the board shows them. */
  intervals: FuseInterval[];
  /**
   * True when the row already reads low-to-high by start, so the sweep begins
   * at once; false hands the player a jumbled row to sort first. Insert rows
   * are always sorted (and disjoint) — that is the problem's own precondition.
   */
  sorted: boolean;
  /** Insert mode only: the new interval the sweep carries through the row. */
  fresh?: FuseInterval | undefined;
  par: number;
}

export interface FuseState {
  phase: FusePhase;
  /** Sort: the interval indices placed so far, earliest start first. */
  placed: readonly number[];
  /** Sweep: interval indices in sweep order (the placed order, or identity). */
  row: readonly number[];
  /** Sweep: position in `row` of the next interval to consume. */
  cursor: number;
  /** Sweep: what became of each consumed bar, indexed by its position in `row`. */
  fates: readonly FuseFate[];
  /** The open interval — the one not stamped yet — or null once it is stamped. */
  current: FuseInterval | null;
  /** Insert: whether the new interval has been stamped to the tray. */
  stamped: boolean;
  tray: readonly FuseInterval[];
  /** Coverage: a group was just stamped and its length is not tallied yet. */
  owed: boolean;
  /** Coverage: the running count of covered integers. */
  total: number;
  done: boolean;
}

export type FuseMove =
  | { kind: 'place'; index: number }
  | { kind: 'extend' }
  | { kind: 'emit' }
  | { kind: 'copy' }
  | { kind: 'sum' };

type FuseMoveError =
  | 'done'
  | 'notSorting'
  | 'noSuchBar'
  | 'alreadyPlaced'
  | 'notEarliest'
  | 'sorting'
  | 'owed'
  | 'gap'
  | 'overlap'
  | 'rowEmpty'
  | 'notCoverage'
  | 'nothingOwed'
  | 'notInsert'
  | 'beforeFresh'
  | 'afterFresh'
  | 'overlapsFresh'
  | 'freshStamped';

export type FuseMoveResult =
  | {
      ok: true;
      state: FuseState;
      kind: FuseMove['kind'];
      /** Extend: the bar that was folded into the open interval. */
      absorbed?: FuseInterval;
      /** Emit / copy: the interval that landed on the tray. */
      stamped?: FuseInterval;
      /** Sum: the length just added to the total. */
      added?: number;
    }
  | {
      ok: false;
      reason: FuseMoveError;
      /** The start (or value) the refused key was judged on. */
      value?: number;
      /** What it was judged against — the open end, or the earliest start. */
      other?: number;
    };

/** How far past the open end a bar may begin and still fuse: 1 for integer coverage, else 0. */
export function reachOf(mode: FuseMode): number {
  return mode === 'coverage' ? 1 : 0;
}

export function overlaps(a: FuseInterval, b: FuseInterval): boolean {
  return a.start <= b.end && b.start <= a.end;
}

/** Whether `next` fuses onto an open interval under this mode's law. */
export function fuses(mode: FuseMode, open: FuseInterval, next: FuseInterval): boolean {
  return next.start <= open.end + reachOf(mode);
}

export function isStartSorted(intervals: readonly FuseInterval[]): boolean {
  return intervals.every((iv, index) => index === 0 || intervals[index - 1]!.start <= iv.start);
}

/** Indices of the row in sweep order: by start, ties in row order. */
export function sweepOrder(intervals: readonly FuseInterval[]): number[] {
  return intervals
    .map((iv, index) => ({ iv, index }))
    .sort((a, b) => a.iv.start - b.iv.start || a.index - b.index)
    .map((entry) => entry.index);
}

export function spanLength(iv: FuseInterval): number {
  return iv.end - iv.start + 1;
}

/** The textbook merge, written without the engine, so the engine can be checked against it. */
export function referenceMerge(intervals: readonly FuseInterval[], mode: FuseMode): FuseInterval[] {
  const sorted = sweepOrder(intervals).map((index) => intervals[index]!);
  const out: FuseInterval[] = [];
  for (const iv of sorted) {
    const last = out[out.length - 1];
    if (last && fuses(mode, last, iv)) {
      last.end = Math.max(last.end, iv.end);
    } else {
      out.push({ ...iv });
    }
  }
  return out;
}

/** The textbook three-segment insert, written without the engine. */
export function referenceInsert(
  intervals: readonly FuseInterval[],
  fresh: FuseInterval,
): FuseInterval[] {
  const out: FuseInterval[] = [];
  let x = { ...fresh };
  let index = 0;
  while (index < intervals.length && intervals[index]!.end < x.start) {
    out.push({ ...intervals[index]! });
    index += 1;
  }
  while (index < intervals.length && intervals[index]!.start <= x.end) {
    x = {
      start: Math.min(x.start, intervals[index]!.start),
      end: Math.max(x.end, intervals[index]!.end),
    };
    index += 1;
  }
  out.push(x);
  while (index < intervals.length) {
    out.push({ ...intervals[index]! });
    index += 1;
  }
  return out;
}

/** What the tray must hold when this level is settled. */
export function referenceTray(level: FuseLevel): FuseInterval[] {
  if (level.mode === 'insert') return referenceInsert(level.intervals, level.fresh!);
  return referenceMerge(level.intervals, level.mode);
}

/** Coverage: how many integers the tray covers. */
export function coverageTotal(tray: readonly FuseInterval[]): number {
  return tray.reduce((sum, iv) => sum + spanLength(iv), 0);
}

export function createState(level: FuseLevel): FuseState {
  const identity = level.intervals.map((_, index) => index);
  if (level.mode === 'insert') {
    return {
      phase: 'sweep',
      placed: identity,
      row: identity,
      cursor: 0,
      fates: [],
      current: { ...level.fresh! },
      stamped: false,
      tray: [],
      owed: false,
      total: 0,
      done: false,
    };
  }
  if (level.sorted) {
    return {
      phase: 'sweep',
      placed: identity,
      row: identity,
      cursor: 1,
      fates: ['opened'],
      current: { ...level.intervals[0]! },
      stamped: false,
      tray: [],
      owed: false,
      total: 0,
      done: false,
    };
  }
  return {
    phase: 'sort',
    placed: [],
    row: [],
    cursor: 0,
    fates: [],
    current: null,
    stamped: false,
    tray: [],
    owed: false,
    total: 0,
    done: false,
  };
}

export function isComplete(state: FuseState): boolean {
  return state.done;
}

/** The next bar the sweep will judge, or null once the row is consumed. */
export function nextInterval(level: FuseLevel, state: FuseState): FuseInterval | null {
  if (state.phase !== 'sweep') return null;
  const index = state.row[state.cursor];
  return index === undefined ? null : level.intervals[index]!;
}

/** Sort: the earliest start among the intervals not placed yet, or null. */
export function earliestUnplaced(level: FuseLevel, state: FuseState): number | null {
  let best: number | null = null;
  level.intervals.forEach((iv, index) => {
    if (state.placed.includes(index)) return;
    if (best === null || iv.start < best) best = iv.start;
  });
  return best;
}

function settle(state: FuseState): FuseState {
  return { ...state, phase: 'done', done: true };
}

export function applyMove(level: FuseLevel, state: FuseState, move: FuseMove): FuseMoveResult {
  if (state.done) return { ok: false, reason: 'done' };

  if (move.kind === 'place') {
    if (state.phase !== 'sort') return { ok: false, reason: 'notSorting' };
    const iv = level.intervals[move.index];
    // A digit past the end of the row is not a placed bar — it is no bar at all,
    // and saying "already placed" of it would be false.
    if (iv === undefined) {
      return {
        ok: false,
        reason: 'noSuchBar',
        value: move.index + 1,
        other: level.intervals.length,
      };
    }
    if (state.placed.includes(move.index)) {
      return { ok: false, reason: 'alreadyPlaced', value: move.index + 1 };
    }
    const earliest = earliestUnplaced(level, state)!;
    if (iv.start !== earliest) {
      return { ok: false, reason: 'notEarliest', value: iv.start, other: earliest };
    }
    const placed = [...state.placed, move.index];
    if (placed.length < level.intervals.length) {
      return { ok: true, kind: move.kind, state: { ...state, placed } };
    }
    return {
      ok: true,
      kind: move.kind,
      state: {
        ...state,
        phase: 'sweep',
        placed,
        row: placed,
        cursor: 1,
        fates: ['opened'],
        current: { ...level.intervals[placed[0]!]! },
      },
    };
  }

  if (state.phase === 'sort') return { ok: false, reason: 'sorting' };
  const next = nextInterval(level, state);

  if (level.mode === 'insert') {
    const fresh = state.current;
    if (move.kind === 'sum') return { ok: false, reason: 'notCoverage' };

    if (move.kind === 'copy') {
      if (next === null) return { ok: false, reason: 'rowEmpty' };
      if (fresh !== null) {
        if (overlaps(next, fresh)) {
          return { ok: false, reason: 'overlapsFresh', value: next.start, other: fresh.end };
        }
        if (next.start > fresh.end) {
          return { ok: false, reason: 'afterFresh', value: next.start, other: fresh.end };
        }
      }
      const cursor = state.cursor + 1;
      const tray = [...state.tray, { ...next }];
      const moved = { ...state, cursor, tray, fates: [...state.fates, 'copied' as const] };
      return {
        ok: true,
        kind: move.kind,
        stamped: next,
        state: cursor === state.row.length && state.stamped ? settle(moved) : moved,
      };
    }

    if (fresh === null) return { ok: false, reason: 'freshStamped' };

    if (move.kind === 'extend') {
      if (next === null) return { ok: false, reason: 'rowEmpty' };
      if (next.end < fresh.start) {
        return { ok: false, reason: 'beforeFresh', value: next.end, other: fresh.start };
      }
      if (next.start > fresh.end) {
        return { ok: false, reason: 'gap', value: next.start, other: fresh.end };
      }
      const current = {
        start: Math.min(fresh.start, next.start),
        end: Math.max(fresh.end, next.end),
      };
      return {
        ok: true,
        kind: move.kind,
        absorbed: next,
        state: {
          ...state,
          cursor: state.cursor + 1,
          fates: [...state.fates, 'absorbed' as const],
          current,
        },
      };
    }

    // emit: stamp the new interval, only once every overlapper is inside it.
    if (next !== null && next.end < fresh.start) {
      return { ok: false, reason: 'beforeFresh', value: next.end, other: fresh.start };
    }
    if (next !== null && overlaps(next, fresh)) {
      return { ok: false, reason: 'overlap', value: next.start, other: fresh.end };
    }
    const stampedState = {
      ...state,
      current: null,
      stamped: true,
      tray: [...state.tray, { ...fresh }],
    };
    return {
      ok: true,
      kind: move.kind,
      stamped: fresh,
      state: next === null ? settle(stampedState) : stampedState,
    };
  }

  // merge / coverage sweep.
  if (move.kind === 'copy') return { ok: false, reason: 'notInsert' };

  if (move.kind === 'sum') {
    if (level.mode !== 'coverage') return { ok: false, reason: 'notCoverage' };
    if (!state.owed) return { ok: false, reason: 'nothingOwed' };
    const last = state.tray[state.tray.length - 1]!;
    const added = spanLength(last);
    const tallied = { ...state, owed: false, total: state.total + added };
    return {
      ok: true,
      kind: move.kind,
      added,
      state: state.current === null ? settle(tallied) : tallied,
    };
  }

  if (state.owed) return { ok: false, reason: 'owed' };
  const open = state.current!;

  if (move.kind === 'extend') {
    if (next === null) return { ok: false, reason: 'rowEmpty' };
    if (!fuses(level.mode, open, next)) {
      return { ok: false, reason: 'gap', value: next.start, other: open.end };
    }
    return {
      ok: true,
      kind: move.kind,
      absorbed: next,
      state: {
        ...state,
        cursor: state.cursor + 1,
        fates: [...state.fates, 'fused' as const],
        current: { start: open.start, end: Math.max(open.end, next.end) },
      },
    };
  }

  // emit
  if (next !== null && fuses(level.mode, open, next)) {
    return { ok: false, reason: 'overlap', value: next.start, other: open.end };
  }
  const tray = [...state.tray, { ...open }];
  const owed = level.mode === 'coverage';
  const advanced: FuseState = {
    ...state,
    tray,
    owed,
    cursor: next === null ? state.cursor : state.cursor + 1,
    fates: next === null ? state.fates : [...state.fates, 'opened' as const],
    current: next === null ? null : { ...next },
  };
  return {
    ok: true,
    kind: move.kind,
    stamped: open,
    state: next === null && !owed ? settle(advanced) : advanced,
  };
}

/** The one move the algorithm makes from this position, or null once settled. */
export function canonicalMove(level: FuseLevel, state: FuseState): FuseMove | null {
  if (state.done) return null;
  if (state.phase === 'sort') {
    const earliest = earliestUnplaced(level, state);
    const index = level.intervals.findIndex(
      (iv, at) => !state.placed.includes(at) && iv.start === earliest,
    );
    return { kind: 'place', index };
  }
  const next = nextInterval(level, state);
  if (level.mode === 'insert') {
    const fresh = state.current;
    if (fresh === null) return { kind: 'copy' };
    if (next !== null && next.end < fresh.start) return { kind: 'copy' };
    if (next !== null && overlaps(next, fresh)) return { kind: 'extend' };
    return { kind: 'emit' };
  }
  if (state.owed) return { kind: 'sum' };
  if (next !== null && fuses(level.mode, state.current!, next)) return { kind: 'extend' };
  return { kind: 'emit' };
}

export interface CanonicalRun {
  actions: number;
  state: FuseState;
}

/** The textbook sweep: sort if the row is jumbled, then one forced key per bar. */
export function simulateCanonical(level: FuseLevel): CanonicalRun {
  if (level.mode === 'insert' && level.fresh === undefined) {
    throw new Error(`insert level ${level.id} has no fresh interval`);
  }
  if (level.mode !== 'insert' && level.intervals.length === 0) {
    throw new Error(`level ${level.id} has no intervals to sweep`);
  }
  let state = createState(level);
  let actions = 0;
  const limit = level.intervals.length * 4 + 4;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const move = canonicalMove(level, state);
    if (move === null) break;
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`canonical fuse run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical fuse run did not finish ${level.id}`);
}

const iv = (start: number, end: number): FuseInterval => ({ start, end });

export const LEVELS: FuseLevel[] = [
  {
    id: 'fu-01',
    title: 'Extend or emit',
    objective: 'Sweep a row already sorted by start: stretch the open bar or stamp it.',
    lesson:
      'Once intervals are sorted by start, merging is one question per bar: does the next one begin at or inside the open end? If so the open end becomes the larger end; if not, the open interval is finished and goes to the tray.',
    mode: 'merge',
    intervals: [iv(1, 3), iv(2, 6), iv(8, 10), iv(15, 18)],
    sorted: true,
    par: 4,
  },
  {
    id: 'fu-02',
    title: 'Sort by start',
    objective: 'Place the bars earliest start first, then run the same sweep.',
    lesson:
      'The sweep only works on a row sorted by start — that is the step people skip. Unsorted, a bar that belongs inside an earlier group can arrive after that group was stamped, and the tray ends up with overlaps in it.',
    mode: 'merge',
    intervals: [iv(8, 10), iv(1, 3), iv(15, 18), iv(2, 6)],
    sorted: false,
    par: 8,
  },
  {
    id: 'fu-03',
    title: 'The max rule',
    objective: 'Sort, then sweep a row where one bar sits entirely inside the open one.',
    lesson:
      'Extending means end = max(open end, next end), not end = next end. A bar that starts inside the open one may also finish inside it, and copying its shorter end would shrink a group you have already committed to.',
    mode: 'merge',
    intervals: [iv(9, 12), iv(2, 3), iv(1, 4), iv(10, 11), iv(4, 7)],
    sorted: false,
    par: 10,
  },
  {
    id: 'fu-04',
    title: 'Count the coverage',
    objective: 'Integer ranges: fuse bars that touch at end + 1, and tally each closed group.',
    lesson:
      'On integer ranges [3,5] and [6,8] cover 3..8 with no hole, so the fuse test becomes next start <= open end + 1. Each group stamped adds end - start + 1 to the count, and adding as you go is what keeps the pass single.',
    mode: 'coverage',
    intervals: [iv(7, 9), iv(1, 2), iv(3, 5), iv(12, 12), iv(10, 10)],
    sorted: false,
    par: 13,
  },
  {
    id: 'fu-05',
    title: 'Three segments',
    objective: 'Carry a new interval through a sorted, disjoint row: copy, absorb, stamp, copy.',
    lesson:
      'Inserting into a sorted disjoint row needs no sort: everything that ends before the new interval is copied through, every overlapper widens it on both sides, then it is stamped and the rest is copied through. One pass, three segments.',
    mode: 'insert',
    intervals: [iv(1, 2), iv(3, 5), iv(6, 7), iv(8, 10), iv(12, 16), iv(18, 20), iv(22, 25)],
    sorted: true,
    fresh: iv(4, 13),
    par: 8,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
