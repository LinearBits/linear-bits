/**
 * Pure two-heap engine for the Balance Beam dojo game.
 * A stream of chips lands one at a time. The left heap keeps the low half with
 * its largest chip at the root, the right heap keeps the high half with its
 * smallest at the root, and the two roots face each other across the beam.
 * Sifts inside a heap are automatic: the drill is the boundary discipline —
 * which side a chip belongs on, when a root has to cross, and what the roots
 * say when the board is asked. The same beam serves the stream median and the
 * ordinal rank tracker; only the size law and the answer differ.
 */

export interface SeesawChip {
  /** What the board prints on the chip: a number for a median, a name and score for a rank. */
  label: string;
  /** Where the chip sits in the total order — smaller keys belong on the left. */
  key: number;
}

export type SeesawOp = { kind: 'add'; chip: SeesawChip } | { kind: 'read' };

/**
 * How the level's own recipe places and reads chips.
 * - compare: place by comparing with the left root, rebalance sizes to within one, read the median.
 * - lowFirst: every chip enters left, its root is handed across, sizes rebalance, read the median.
 * - rank: the left side holds the queried prefix plus the next rank; a read returns that boundary and admits the best remaining chip.
 */
export type SeesawPolicy = 'compare' | 'lowFirst' | 'rank';

export interface SeesawLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  policy: SeesawPolicy;
  ops: SeesawOp[];
  par: number;
}

export interface SeesawState {
  /** Max-heap by key: the low half, root facing the beam. */
  low: readonly SeesawChip[];
  /** Min-heap by key: the high half, root facing the beam. */
  high: readonly SeesawChip[];
  /** Ops fully begun; ops[opIndex] is the one in flight. */
  opIndex: number;
  /** lowFirst: the chip just pushed left has not been handed across yet. */
  handoffOwed: boolean;
  /** rank: how many reads have been answered. */
  gets: number;
  answers: readonly string[];
  done: boolean;
}

export type SeesawMove =
  | { kind: 'pushLow' }
  | { kind: 'pushHigh' }
  | { kind: 'crossRight' }
  | { kind: 'crossLeft' }
  | { kind: 'read' };

export type SeesawCross = 'crossRight' | 'crossLeft';

type SeesawMoveError =
  | 'done'
  | 'noArrival'
  | 'crossOwed'
  | 'belongsHigh'
  | 'aboveLowRoot'
  | 'belongsLow'
  | 'lowFirstOnly'
  | 'lowEmpty'
  | 'highEmpty'
  | 'crossNotOwed'
  | 'arrivalWaiting'
  | 'nothingToRead';

export type SeesawMoveResult =
  | {
      ok: true;
      state: SeesawState;
      kind: SeesawMove['kind'];
      /** The chip a push or cross moved. */
      chip?: SeesawChip;
      /** What a read answered. */
      answer?: string;
    }
  | {
      ok: false;
      reason: SeesawMoveError;
      /** The cross the board is waiting for, when one is. */
      owed?: SeesawCross;
      /** The chip involved, when one is. */
      chip?: SeesawChip;
      /** The root the chip was measured against. */
      root?: SeesawChip;
    };

const parentOf = (i: number): number => (i - 1) >> 1;

type Above = (a: SeesawChip, b: SeesawChip) => boolean;
const lowAbove: Above = (a, b) => a.key > b.key;
const highAbove: Above = (a, b) => a.key < b.key;

function heapPush(heap: readonly SeesawChip[], chip: SeesawChip, above: Above): SeesawChip[] {
  const out = [...heap, chip];
  let i = out.length - 1;
  while (i > 0 && above(out[i]!, out[parentOf(i)]!)) {
    const p = parentOf(i);
    [out[i], out[p]] = [out[p]!, out[i]!];
    i = p;
  }
  return out;
}

function heapPop(heap: readonly SeesawChip[], above: Above): SeesawChip[] {
  if (heap.length <= 1) return [];
  const out = [...heap];
  out[0] = out[out.length - 1]!;
  out.pop();
  let i = 0;
  for (;;) {
    const l = 2 * i + 1;
    const r = l + 1;
    let top = i;
    if (l < out.length && above(out[l]!, out[top]!)) top = l;
    if (r < out.length && above(out[r]!, out[top]!)) top = r;
    if (top === i) return out;
    [out[i], out[top]] = [out[top]!, out[i]!];
    i = top;
  }
}

export function lowRoot(state: SeesawState): SeesawChip | null {
  return state.low[0] ?? null;
}

export function highRoot(state: SeesawState): SeesawChip | null {
  return state.high[0] ?? null;
}

/** The chip on the conveyor: the current op's arrival, or null while a read is up. */
export function arrival(level: SeesawLevel, state: SeesawState): SeesawChip | null {
  const op = level.ops[state.opIndex];
  return op?.kind === 'add' ? op.chip : null;
}

/** rank: how many chips the left side must hold once the board settles. */
export function wantedLeft(state: SeesawState): number {
  return state.gets + 1;
}

/**
 * The cross the recipe still owes before anything else may happen, or null
 * when the beam is settled. Crosses never break the ordering — a left root is
 * at most every right chip and a right root at least every left chip — so
 * this is purely the size law of the level's policy.
 */
export function owedCross(level: SeesawLevel, state: SeesawState): SeesawCross | null {
  const lowSize = state.low.length;
  const highSize = state.high.length;
  if (level.policy === 'rank') {
    const want = wantedLeft(state);
    if (lowSize > want) return 'crossRight';
    if (lowSize < want && highSize > 0) return 'crossLeft';
    return null;
  }
  if (level.policy === 'lowFirst' && state.handoffOwed) return 'crossRight';
  if (lowSize - highSize >= 2) return 'crossRight';
  if (highSize > lowSize) return 'crossLeft';
  return null;
}

/** Every left chip is at most every right chip. */
export function orderingHolds(state: SeesawState): boolean {
  const left = lowRoot(state);
  const right = highRoot(state);
  return left === null || right === null || left.key <= right.key;
}

/** Both heaps really are heaps: the tree the board draws is the array it holds. */
export function heapsHold(state: SeesawState): boolean {
  const check = (heap: readonly SeesawChip[], above: Above): boolean =>
    heap.every((chip, i) => i === 0 || !above(chip, heap[parentOf(i)]!));
  return check(state.low, lowAbove) && check(state.high, highAbove);
}

export function formatMedian(low: number, high?: number): string {
  if (high === undefined) return String(low);
  const median = (low + high) / 2;
  return Number.isInteger(median) ? String(median) : median.toFixed(1);
}

export function createState(_level: SeesawLevel): SeesawState {
  return { low: [], high: [], opIndex: 0, handoffOwed: false, gets: 0, answers: [], done: false };
}

export function isComplete(state: SeesawState): boolean {
  return state.done;
}

function settle(level: SeesawLevel, state: SeesawState): SeesawState {
  const done = state.opIndex >= level.ops.length && owedCross(level, state) === null;
  return done ? { ...state, done: true } : state;
}

export function applyMove(
  level: SeesawLevel,
  state: SeesawState,
  move: SeesawMove,
): SeesawMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const owed = owedCross(level, state);

  if (move.kind === 'crossRight' || move.kind === 'crossLeft') {
    if (move.kind === 'crossRight' && state.low.length === 0)
      return { ok: false, reason: 'lowEmpty' };
    if (move.kind === 'crossLeft' && state.high.length === 0)
      return { ok: false, reason: 'highEmpty' };
    if (owed !== move.kind) return { ok: false, reason: 'crossNotOwed', ...(owed ? { owed } : {}) };
    if (move.kind === 'crossRight') {
      const chip = state.low[0]!;
      const next: SeesawState = {
        ...state,
        low: heapPop(state.low, lowAbove),
        high: heapPush(state.high, chip, highAbove),
        handoffOwed: false,
      };
      return { ok: true, kind: move.kind, chip, state: settle(level, next) };
    }
    const chip = state.high[0]!;
    const next: SeesawState = {
      ...state,
      low: heapPush(state.low, chip, lowAbove),
      high: heapPop(state.high, highAbove),
    };
    return { ok: true, kind: move.kind, chip, state: settle(level, next) };
  }

  if (owed) return { ok: false, reason: 'crossOwed', owed };
  const chip = arrival(level, state);

  if (move.kind === 'read') {
    if (chip) return { ok: false, reason: 'arrivalWaiting', chip };
    if (state.low.length === 0) return { ok: false, reason: 'nothingToRead' };
    const left = state.low[0]!;
    let answer: string;
    let gets = state.gets;
    if (level.policy === 'rank') {
      answer = left.label;
      gets += 1;
    } else {
      answer =
        state.low.length > state.high.length
          ? formatMedian(left.key)
          : formatMedian(left.key, state.high[0]!.key);
    }
    const next: SeesawState = {
      ...state,
      gets,
      answers: [...state.answers, answer],
      opIndex: state.opIndex + 1,
    };
    return { ok: true, kind: move.kind, answer, state: settle(level, next) };
  }

  if (!chip) return { ok: false, reason: 'noArrival' };
  const left = lowRoot(state);
  const right = highRoot(state);

  if (move.kind === 'pushLow') {
    if (level.policy !== 'lowFirst' && right && chip.key > right.key)
      return { ok: false, reason: 'belongsHigh', chip, root: right };
    // compare: the recipe IS the comparison with the low root, so a chip above
    // it has one seat only. Without this the board would accept a chip sitting
    // between the two roots on either side, and the cheaper of the two would
    // beat the canonical run that sets par.
    if (level.policy === 'compare' && left && chip.key > left.key)
      return { ok: false, reason: 'aboveLowRoot', chip, root: left };
    const next: SeesawState = {
      ...state,
      low: heapPush(state.low, chip, lowAbove),
      opIndex: state.opIndex + 1,
      handoffOwed: level.policy === 'lowFirst',
    };
    return { ok: true, kind: move.kind, chip, state: settle(level, next) };
  }

  if (level.policy === 'lowFirst') return { ok: false, reason: 'lowFirstOnly', chip };
  if (left) {
    // compare seats a tie on the low side, so `at most the low root` is the
    // whole rule; rank only forces the chips that outrank the boundary.
    const belongsLow = level.policy === 'compare' ? chip.key <= left.key : chip.key < left.key;
    if (belongsLow) return { ok: false, reason: 'belongsLow', chip, root: left };
  }
  const next: SeesawState = {
    ...state,
    high: heapPush(state.high, chip, highAbove),
    opIndex: state.opIndex + 1,
  };
  return { ok: true, kind: move.kind, chip, state: settle(level, next) };
}

/**
 * The move the level's own recipe makes next, or null once the level is done.
 * compare: a chip at most the left root goes left, anything else right, then
 * the owed cross — the only line the board accepts, so par is the optimum.
 * lowFirst: left, hand the root across, then the owed cross.
 * rank: a chip better than the boundary goes left and evicts the worst, the
 * rest go right; a read names the boundary and then admits the best remaining.
 */
export function canonicalMove(level: SeesawLevel, state: SeesawState): SeesawMove | null {
  if (state.done) return null;
  const owed = owedCross(level, state);
  if (owed) return { kind: owed };
  const chip = arrival(level, state);
  if (!chip) return { kind: 'read' };
  if (level.policy === 'lowFirst') return { kind: 'pushLow' };
  const left = lowRoot(state);
  if (!left) return { kind: 'pushLow' };
  if (level.policy === 'rank') return { kind: chip.key < left.key ? 'pushLow' : 'pushHigh' };
  return { kind: chip.key <= left.key ? 'pushLow' : 'pushHigh' };
}

export interface CanonicalRun {
  actions: number;
  state: SeesawState;
}

/** The textbook run; throws if the level cannot be settled. */
export function simulateCanonical(level: SeesawLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = level.ops.length * 5 + 8;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const move = canonicalMove(level, state);
    if (!move) throw new Error(`canonical seesaw run stalled on ${level.id}`);
    const result = applyMove(level, state, move);
    if (!result.ok)
      throw new Error(`canonical seesaw run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical seesaw run did not finish ${level.id}`);
}

/**
 * What each read must answer, worked out without any heap: the median of every
 * chip seen so far, or the next-best chip by key. The verify step holds the
 * canonical run to this.
 */
export function expectedAnswers(level: SeesawLevel): string[] {
  const seen: SeesawChip[] = [];
  const out: string[] = [];
  let gets = 0;
  for (const op of level.ops) {
    if (op.kind === 'add') {
      seen.push(op.chip);
      continue;
    }
    const sorted = [...seen].sort((a, b) => a.key - b.key);
    if (level.policy === 'rank') {
      out.push(sorted[gets]?.label ?? '?');
      gets += 1;
    } else if (sorted.length % 2 === 1) {
      out.push(formatMedian(sorted[(sorted.length - 1) / 2]!.key));
    } else {
      const mid = sorted.length / 2;
      out.push(formatMedian(sorted[mid - 1]!.key, sorted[mid]!.key));
    }
  }
  return out;
}

/** Every read in a rank level has a chip waiting to be admitted after it. */
export function rankReadsCovered(level: SeesawLevel): boolean {
  if (level.policy !== 'rank') return true;
  let adds = 0;
  let gets = 0;
  for (const op of level.ops) {
    if (op.kind === 'add') {
      adds += 1;
      continue;
    }
    gets += 1;
    if (adds < gets + 1) return false;
  }
  return true;
}

const num = (value: number): SeesawOp => ({
  kind: 'add',
  chip: { label: String(value), key: value },
});
const read: SeesawOp = { kind: 'read' };

/** A rank chip: `key` is its place in the (score desc, name asc) order, 0 the best. */
function rankChip(name: string, score: number, key: number): SeesawChip {
  return { label: `${name} ${score}`, key };
}

/**
 * Rank keys from the compound order the tracker uses — higher score first,
 * then the earlier name — so the beam only ever compares one number.
 */
export function rankOps(
  entries: readonly ({ name: string; score: number } | 'read')[],
): SeesawOp[] {
  const named = entries.filter((entry) => entry !== 'read');
  const order = [...named].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return entries.map((entry) =>
    entry === 'read'
      ? read
      : { kind: 'add', chip: rankChip(entry.name, entry.score, order.indexOf(entry)) },
  );
}

export const LEVELS: SeesawLevel[] = [
  {
    id: 'ss-01',
    title: 'First arrivals',
    objective: 'Seat three chips by comparing each with the left root, and read the median twice.',
    lesson:
      'The low half keeps its largest chip at the root and the high half its smallest, so the median is always standing at the beam. A chip at most the left root belongs left; anything bigger belongs right.',
    policy: 'compare',
    ops: [num(5), num(2), read, num(8), read],
    par: 7,
  },
  {
    id: 'ss-02',
    title: 'Keep it level',
    objective: 'Seat six chips and read the median after the sizes settle each time.',
    lesson:
      'Sizes may differ by one, never two: when the left side gets two ahead its root crosses right, and when the right side gets ahead its root crosses back. The roots stay the middle of everything seen.',
    policy: 'compare',
    ops: [num(12), num(4), read, num(9), num(15), read, num(1), read, num(7), read],
    par: 13,
  },
  {
    id: 'ss-03',
    title: 'Low first, then across',
    objective: 'Every chip enters left, its root is handed right, then the sizes are squared up.',
    lesson:
      'The other classic recipe never compares on the way in: push low, hand the low root across, and cross one back if the high side got ahead. Two or three moves that need no branch, and the ordering is repaired by the handoff itself.',
    policy: 'lowFirst',
    ops: [num(6), num(3), read, num(11), read, num(8), num(2), read],
    par: 16,
  },
  {
    id: 'ss-04',
    title: 'Next in rank',
    objective: 'Add scored places, then answer Get with the boundary and admit the best remaining.',
    lesson:
      'The ranked side holds exactly the places already handed out plus the next one, worst at its root. Get reads that root without removing it, then admits the best of the rest so the boundary moves down one rank.',
    policy: 'rank',
    ops: rankOps([
      { name: 'Aster', score: 40 },
      { name: 'Birch', score: 75 },
      { name: 'Cedar', score: 60 },
      'read',
      { name: 'Delta', score: 90 },
      'read',
      { name: 'Elm', score: 60 },
      'read',
    ]),
    par: 13,
  },
  {
    id: 'ss-05',
    title: 'The full ledger',
    objective: 'Keep the boundary honest through eight adds and four Gets in any order.',
    lesson:
      'Ties on score fall to the earlier name, and a chip that ranks above the boundary must go left and evict the worst of the ranked side. Each Get is two moves: read the boundary, admit the best remaining candidate.',
    policy: 'rank',
    ops: rankOps([
      { name: 'Fern', score: 55 },
      { name: 'Gale', score: 80 },
      'read',
      { name: 'Holt', score: 80 },
      { name: 'Iris', score: 30 },
      'read',
      { name: 'Juno', score: 95 },
      { name: 'Kelp', score: 55 },
      'read',
      { name: 'Lark', score: 70 },
      { name: 'Moss', score: 20 },
      'read',
    ]),
    par: 20,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
