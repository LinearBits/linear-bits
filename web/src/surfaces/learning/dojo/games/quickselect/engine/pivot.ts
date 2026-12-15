/**
 * Pure quickselect engine for the Pivot Yard dojo game.
 * One wagon is the marker, every other wagon in the window is shunted to the
 * short end or left on the long end, and the marker then rolls into the slot the
 * short end ended at — its true sorted slot, forever. Reading that slot against
 * the rank you want kills one whole end of the yard, which is the entire reason
 * quickselect is linear on average while sorting is not.
 */

export interface PivotLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** Wagon lengths standing in the yard, all distinct. */
  values: number[];
  /**
   * The 1-based rank the search wants, counted up from the short end: the k-th
   * shortest wagon, which is the same wagon as the (values.length − k + 1)-th
   * longest. Copy that names a rank has to say which end it counts from,
   * because half the problems that route here ask for a k-th LARGEST.
   */
  k: number;
  par: number;
}

type PivotPhase = 'scan' | 'choose' | 'done';

export interface PivotState {
  values: readonly number[];
  /** The live window [lo, hi]; everything outside it is already decided. */
  lo: number;
  hi: number;
  /** Where the short end stops — the slot the next short wagon is shunted into. */
  boundary: number;
  /** The wagon being compared against the marker. */
  scan: number;
  phase: PivotPhase;
  /** Slot the marker rolled into, while the side is still unchosen. */
  pivotIndex: number | null;
  /** Slots already holding the wagon that belongs there in a sorted yard. */
  settled: readonly number[];
  /** Markers parked so far — one per completed partition. */
  partitions: number;
}

export type PivotMove =
  | { kind: 'small' }
  | { kind: 'keep' }
  | { kind: 'place' }
  | { kind: 'settle' }
  | { kind: 'left' }
  | { kind: 'right' };

type PivotMoveError =
  | 'done'
  | 'notScanning'
  | 'notChoosing'
  | 'atMarker'
  | 'notShorter'
  | 'notLonger'
  | 'notAtMarker'
  | 'deadSide'
  | 'notTheRank';

export type PivotMoveResult =
  | { ok: true; state: PivotState; kind: PivotMove['kind'] }
  | {
      ok: false;
      reason: PivotMoveError;
      /** The wagon under the scan cursor, when the rejection is about it. */
      value?: number;
      /** The marker's length, when the rejection is a comparison. */
      pivot?: number;
      /** 1-based rank the marker parked on, when the rejection is about sides. */
      rank?: number;
    };

/** The marker's length while a partition is running; null once it is parked. */
export function pivotValue(state: PivotState): number | null {
  return state.phase === 'scan' ? (state.values[state.hi] ?? null) : null;
}

/** The wagon the scan cursor stands on, or null once the side is the question. */
export function scannedValue(state: PivotState): number | null {
  return state.phase === 'scan' ? (state.values[state.scan] ?? null) : null;
}

export function isComplete(state: PivotState): boolean {
  return state.phase === 'done';
}

/** The wagon the search is actually after, for the intro and complete copy. */
export function answerValue(level: PivotLevel): number {
  return [...level.values].sort((a, b) => a - b)[level.k - 1]!;
}

/** "1st", "2nd", "3rd", "4th" — for copy that names a rank in words. */
export function ordinal(n: number): string {
  const teens = Math.abs(n) % 100;
  if (teens >= 11 && teens <= 13) return `${n}th`;
  const ones = Math.abs(n) % 10;
  return `${n}${ones === 1 ? 'st' : ones === 2 ? 'nd' : ones === 3 ? 'rd' : 'th'}`;
}

/**
 * Rank k counted from the long end instead: rank 6 of 7 is the 2nd longest
 * wagon. The two problems this game is routed to both ask for a k-th LARGEST,
 * so every surface that names a rank names this alongside it.
 */
export function rankFromLongEnd(level: Pick<PivotLevel, 'values' | 'k'>): number {
  return level.values.length - level.k + 1;
}

/**
 * How a rank reads out loud, from both ends at once — "the 7th shortest wagon,
 * which is the 2nd longest". Every surface that names a rank uses this, so a
 * problem asking for a k-th largest can always be lined up against the board.
 */
export function rankPhrase(level: Pick<PivotLevel, 'values' | 'k'>): string {
  const fromLong = rankFromLongEnd(level);
  const short = level.k === 1 ? 'the shortest wagon' : `the ${ordinal(level.k)} shortest wagon`;
  const long = fromLong === 1 ? 'the longest' : `the ${ordinal(fromLong)} longest`;
  return `${short}, which is ${long}`;
}

function startWindow(state: PivotState, lo: number, hi: number): PivotState {
  return { ...state, lo, hi, boundary: lo, scan: lo, phase: 'scan', pivotIndex: null };
}

export function createState(level: PivotLevel): PivotState {
  return {
    values: [...level.values],
    lo: 0,
    hi: level.values.length - 1,
    boundary: 0,
    scan: 0,
    phase: 'scan',
    pivotIndex: null,
    settled: [],
    partitions: 0,
  };
}

export function applyMove(level: PivotLevel, state: PivotState, move: PivotMove): PivotMoveResult {
  if (state.phase === 'done') return { ok: false, reason: 'done' };
  const want = level.k - 1;

  if (move.kind === 'small' || move.kind === 'keep' || move.kind === 'place') {
    if (state.phase !== 'scan') {
      return { ok: false, reason: 'notScanning', rank: (state.pivotIndex ?? 0) + 1 };
    }
    const pivot = state.values[state.hi]!;

    if (move.kind === 'place') {
      if (state.scan !== state.hi) {
        return { ok: false, reason: 'notAtMarker', value: state.values[state.scan]!, pivot };
      }
      // The short end stops at `boundary`, so that is the marker's true slot.
      const values = [...state.values];
      values[state.boundary] = pivot;
      values[state.hi] = state.values[state.boundary]!;
      return {
        ok: true,
        kind: 'place',
        state: {
          ...state,
          values,
          phase: 'choose',
          pivotIndex: state.boundary,
          settled: [...state.settled, state.boundary],
          partitions: state.partitions + 1,
        },
      };
    }

    if (state.scan === state.hi) return { ok: false, reason: 'atMarker', pivot };
    const value = state.values[state.scan]!;

    if (move.kind === 'small') {
      if (value > pivot) return { ok: false, reason: 'notShorter', value, pivot };
      const values = [...state.values];
      values[state.boundary] = value;
      values[state.scan] = state.values[state.boundary]!;
      return {
        ok: true,
        kind: 'small',
        state: { ...state, values, boundary: state.boundary + 1, scan: state.scan + 1 },
      };
    }

    if (value < pivot) return { ok: false, reason: 'notLonger', value, pivot };
    return { ok: true, kind: 'keep', state: { ...state, scan: state.scan + 1 } };
  }

  if (state.phase !== 'choose') {
    return { ok: false, reason: 'notChoosing', pivot: state.values[state.hi]! };
  }
  const at = state.pivotIndex!;

  if (move.kind === 'settle') {
    if (at !== want) return { ok: false, reason: 'notTheRank', rank: at + 1 };
    return { ok: true, kind: 'settle', state: { ...state, phase: 'done' } };
  }
  if (move.kind === 'left') {
    if (want >= at) return { ok: false, reason: 'deadSide', rank: at + 1 };
    return { ok: true, kind: 'left', state: startWindow(state, state.lo, at - 1) };
  }
  if (want <= at) return { ok: false, reason: 'deadSide', rank: at + 1 };
  return { ok: true, kind: 'right', state: startWindow(state, at + 1, state.hi) };
}

/** Which end the walk took after each parked marker. */
export type PivotSide = 'settle' | 'left' | 'right';

export interface CanonicalRun {
  actions: number;
  state: PivotState;
  sides: readonly PivotSide[];
}

/**
 * The one move the textbook run makes from here, or null once the level is over.
 * It is always legal: `place` only at the marker, `small`/`keep` only on the
 * comparison the wagon actually supports, and in the choose phase the single end
 * that can still hold rank k — `settle` when the marker is already standing on
 * it. The touch pad highlights the key this returns, so the accented key is
 * never a key the engine would reject, and `simulateCanonical` walks the very
 * same function, so the highlight can never drift from par.
 */
export function canonicalMove(level: PivotLevel, state: PivotState): PivotMove | null {
  if (isComplete(state)) return null;
  const want = level.k - 1;
  if (state.phase === 'scan') {
    if (state.scan === state.hi) return { kind: 'place' };
    return state.values[state.scan]! < state.values[state.hi]!
      ? { kind: 'small' }
      : { kind: 'keep' };
  }
  const at = state.pivotIndex ?? 0;
  return { kind: want === at ? 'settle' : want < at ? 'left' : 'right' };
}

/**
 * The textbook run: compare every wagon in the window against the marker, park
 * the marker, then walk into the one end that can still hold rank k. Its action
 * count is the level's par.
 */
export function simulateCanonical(level: PivotLevel): CanonicalRun {
  const size = level.values.length;
  if (!Number.isInteger(level.k) || level.k < 1 || level.k > size) {
    throw new Error(`pivot level ${level.id} wants rank ${level.k} in a yard of ${size}`);
  }
  let state = createState(level);
  const sides: PivotSide[] = [];
  let actions = 0;
  const limit = size * size + 16;
  for (let guard = 0; guard <= limit; guard += 1) {
    const move = canonicalMove(level, state);
    if (!move) return { actions, state, sides };
    if (move.kind === 'settle' || move.kind === 'left' || move.kind === 'right') {
      sides.push(move.kind);
    }
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`canonical pivot run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical pivot run did not finish ${level.id}`);
}

export const LEVELS: PivotLevel[] = [
  {
    id: 'qs-01',
    title: 'The lucky marker',
    objective: 'Partition the yard once — the marker parks on the rank you want.',
    lesson:
      'Partitioning around one wagon puts exactly that wagon where a fully sorted yard would put it, and nothing else has to be sorted for that to be true. Read its slot, and you have read a rank.',
    values: [4, 9, 2, 7, 1, 8, 5],
    k: 4,
    par: 8,
  },
  {
    id: 'qs-02',
    title: 'Walk the short end',
    objective: 'The marker parks above the rank you want — walk into the short end.',
    lesson:
      'The marker parked at rank 5 and you want rank 2, so every wagon past it is already too long to be the answer. Throwing that whole end away costs one keystroke and never has to be undone.',
    values: [3, 8, 1, 5, 2, 6],
    k: 2,
    par: 12,
  },
  {
    id: 'qs-03',
    title: 'Walk the long end',
    objective: 'The marker parks below the rank you want — walk into the long end.',
    lesson:
      'A marker at rank 2 when you want rank 5 rules out the short end instead: those wagons are already too short. The comparison that picks the end is the same one either way — landed rank against wanted rank.',
    values: [7, 2, 9, 5, 8, 6, 3],
    k: 5,
    par: 14,
  },
  {
    id: 'qs-04',
    title: 'Two descents',
    objective: 'Park three markers, each time on a shorter stretch of yard.',
    lesson:
      'Each descent parks a marker and deletes a whole end, so the second walk is over a stretch of yard, not the whole thing. Sorting would have priced every wagon; this prices only the ones still in play.',
    values: [5, 12, 3, 9, 1, 7, 11, 6],
    k: 5,
    par: 16,
  },
  {
    id: 'qs-05',
    title: 'The long yard',
    objective: 'Ten wagons, one rank — three descents before the marker lands on it.',
    lesson:
      'A longer yard does not mean proportionally more work: a marker that lands near the middle leaves only about half the yard able to hold the answer, and halving what is left each time is why quickselect is linear on average while a full sort never is. Taking the last wagon as the marker does not guarantee that split — it is what a typical marker buys you, not a promise this yard makes.',
    values: [14, 3, 21, 8, 17, 5, 12, 19, 2, 10],
    k: 6,
    par: 22,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
