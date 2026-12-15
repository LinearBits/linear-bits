/**
 * Pure segment-tree engine for the Range Sentinel dojo game.
 * A watchtower sits over a row of villages. Every tower guards a range and
 * remembers its total, so a stretch of villages is answered by a handful of
 * whole towers instead of a walk, and a village that changes only ever makes
 * the single path above it wrong. Both facts are the same fact: the tree is
 * one root-to-leaf depth tall, and that depth is what everything costs.
 */

import { countLabel } from '@/lib/utils/plural';

export type SentinelOp =
  | { kind: 'build' }
  | { kind: 'query'; l: number; r: number }
  | { kind: 'update'; index: number; value: number };

export interface SentinelLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** One value per village; the row length is a power of two, so the tree is perfect. */
  values: number[];
  ops: SentinelOp[];
  par: number;
}

export interface SentinelState {
  /** Villages in the row. */
  n: number;
  /** Heap-order totals: 0 is unused, 1 is the root, n..2n-1 are the leaves. */
  sums: readonly number[];
  /** A tower is built when its total is trustworthy; a stale ancestor is not. */
  built: readonly boolean[];
  values: readonly number[];
  opAt: number;
  /** Towers the query walk has still to look at; `pending[0]` is the cursor. */
  pending: readonly number[];
  /** Towers the current query has claimed whole. */
  taken: readonly number[];
  answer: number;
  /** Last village an update rewrote, kept for the board; null until one does. */
  changed: number | null;
  /**
   * Internal tower the merge ring stands on — `u` raises whichever one this is.
   * Moving the ring is free; choosing where to stop it is the whole drill.
   */
  pick: number;
  done: boolean;
}

export type SentinelMove = { kind: 'merge'; node: number } | { kind: 'take' } | { kind: 'split' };

type SentinelMoveError =
  | 'done'
  | 'nothingToRepair'
  | 'notWalking'
  | 'notContained'
  | 'alreadyWhole'
  | 'alreadyTrue'
  | 'childrenStale';

export type SentinelMoveResult =
  | {
      ok: true;
      state: SentinelState;
      kind: SentinelMove['kind'];
      /** Tower the move acted on. */
      node: number;
      /** Its total after the move — what was merged, taken, or split open. */
      value: number;
      /** True when this move finished the op and the level moved on. */
      opAdvanced: boolean;
    }
  | { ok: false; reason: SentinelMoveError; node?: number };

export type SentinelMoveOk = Extract<SentinelMoveResult, { ok: true }>;
export type SentinelMoveRefusal = Extract<SentinelMoveResult, { ok: false }>;

/** How far below the root a tower sits; also its row on the board. */
export function nodeDepth(node: number): number {
  let depth = 0;
  for (let id = node; id > 1; id = Math.floor(id / 2)) depth += 1;
  return depth;
}

/** The stretch of villages a tower guards, as inclusive indices. */
export function nodeRange(n: number, node: number): [number, number] {
  let high = 1;
  while (high * 2 <= node) high *= 2;
  const span = n / high;
  const first = (node - high) * span;
  return [first, first + span - 1];
}

/** How a tower is named in copy: `[2–3]` for a stretch, `[5]` for one village. */
export function towerLabel(n: number, node: number): string {
  const [a, b] = nodeRange(n, node);
  return a === b ? `[${a}]` : `[${a}–${b}]`;
}

/** The honest total of a stretch, added the slow way — the reference to beat. */
export function trueRangeSum(values: readonly number[], l: number, r: number): number {
  let total = 0;
  for (let i = l; i <= r; i += 1) total += values[i] ?? 0;
  return total;
}

/**
 * The deepest tower whose total is stale — the one a textbook run repairs next.
 * Raising a new tree and repairing a changed village are the same operation
 * under this rule: the deepest stale tower always has two trustworthy children
 * beneath it, so one merge fixes it and exposes its parent. The player is not
 * held to this exact order — any tower whose two children are already true may
 * be raised — but this is the order `simulateCanonical` walks, and it never
 * stalls.
 */
export function pendingMerge(state: SentinelState): number | null {
  for (let node = state.n - 1; node >= 1; node -= 1) if (!state.built[node]) return node;
  return null;
}

/**
 * Why `u` would be refused on this tower, or null when it would be accepted.
 * A tower is only ever the sum of the two beneath it, so a parent cannot be
 * raised until both of its children hold totals worth adding.
 */
export function mergeBlocker(
  state: SentinelState,
  node: number,
): 'alreadyTrue' | 'childrenStale' | null {
  if (state.built[node] !== false) return 'alreadyTrue';
  if (state.built[2 * node] === false || state.built[2 * node + 1] === false)
    return 'childrenStale';
  return null;
}

/**
 * Step the merge ring across the internal towers in board reading order,
 * wrapping at both ends so the deepest row is one press away from the root.
 * Moving costs nothing: it is aim, not a move.
 */
export function movePick(state: SentinelState, dir: -1 | 1): SentinelState {
  const towers = state.n - 1;
  if (towers < 1) return state;
  const next = ((state.pick - 1 + dir + towers) % towers) + 1;
  return next === state.pick ? state : { ...state, pick: next };
}

/** The tower the query walk is standing on, or null when it is exhausted. */
export function cursorNode(state: SentinelState): number | null {
  return state.pending[0] ?? null;
}

export function currentOp(level: SentinelLevel, state: SentinelState): SentinelOp | null {
  return level.ops[state.opAt] ?? null;
}

export function isComplete(state: SentinelState): boolean {
  return state.done;
}

/** How many towers still hold a stale total. */
export function staleCount(state: SentinelState): number {
  let count = 0;
  for (let node = 1; node < state.n; node += 1) if (!state.built[node]) count += 1;
  return count;
}

function ancestorsOf(leaf: number): number[] {
  const out: number[] = [];
  for (let node = Math.floor(leaf / 2); node >= 1; node = Math.floor(node / 2)) out.push(node);
  return out;
}

/** Does a tower's stretch touch the asked-for range at all? */
export function overlapsRange(n: number, node: number, l: number, r: number): boolean {
  const [a, b] = nodeRange(n, node);
  return b >= l && a <= r;
}

/**
 * Drop towers the walk has reached that lie wholly outside the range. The
 * player never has to press a key to skip them — a segment tree query does not
 * "decide" against an untouched subtree, it simply never descends into it.
 */
function trimWalk(n: number, pending: readonly number[], l: number, r: number): number[] {
  let i = 0;
  while (i < pending.length && !overlapsRange(n, pending[i]!, l, r)) i += 1;
  return pending.slice(i);
}

/** Set the board up for whichever op is now current. */
function startOp(level: SentinelLevel, state: SentinelState): SentinelState {
  const op = level.ops[state.opAt];
  if (!op) return { ...state, pending: [], done: true };

  // Every op opens on a clean slate: the towers a previous query claimed and
  // the running total it built up belong to that question, not to this one.
  const base: SentinelState = { ...state, pending: [], taken: [], answer: 0, pick: 1 };

  if (op.kind === 'build') {
    const sums = [...state.sums];
    const built = [...state.built];
    for (let node = 1; node < state.n; node += 1) {
      sums[node] = 0;
      built[node] = false;
    }
    return { ...base, sums, built };
  }

  if (op.kind === 'update') {
    const leaf = state.n + op.index;
    const sums = [...state.sums];
    const built = [...state.built];
    const values = [...state.values];
    values[op.index] = op.value;
    sums[leaf] = op.value;
    // Exactly the ancestors go stale — every other total in the tree is still true.
    for (const node of ancestorsOf(leaf)) built[node] = false;
    return { ...base, sums, built, values, changed: op.index };
  }

  return { ...base, pending: trimWalk(state.n, [1], op.l, op.r) };
}

function advanceOp(level: SentinelLevel, state: SentinelState): SentinelState {
  const opAt = state.opAt + 1;
  if (opAt >= level.ops.length) return { ...state, opAt, pending: [], done: true };
  return startOp(level, { ...state, opAt });
}

export function createState(level: SentinelLevel): SentinelState {
  const n = level.values.length;
  const sums = new Array<number>(2 * n).fill(0);
  const built = new Array<boolean>(2 * n).fill(true);
  for (let i = 0; i < n; i += 1) sums[n + i] = level.values[i]!;
  for (let node = n - 1; node >= 1; node -= 1) sums[node] = sums[2 * node]! + sums[2 * node + 1]!;
  // The tree starts standing: a build op tears the internal totals back down.
  const base: SentinelState = {
    n,
    sums,
    built,
    values: [...level.values],
    opAt: 0,
    pending: [],
    taken: [],
    answer: 0,
    changed: null,
    pick: 1,
    done: level.ops.length === 0,
  };
  return startOp(level, base);
}

export function applyMove(
  level: SentinelLevel,
  state: SentinelState,
  move: SentinelMove,
): SentinelMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const op = level.ops[state.opAt]!;

  if (move.kind === 'merge') {
    // Nothing anywhere is stale: this is a query's turn, not a builder's.
    if (pendingMerge(state) === null) return { ok: false, reason: 'nothingToRepair' };
    const { node } = move;
    const blocker = mergeBlocker(state, node);
    if (blocker !== null) return { ok: false, reason: blocker, node };
    const sums = [...state.sums];
    const built = [...state.built];
    sums[node] = sums[2 * node]! + sums[2 * node + 1]!;
    built[node] = true;
    const next: SentinelState = { ...state, sums, built };
    const settled = pendingMerge(next) === null;
    return {
      ok: true,
      kind: 'merge',
      node,
      value: sums[node]!,
      opAdvanced: settled,
      state: settled ? advanceOp(level, next) : next,
    };
  }

  // Taking and splitting are query verbs: nothing else has a range to answer.
  if (op.kind !== 'query') return { ok: false, reason: 'notWalking' };
  const node = state.pending[0];
  if (node === undefined) return { ok: false, reason: 'notWalking' };
  const [a, b] = nodeRange(state.n, node);
  const whole = a >= op.l && b <= op.r;

  if (move.kind === 'take') {
    if (!whole) return { ok: false, reason: 'notContained', node };
    const pending = trimWalk(state.n, state.pending.slice(1), op.l, op.r);
    const next: SentinelState = {
      ...state,
      pending,
      taken: [...state.taken, node],
      answer: state.answer + state.sums[node]!,
    };
    const settled = pending.length === 0;
    return {
      ok: true,
      kind: 'take',
      node,
      value: state.sums[node]!,
      opAdvanced: settled,
      state: settled ? advanceOp(level, next) : next,
    };
  }

  if (whole) return { ok: false, reason: 'alreadyWhole', node };
  // A partly-overlapping tower always keeps at least one child, so the walk lives on.
  const pending = trimWalk(
    state.n,
    [2 * node, 2 * node + 1, ...state.pending.slice(1)],
    op.l,
    op.r,
  );
  return {
    ok: true,
    kind: 'split',
    node,
    value: state.sums[node]!,
    opAdvanced: false,
    state: { ...state, pending },
  };
}

/**
 * The line the board shows after a move that landed. An op that settles always
 * gets its own sentence — including the op that ends the level, whose answer
 * would otherwise be swallowed by the closing line and replaced by the root's
 * total, which is a different (and larger) number.
 */
export function describeMove(
  level: SentinelLevel,
  before: SentinelState,
  result: SentinelMoveOk,
): string {
  const n = before.n;
  const op = level.ops[before.opAt];

  let settled: string | null = null;
  if (result.opAdvanced) {
    if (op?.kind === 'query') {
      settled = `${countLabel(before.taken.length + 1, 'whole tower')} answered villages ${op.l}–${op.r}: ${before.answer + result.value}.`;
    } else if (op?.kind === 'update') {
      settled = `Path repaired to the root — the row totals ${result.value}, and no tower off that path was touched.`;
    } else {
      settled = `Tower raised: the root guards all ${countLabel(n, 'village')} and totals ${result.value}.`;
    }
  }

  if (isComplete(result.state)) {
    const root = `the root itself reads ${result.state.sums[1]} across ${countLabel(result.state.n, 'village')}`;
    if (settled === null) {
      return `Watch settled — ${root}, and it will keep answering from the totals it holds.`;
    }
    // A settling query already printed the number it was asked for; the root's
    // total goes after it, never in its place. A build or update has just named
    // that total, so it is not said twice.
    return op?.kind === 'query'
      ? `${settled} Watch settled — ${root}.`
      : `${settled} Watch settled — every total the tree holds is true again.`;
  }
  if (settled) return settled;

  if (result.kind === 'merge') {
    return `Tower ${towerLabel(n, result.node)} now totals ${result.value} — the two beneath it, added once.`;
  }
  if (result.kind === 'take') {
    return `Took ${towerLabel(n, result.node)} whole: +${result.value}, running answer ${before.answer + result.value}.`;
  }

  // Say what actually survived the descent: a half that misses the range is
  // dropped where it stands, so "both halves" is only sometimes the truth.
  const halves = [2 * result.node, 2 * result.node + 1];
  const kids =
    op?.kind === 'query' ? halves.filter((c) => overlapsRange(n, c, op.l, op.r)) : halves;
  return kids.length === 2
    ? `${towerLabel(n, result.node)} spills past the range — descend into ${towerLabel(n, kids[0]!)} and ${towerLabel(n, kids[1]!)}.`
    : `${towerLabel(n, result.node)} spills past the range — only ${towerLabel(n, kids[0]!)} still touches it, so the walk descends there alone.`;
}

/** Why a refused key was refused. The board is never changed by one. */
export function describeRefusal(state: SentinelState, refusal: SentinelMoveRefusal): string {
  const at = refusal.node === undefined ? '' : towerLabel(state.n, refusal.node);
  switch (refusal.reason) {
    case 'nothingToRepair':
      return 'Every tower already totals the villages beneath it — a query only reads. Answer it with t or s.';
    case 'alreadyTrue':
      return `Tower ${at} already totals the two beneath it — raising it again would change nothing. Move the ring with h and l to a tower still reading —.`;
    case 'childrenStale':
      return `Tower ${at} cannot be raised yet: a tower is only ever the sum of the two beneath it, and one of those is still unknown. Raise the deeper pair first.`;
    case 'notWalking':
      return 'No range is on the table yet: this op rewrites the tree. Aim the ring with h and l, then press u to raise that tower.';
    case 'notContained':
      return `Tower ${at} reaches past what was asked for — taking it would count villages nobody wanted. Split it with s.`;
    case 'alreadyWhole':
      return `Tower ${at} already guards exactly what you asked for — take it whole with t.`;
    default:
      return 'This watch is already settled — ↵ takes the next level, r runs it again.';
  }
}

export interface SentinelCanonicalRun {
  actions: number;
  state: SentinelState;
}

/**
 * The textbook run: raise the deepest stale tower, and on a query take a tower
 * the moment it sits wholly inside the range, otherwise descend. Moving the
 * merge ring is free, so it never appears here — the action count below is the
 * par every authored level is measured against.
 */
export function simulateCanonical(level: SentinelLevel): SentinelCanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = level.ops.length * (4 * level.values.length + 8) + 8;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const op = level.ops[state.opAt]!;
    let move: SentinelMove;
    if (op.kind === 'query') {
      const node = state.pending[0]!;
      const [a, b] = nodeRange(state.n, node);
      move = a >= op.l && b <= op.r ? { kind: 'take' } : { kind: 'split' };
    } else {
      move = { kind: 'merge', node: pendingMerge(state) ?? 0 };
    }
    const result = applyMove(level, state, move);
    if (!result.ok)
      throw new Error(`canonical sentinel watch blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical sentinel watch did not finish ${level.id}`);
}

const build = (): SentinelOp => ({ kind: 'build' });
const query = (l: number, r: number): SentinelOp => ({ kind: 'query', l, r });
const update = (index: number, value: number): SentinelOp => ({ kind: 'update', index, value });

export const LEVELS: SentinelLevel[] = [
  {
    id: 'sg-01',
    title: 'Raise the watchtower',
    objective:
      'Raise three towers over four villages — each one only after the two beneath it are true.',
    lesson:
      'A segment tree is raised once, from the bottom up: every tower is the sum of the two beneath it, so the build costs one merge per internal tower and nothing more. Those stored totals are what every later question is answered from.',
    values: [5, 3, 8, 2],
    ops: [build()],
    par: 3,
  },
  {
    id: 'sg-02',
    title: 'One tower, one answer',
    objective: 'Answer villages 2–3 by descending to the tower that already guards them.',
    lesson:
      'A query starts at the root and asks each tower the same question: do you sit wholly inside the range? Here the answer is a tower that was built long before anyone asked — two descents and one take, and the villages themselves are never touched.',
    values: [4, 9, 6, 2, 7, 1, 5, 3],
    ops: [query(2, 3)],
    par: 3,
  },
  {
    id: 'sg-03',
    title: 'Two towers, four villages',
    objective: 'Answer villages 2–5 — no single tower fits, so split and take the two that do.',
    lesson:
      'A tower that spills past the range is split, and whichever of its halves still touches the range is asked instead — a half that misses entirely is never descended into at all. At most two towers per level of the tree are ever taken whole, which is why the count of takes tracks the depth of the tree rather than the width of the range.',
    values: [2, 8, 5, 1, 9, 4, 6, 3],
    ops: [query(2, 5)],
    par: 5,
  },
  {
    id: 'sg-04',
    title: 'Repair the path',
    objective: 'One village changes: repair the towers above it, then let a query prove it.',
    lesson:
      'Changing one village makes exactly its ancestors wrong — a single path from leaf to root, three towers deep in an eight-village row. Every other total is still correct and is never rewritten, which is why an update costs the depth of the tree instead of the length of the row.',
    values: [3, 7, 2, 8, 4, 6, 1, 9],
    ops: [update(5, 12), query(4, 6)],
    par: 8,
  },
  {
    id: 'sg-05',
    title: 'The whole watch',
    objective: 'Raise an eight-village tower, answer a range, change a village, and ask again.',
    lesson:
      'Build once, then query and update forever: both walk a single depth of the tree, so both stay logarithmic while the row grows. Asking one range twice around an update is the proof — the second answer arrives correct without a single village being re-added by hand.',
    values: [6, 2, 9, 4, 7, 3, 8, 5],
    ops: [build(), query(0, 5), update(2, 15), query(0, 5)],
    par: 18,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
