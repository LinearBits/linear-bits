/**
 * Pure meet-in-the-middle engine for the Halfway House dojo game.
 * Two survey teams split the valley down the middle. One team walks every
 * subset of its own half by hand — 2^(n/2) instead of 2^n — the other hands
 * over its sums unsorted, and the join only becomes cheap once that second
 * table is sorted and can be binary-searched once per left sum.
 */

type HalvesPhase = 'enumerate' | 'sort' | 'match' | 'done';

export type HalvesDecision = 'take' | 'skip';

interface HalvesPair {
  /** The left team's subset sum. */
  left: number;
  /** The right table entry that completed it. */
  right: number;
}

/** A node the walk has half-walked: this prefix still owes that branch. */
interface HalvesPending {
  /** The trail to stand back on when the branch is finally walked. */
  path: readonly HalvesDecision[];
  /** The decision that prefix has not tried yet. */
  decision: HalvesDecision;
}

export interface HalvesLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** Readings down the valley: the first half is the left team's, the rest the right team's. */
  items: number[];
  target: number;
  /** How far this level runs: 1 enumerate, 2 also sort, 3 also match. */
  phases: 1 | 2 | 3;
  /** The right team's distinct subset sums, in the jumbled order they were handed over. */
  rightSums: number[];
  par: number;
}

export interface HalvesState {
  phase: HalvesPhase;
  /** Enumerate: the take/skip trail the left team is standing on. */
  path: readonly HalvesDecision[];
  /**
   * Enumerate: this node's other branch is already walked, so this is the only
   * decision left here — null while both branches are still open.
   */
  forced: HalvesDecision | null;
  /**
   * Enumerate: the frontier of branches the walk still owes, deepest last. The
   * left half is only enumerated once this is empty, so no key can drop a
   * subtree of subsets and end the phase early.
   */
  pending: readonly HalvesPending[];
  /** Enumerate: every closed left subset, in the order the walk logged them. */
  leftSums: readonly number[];
  /** The right table as it currently stands. */
  table: readonly number[];
  /** Sort: which adjacent pair the cursor straddles. */
  cursor: number;
  /** Match: the left sums still to be looked up, duplicates folded away. */
  queries: readonly number[];
  searchAt: number;
  /** Match: the live window [lo, hi) on the sorted table. */
  lo: number;
  hi: number;
  /** Match: the slot the last dial landed on, or null before this probe is dialled. */
  probe: number | null;
  pairs: readonly HalvesPair[];
  done: boolean;
}

export type HalvesMove =
  | { kind: 'take' }
  | { kind: 'skip' }
  | { kind: 'swap' }
  | { kind: 'next' }
  | { kind: 'dial' }
  | { kind: 'lower' }
  | { kind: 'upper' };

type HalvesMoveError =
  | 'done'
  | 'notEnumerating'
  | 'takeTried'
  | 'skipTried'
  | 'notSorting'
  | 'pairInOrder'
  | 'notMatching'
  | 'alreadyDialled'
  | 'noProbe'
  | 'probeTooLow'
  | 'probeTooHigh'
  | 'exactHit';

export type HalvesMoveResult =
  | {
      ok: true;
      state: HalvesState;
      kind: HalvesMove['kind'];
      /** Enumerate: the subset sum this key closed, if it closed one. */
      logged?: number;
      /** Match: this key recorded a pair that reaches the target. */
      matched?: boolean;
    }
  | {
      ok: false;
      reason: HalvesMoveError;
      /** The number the current search is hunting for. */
      wanted?: number;
      /** What the cursor or probe is actually standing on. */
      value?: number;
      /** The other side of the pair the cursor straddles. */
      other?: number;
    };

export function leftHalf(level: HalvesLevel): number[] {
  return level.items.slice(0, level.items.length >> 1);
}

export function rightHalf(level: HalvesLevel): number[] {
  return level.items.slice(level.items.length >> 1);
}

/** Every subset sum of a half, in the depth-first order the walk closes them. */
export function subsetSums(items: readonly number[]): number[] {
  const out: number[] = [];
  const walk = (index: number, total: number): void => {
    if (index === items.length) {
      out.push(total);
      return;
    }
    walk(index + 1, total + items[index]!);
    walk(index + 1, total);
  };
  walk(0, 0);
  return out;
}

/**
 * What the right team is holding once duplicate sums are folded away: the same
 * value twice answers the same question twice, so the table keeps it once.
 */
export function rightTable(level: HalvesLevel): number[] {
  return [...new Set(subsetSums(rightHalf(level)))].sort((a, b) => a - b);
}

function uniqueInOrder(values: readonly number[]): number[] {
  const seen = new Set<number>();
  const out: number[] = [];
  for (const value of values) {
    if (seen.has(value)) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
}

export function isSorted(values: readonly number[]): boolean {
  return values.every((value, index) => index === 0 || values[index - 1]! <= value);
}

function otherBranch(decision: HalvesDecision): HalvesDecision {
  return decision === 'take' ? 'skip' : 'take';
}

export function createState(level: HalvesLevel): HalvesState {
  return {
    phase: 'enumerate',
    path: [],
    forced: null,
    pending: [],
    leftSums: [],
    table: [...level.rightSums],
    cursor: 0,
    queries: [],
    searchAt: 0,
    lo: 0,
    hi: 0,
    probe: null,
    pairs: [],
    done: false,
  };
}

export function isComplete(state: HalvesState): boolean {
  return state.done;
}

/** The value the current search is hunting for, or null outside the match phase. */
export function wantedFor(level: HalvesLevel, state: HalvesState): number | null {
  if (state.phase !== 'match') return null;
  const query = state.queries[state.searchAt];
  return query === undefined ? null : level.target - query;
}

function enterMatch(level: HalvesLevel, state: HalvesState): HalvesState {
  if (level.phases < 3) return { ...state, phase: 'done', probe: null, done: true };
  const queries = uniqueInOrder(state.leftSums);
  return {
    ...state,
    phase: 'match',
    queries,
    searchAt: 0,
    lo: 0,
    hi: state.table.length,
    probe: null,
  };
}

function enterSort(level: HalvesLevel, state: HalvesState): HalvesState {
  if (level.phases < 2) return { ...state, phase: 'done', done: true };
  // A one-entry table has no adjacent pair to compare, so there is nothing to
  // bubble: hand it straight to the search.
  if (state.table.length < 2) return enterMatch(level, { ...state, cursor: 0 });
  return { ...state, phase: 'sort', cursor: 0 };
}

function nextSearch(state: HalvesState): HalvesState {
  const searchAt = state.searchAt + 1;
  if (searchAt >= state.queries.length) {
    return { ...state, phase: 'done', searchAt, probe: null, done: true };
  }
  return { ...state, searchAt, lo: 0, hi: state.table.length, probe: null };
}

export function applyMove(
  level: HalvesLevel,
  state: HalvesState,
  move: HalvesMove,
): HalvesMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const left = leftHalf(level);

  if (move.kind === 'take' || move.kind === 'skip') {
    if (state.phase !== 'enumerate') return { ok: false, reason: 'notEnumerating' };
    // A node the walk came back to owes exactly one branch. Letting the other
    // key through would walk a subset twice and drop the one still owed.
    if (state.forced !== null && move.kind !== state.forced) {
      return { ok: false, reason: state.forced === 'skip' ? 'takeTried' : 'skipTried' };
    }
    const path: HalvesDecision[] = [...state.path, move.kind];
    // Descending on a free choice leaves this node's other branch unwalked, so
    // that branch goes on the frontier; coming back to a forced one clears it.
    const pending: HalvesPending[] =
      state.forced === null
        ? [...state.pending, { path: state.path, decision: otherBranch(move.kind) }]
        : [...state.pending];
    if (path.length < left.length) {
      return { ok: true, kind: move.kind, state: { ...state, path, forced: null, pending } };
    }
    const sum = path.reduce(
      (total, decision, index) => (decision === 'take' ? total + left[index]! : total),
      0,
    );
    const leftSums = [...state.leftSums, sum];
    // Backtrack to the deepest branch still owed. Only an empty frontier ends
    // the walk, and that happens exactly when all 2^k subsets are logged.
    const owed = pending.pop();
    if (owed === undefined) {
      return {
        ok: true,
        kind: move.kind,
        logged: sum,
        state: enterSort(level, { ...state, path: [], forced: null, pending: [], leftSums }),
      };
    }
    return {
      ok: true,
      kind: move.kind,
      logged: sum,
      state: { ...state, path: owed.path, forced: owed.decision, pending, leftSums },
    };
  }

  if (move.kind === 'swap' || move.kind === 'next') {
    if (state.phase !== 'sort') return { ok: false, reason: 'notSorting' };
    const table = state.table;
    if (move.kind === 'swap') {
      const a = table[state.cursor]!;
      const b = table[state.cursor + 1]!;
      if (a <= b) return { ok: false, reason: 'pairInOrder', value: a, other: b };
      const swapped = [...table];
      swapped[state.cursor] = b;
      swapped[state.cursor + 1] = a;
      return { ok: true, kind: move.kind, state: { ...state, table: swapped } };
    }
    if (state.cursor < table.length - 2) {
      return { ok: true, kind: move.kind, state: { ...state, cursor: state.cursor + 1 } };
    }
    // End of a pass. A pass that leaves the table ordered is the last one.
    if (isSorted(table)) {
      return { ok: true, kind: move.kind, state: enterMatch(level, { ...state, cursor: 0 }) };
    }
    return { ok: true, kind: move.kind, state: { ...state, cursor: 0 } };
  }

  if (state.phase !== 'match') return { ok: false, reason: 'notMatching' };
  const wanted = level.target - state.queries[state.searchAt]!;

  if (move.kind === 'dial') {
    if (state.probe !== null) return { ok: false, reason: 'alreadyDialled' };
    return {
      ok: true,
      kind: move.kind,
      state: { ...state, probe: Math.floor((state.lo + state.hi) / 2) },
    };
  }

  if (state.probe === null) return { ok: false, reason: 'noProbe', wanted };
  const value = state.table[state.probe]!;

  if (move.kind === 'lower') {
    if (value < wanted) return { ok: false, reason: 'probeTooLow', wanted, value };
    if (value === wanted) {
      const pairs = [...state.pairs, { left: state.queries[state.searchAt]!, right: value }];
      return { ok: true, kind: move.kind, matched: true, state: nextSearch({ ...state, pairs }) };
    }
    const narrowed = { ...state, hi: state.probe, probe: null };
    return {
      ok: true,
      kind: move.kind,
      state: narrowed.lo >= narrowed.hi ? nextSearch(narrowed) : narrowed,
    };
  }

  if (value === wanted) return { ok: false, reason: 'exactHit', wanted, value };
  if (value > wanted) return { ok: false, reason: 'probeTooHigh', wanted, value };
  const narrowed = { ...state, lo: state.probe + 1, probe: null };
  return {
    ok: true,
    kind: move.kind,
    state: narrowed.lo >= narrowed.hi ? nextSearch(narrowed) : narrowed,
  };
}

export interface CanonicalRun {
  actions: number;
  state: HalvesState;
}

/**
 * The textbook run: walk the left half depth-first, bubble the handed-over table
 * until one pass leaves it ordered, then binary-search it once per left sum.
 */
export function simulateCanonical(level: HalvesLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const left = leftHalf(level);
  const width = level.rightSums.length;
  const limit =
    2 ** (left.length + 1) + width * width * 2 + 2 ** left.length * (width + 2) * 2 + 32;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    let move: HalvesMove;
    if (state.phase === 'enumerate') {
      move = { kind: state.forced ?? 'take' };
    } else if (state.phase === 'sort') {
      move =
        state.table[state.cursor]! > state.table[state.cursor + 1]!
          ? { kind: 'swap' }
          : { kind: 'next' };
    } else if (state.probe === null) {
      move = { kind: 'dial' };
    } else {
      const wanted = level.target - state.queries[state.searchAt]!;
      move = state.table[state.probe]! < wanted ? { kind: 'upper' } : { kind: 'lower' };
    }
    const result = applyMove(level, state, move);
    if (!result.ok)
      throw new Error(`canonical halves run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical halves run did not finish ${level.id}`);
}

export const LEVELS: HalvesLevel[] = [
  {
    id: 'mm-01',
    title: 'Split the valley',
    objective: 'Walk every subset of the left half, take by take and skip by skip.',
    lesson:
      'Trying all 2^n subsets of the whole valley is hopeless, but 2^(n/2) subsets of one half is a walk you can finish by hand. Splitting the input in two does not shrink the work a little — it square-roots it.',
    items: [3, 5, 2, 7],
    target: 17,
    phases: 1,
    rightSums: [0, 2, 7, 9],
    par: 6,
  },
  {
    id: 'mm-02',
    title: 'Sort one side',
    objective: 'Enumerate your half, then bubble the table the other team handed over.',
    lesson:
      'The other team already has its sums; they arrive in whatever order the walk produced them. Sorting that one table is the step everyone forgets, and it is the only reason the join can be a search instead of a scan.',
    items: [4, 6, 1, 5],
    target: 10,
    phases: 2,
    rightSums: [5, 0, 6, 1],
    par: 15,
  },
  {
    id: 'mm-03',
    title: 'Meet in the middle',
    objective: 'Enumerate, sort, then look up target minus each left sum.',
    lesson:
      'Now the halves meet: every sum on your side asks the sorted table one question — is target minus me in there? Each answer costs a handful of probes, not a pass over the other half.',
    items: [2, 6, 3, 3],
    target: 8,
    phases: 3,
    rightSums: [3, 0, 6],
    par: 25,
  },
  {
    id: 'mm-04',
    title: 'Two pairs on the line',
    objective: 'Run all three phases on a table where more than one pair lands.',
    lesson:
      'A left sum with no partner costs the same few probes as one that hits — the window just empties instead. That flat cost per query is what makes the whole join predictable.',
    items: [2, 5, 3, 4],
    target: 9,
    phases: 3,
    rightSums: [3, 0, 7, 4],
    par: 27,
  },
  {
    id: 'mm-05',
    title: 'The whole survey',
    objective: 'The full drill: enumerate, sort a badly jumbled table, then search it.',
    lesson:
      'Enumerate one half, sort the other, search it once per left sum. The technique does not make an exponential problem cheap — it buys you roughly double the input size you can handle, and that is usually the whole difference.',
    items: [4, 9, 2, 6],
    target: 15,
    phases: 3,
    rightSums: [6, 0, 8, 2],
    par: 29,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
