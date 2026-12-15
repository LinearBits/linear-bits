/**
 * Pure merge-step engine for the Merge Yard dojo game.
 * Two sorted runs, one output belt: the player takes the head of the left or
 * the right run, and the only legal take is the one that keeps the output
 * sorted — with ties going LEFT, which is exactly what makes a merge stable.
 *
 * The same two runs also play the intersection walk. There the smaller head is
 * passed over instead of taken, because nothing left in the other run is that
 * small, and a tie is the only thing that reaches the belt: one copy, both
 * heads advance. The walk ends the moment either run is empty.
 */

export type MergeSide = 'left' | 'right';

/** merge: every value lands on the belt; intersect: only values both runs share. */
export type MergeMode = 'merge' | 'intersect';

/** A key's job: take (merge) or pass over (intersect) one head, or take a shared pair. */
export type MergeMove = MergeSide | 'match';

export interface MergeLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** Absent on the authored ladder, which is a plain merge. */
  mode?: MergeMode;
  /** Sorted ascending; ties across the two runs are the stability lesson. */
  left: number[];
  right: number[];
  par: number;
}

interface MergeOutputCell {
  value: number;
  /** Which run the value came off; an intersection match came off both. */
  side: MergeSide | 'both';
}

export interface MergeState {
  /** Index of the next unconsumed value in each run. */
  leftAt: number;
  rightAt: number;
  /** Output belt, in the order it was built. */
  output: readonly MergeOutputCell[];
  /** intersect: the run indices each match was taken from, so the board can tell a match from a pass. */
  pairs: readonly (readonly [number, number])[];
}

type MergeTakeError = 'complete' | 'exhausted' | 'wrongSide' | 'unstable' | 'tie' | 'noMatch';

export type MergeTakeResult =
  | { ok: true; state: MergeState; value: number }
  | { ok: false; reason: MergeTakeError; other?: number };

export function modeOf(level: MergeLevel): MergeMode {
  return level.mode ?? 'merge';
}

export function createState(_level: MergeLevel): MergeState {
  return { leftAt: 0, rightAt: 0, output: [], pairs: [] };
}

export function leftHead(level: MergeLevel, state: MergeState): number | null {
  return state.leftAt < level.left.length ? level.left[state.leftAt]! : null;
}

export function rightHead(level: MergeLevel, state: MergeState): number | null {
  return state.rightAt < level.right.length ? level.right[state.rightAt]! : null;
}

export function isComplete(level: MergeLevel, state: MergeState): boolean {
  if (modeOf(level) === 'intersect') {
    // Once one run is empty nothing in the other can find a partner.
    return state.leftAt >= level.left.length || state.rightAt >= level.right.length;
  }
  return state.output.length === level.left.length + level.right.length;
}

/** The side a stable merge must take next, or null once both runs are drained. */
export function requiredSide(level: MergeLevel, state: MergeState): MergeSide | null {
  const left = leftHead(level, state);
  const right = rightHead(level, state);
  if (left === null && right === null) return null;
  if (left === null) return 'right';
  if (right === null) return 'left';
  // Ties go left: the run that was already first must stay first.
  return left <= right ? 'left' : 'right';
}

/** The key the level's walk needs next, or null once it is over. */
export function requiredMove(level: MergeLevel, state: MergeState): MergeMove | null {
  if (modeOf(level) === 'merge') return requiredSide(level, state);
  if (isComplete(level, state)) return null;
  const left = leftHead(level, state)!;
  const right = rightHead(level, state)!;
  if (left === right) return 'match';
  return left < right ? 'left' : 'right';
}

/**
 * Intersect: pass over the smaller head. It is safe because the other head is
 * bigger and its run only grows from there — the smaller value has no partner
 * left anywhere.
 */
function pass(level: MergeLevel, state: MergeState, side: MergeSide): MergeTakeResult {
  const head = side === 'left' ? leftHead(level, state)! : rightHead(level, state)!;
  const other = side === 'left' ? rightHead(level, state)! : leftHead(level, state)!;
  if (head === other) return { ok: false, reason: 'tie', other };
  if (head > other) return { ok: false, reason: 'wrongSide', other };
  return {
    ok: true,
    value: head,
    state: {
      ...state,
      leftAt: side === 'left' ? state.leftAt + 1 : state.leftAt,
      rightAt: side === 'right' ? state.rightAt + 1 : state.rightAt,
    },
  };
}

/** Intersect: equal heads put one copy on the belt and advance both runs. */
export function matchHeads(level: MergeLevel, state: MergeState): MergeTakeResult {
  if (modeOf(level) !== 'intersect' || isComplete(level, state)) {
    return { ok: false, reason: 'complete' };
  }
  const left = leftHead(level, state)!;
  const right = rightHead(level, state)!;
  if (left !== right) return { ok: false, reason: 'noMatch', other: right };
  return {
    ok: true,
    value: left,
    state: {
      leftAt: state.leftAt + 1,
      rightAt: state.rightAt + 1,
      output: [...state.output, { value: left, side: 'both' }],
      pairs: [...state.pairs, [state.leftAt, state.rightAt]],
    },
  };
}

export function take(level: MergeLevel, state: MergeState, side: MergeSide): MergeTakeResult {
  if (isComplete(level, state)) return { ok: false, reason: 'complete' };
  if (modeOf(level) === 'intersect') return pass(level, state, side);
  const head = side === 'left' ? leftHead(level, state) : rightHead(level, state);
  if (head === null) return { ok: false, reason: 'exhausted' };
  const required = requiredSide(level, state);
  if (required !== side) {
    const other = side === 'left' ? rightHead(level, state)! : leftHead(level, state)!;
    return { ok: false, reason: head === other ? 'unstable' : 'wrongSide', other };
  }
  return {
    ok: true,
    value: head,
    state: {
      ...state,
      leftAt: side === 'left' ? state.leftAt + 1 : state.leftAt,
      rightAt: side === 'right' ? state.rightAt + 1 : state.rightAt,
      output: [...state.output, { value: head, side }],
    },
  };
}

export interface CanonicalRun {
  actions: number;
  state: MergeState;
}

/**
 * The textbook walk: always take the smaller head, ties left — or, on an
 * intersection, pass over the smaller head and take a tie as one match.
 */
export function simulateCanonical(level: MergeLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  for (let guard = 0; guard <= level.left.length + level.right.length; guard += 1) {
    if (isComplete(level, state)) return { actions, state };
    const move = requiredMove(level, state);
    if (!move) break;
    const result = move === 'match' ? matchHeads(level, state) : take(level, state, move);
    if (!result.ok) throw new Error(`canonical merge blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical merge did not finish ${level.id}`);
}

/** The belt the walk ends on — merged run or shared values — for the complete card and tests. */
export function mergedValues(level: MergeLevel): number[] {
  return simulateCanonical(level).state.output.map((cell) => cell.value);
}

/**
 * The multiset intersection counted the slow way, independent of the walk:
 * each value as many times as it appears in both runs, ascending.
 */
export function sharedValues(level: MergeLevel): number[] {
  const counts = new Map<number, number>();
  for (const value of level.left) counts.set(value, (counts.get(value) ?? 0) + 1);
  const shared: number[] = [];
  for (const value of level.right) {
    const left = counts.get(value) ?? 0;
    if (left === 0) continue;
    counts.set(value, left - 1);
    shared.push(value);
  }
  return shared.sort((a, b) => a - b);
}

export const LEVELS: MergeLevel[] = [
  {
    id: 'mg-01',
    title: 'Two runs, one belt',
    objective: 'Merge both sorted runs into one sorted belt.',
    lesson:
      'Merging is the whole engine of merge sort, and it never compares more than two values: whichever head is smaller is the smallest value left anywhere, because both runs are already sorted. Take it, advance that run, repeat — one pass, O(n).',
    left: [1, 4, 9],
    right: [2, 5, 7],
    par: 6,
  },
  {
    id: 'mg-02',
    title: 'One run runs dry',
    objective: 'Merge runs of different lengths — then drain the survivor.',
    lesson:
      'When one run empties, the comparison is over: everything left in the other run is already sorted and already larger than everything on the belt, so it drains straight across. That drain is why merge costs exactly n takes, never more.',
    left: [3, 6],
    right: [1, 4, 8, 11, 15],
    par: 7,
  },
  {
    id: 'mg-03',
    title: 'Ties go left',
    objective: 'Merge through the ties without breaking stability.',
    lesson:
      'Equal values are where stability lives. Take the LEFT run on a tie and equal records keep their original relative order — that is the difference between a stable sort and an unstable one, and it is one comparison operator: <= instead of <.',
    left: [2, 5, 5, 8],
    right: [2, 5, 9],
    par: 7,
  },
  {
    id: 'mg-04',
    title: 'Interleaved',
    objective: 'Merge two runs that trade the lead all the way down.',
    lesson:
      'Nothing about the merge changes when the runs interleave: each take is still one comparison of two heads. Feel that the belt only ever grows by the smallest remaining value — that invariant is the correctness proof of merge sort.',
    left: [1, 3, 5, 7, 9],
    right: [2, 4, 6, 8, 10],
    par: 10,
  },
  {
    id: 'mg-05',
    title: 'The long merge',
    objective: 'Merge the boss pair — ties, drains and all.',
    lesson:
      'The last merge of a merge sort is the widest one: it touches every element exactly once. n takes per level, log n levels — that is the O(n log n) you can now feel in your fingers.',
    left: [2, 4, 4, 9, 12, 18],
    right: [1, 4, 7, 12, 13, 20],
    par: 12,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
