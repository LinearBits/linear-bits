/**
 * Pure separate-chaining hash-table engine for the Bucket Brigade dojo game.
 * Every op starts the same way: compute h(key) = key mod m and land in that
 * bucket. Inserts stop there; lookups then walk the chain, which is where a
 * bad load factor stops being a number and starts costing keystrokes.
 */

type BucketOpKind = 'insert' | 'lookup';

export interface BucketOp {
  kind: BucketOpKind;
  key: number;
}

export interface BucketLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** Number of buckets — the m in h(key) = key mod m. Keep it ≤ 9 for keycaps. */
  buckets: number;
  /** Keys already in the table when the level starts. */
  seed: number[];
  ops: BucketOp[];
  par: number;
}

export interface BucketState {
  /** Chains, bucket by bucket, in insertion order. */
  chains: readonly (readonly number[])[];
  opAt: number;
  /** Lookup only: how far the walk has gone, or null before a bucket is chosen. */
  walkAt: number | null;
  done: boolean;
}

export type BucketMove =
  | { kind: 'bucket'; index: number }
  | { kind: 'walk' }
  | { kind: 'claim' }
  | { kind: 'declareAbsent' };

type BucketMoveError =
  | 'done'
  | 'wrongBucket'
  | 'alreadyChosen'
  | 'noBucketYet'
  | 'endOfChain'
  | 'passedKey'
  | 'notHere'
  | 'stillSearching'
  | 'notLookup';

export type BucketMoveResult =
  | { ok: true; state: BucketState; kind: BucketMove['kind'] }
  | { ok: false; reason: BucketMoveError; expected?: number };

export function hashOf(level: BucketLevel, key: number): number {
  return ((key % level.buckets) + level.buckets) % level.buckets;
}

export function createState(level: BucketLevel): BucketState {
  const chains: number[][] = Array.from({ length: level.buckets }, () => []);
  for (const key of level.seed) chains[hashOf(level, key)]!.push(key);
  return { chains, opAt: 0, walkAt: null, done: level.ops.length === 0 };
}

export function currentOp(level: BucketLevel, state: BucketState): BucketOp | null {
  return level.ops[state.opAt] ?? null;
}

export function isComplete(state: BucketState): boolean {
  return state.done;
}

function advanceOp(level: BucketLevel, state: BucketState): BucketState {
  const opAt = state.opAt + 1;
  return { ...state, opAt, walkAt: null, done: opAt >= level.ops.length };
}

export function applyMove(
  level: BucketLevel,
  state: BucketState,
  move: BucketMove,
): BucketMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const op = level.ops[state.opAt]!;
  const bucket = hashOf(level, op.key);

  if (move.kind === 'bucket') {
    if (state.walkAt !== null) return { ok: false, reason: 'alreadyChosen' };
    if (move.index !== bucket) return { ok: false, reason: 'wrongBucket', expected: bucket };
    if (op.kind === 'insert') {
      const chains = state.chains.map((chain, index) =>
        index === bucket ? [...chain, op.key] : chain,
      );
      return { ok: true, kind: move.kind, state: advanceOp(level, { ...state, chains }) };
    }
    return { ok: true, kind: move.kind, state: { ...state, walkAt: 0 } };
  }

  if (op.kind !== 'lookup') return { ok: false, reason: 'notLookup' };
  if (state.walkAt === null) return { ok: false, reason: 'noBucketYet', expected: bucket };
  const chain = state.chains[bucket]!;

  if (move.kind === 'walk') {
    if (state.walkAt >= chain.length) return { ok: false, reason: 'endOfChain' };
    // Walking off the target would strand the op: claim/declareAbsent both
    // reject downstream and the only way back is a full level reset.
    if (chain[state.walkAt] === op.key) return { ok: false, reason: 'passedKey' };
    return { ok: true, kind: move.kind, state: { ...state, walkAt: state.walkAt + 1 } };
  }

  if (move.kind === 'claim') {
    if (chain[state.walkAt] !== op.key) return { ok: false, reason: 'notHere' };
    return { ok: true, kind: move.kind, state: advanceOp(level, state) };
  }

  if (state.walkAt < chain.length) return { ok: false, reason: 'stillSearching' };
  if (chain.includes(op.key)) return { ok: false, reason: 'notHere' };
  return { ok: true, kind: move.kind, state: advanceOp(level, state) };
}

export interface CanonicalRun {
  actions: number;
  state: BucketState;
}

/** The textbook run: hash once, then walk the chain only as far as it takes. */
export function simulateCanonical(level: BucketLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = level.ops.length * (level.seed.length + level.ops.length + 4) + 8;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const op = level.ops[state.opAt]!;
    const bucket = hashOf(level, op.key);
    let move: BucketMove;
    if (state.walkAt === null) {
      move = { kind: 'bucket', index: bucket };
    } else {
      const chain = state.chains[bucket]!;
      const at = state.walkAt;
      move =
        at < chain.length && chain[at] === op.key
          ? { kind: 'claim' }
          : at < chain.length
            ? { kind: 'walk' }
            : { kind: 'declareAbsent' };
    }
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`canonical hash run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical hash run did not finish ${level.id}`);
}

const insert = (key: number): BucketOp => ({ kind: 'insert', key });
const lookup = (key: number): BucketOp => ({ kind: 'lookup', key });

export const LEVELS: BucketLevel[] = [
  {
    id: 'hm-01',
    title: 'Mod and drop',
    objective: 'Insert four keys into the right buckets.',
    lesson:
      'A hash table is an array plus one arithmetic trick: h(key) = key mod m sends every key to exactly one bucket, in constant time, without searching. Nothing is sorted and nothing is scanned — the key computes its own address.',
    buckets: 5,
    seed: [],
    ops: [insert(12), insert(7), insert(23), insert(5)],
    par: 4,
  },
  {
    id: 'hm-02',
    title: 'Collisions chain',
    objective: 'Insert into buckets that already hold keys, then find one.',
    lesson:
      'Two keys with the same remainder land in the same bucket — a collision. Separate chaining just appends: the bucket holds a little list, and a lookup walks it. Collisions do not lose data; they cost steps.',
    buckets: 4,
    seed: [8, 12, 5],
    ops: [insert(16), lookup(12), insert(9)],
    par: 5,
  },
  {
    id: 'hm-03',
    title: 'Absent key',
    objective: 'Prove a key is not in the table.',
    lesson:
      'A miss costs exactly as much as walking one chain to its end — and no more. That is the whole promise: you never search the other buckets, because the hash already ruled them out.',
    buckets: 4,
    seed: [3, 7, 11, 6],
    ops: [lookup(15), lookup(6)],
    par: 7,
  },
  {
    id: 'hm-04',
    title: 'Load factor bites',
    objective: 'Work a crowded table — feel the walk get longer.',
    lesson:
      'Load factor is n/m: keys per bucket. At α ≈ 1 a lookup is a couple of steps; let α grow and the chain becomes a linked list you scan every time. That is why real tables resize instead of letting chains grow.',
    buckets: 3,
    seed: [3, 6, 9, 12, 4, 7],
    ops: [lookup(12), insert(15), lookup(7)],
    par: 9,
  },
  {
    id: 'hm-05',
    title: 'The busy table',
    objective: 'Run the whole op log without a wrong bucket.',
    lesson:
      'Insert, hit, miss, insert again: every op starts with the same single multiplication-free step. Hash first, walk second — and if the walk is long, the table, not the algorithm, is what needs fixing.',
    buckets: 6,
    seed: [4, 10, 16, 9, 21],
    ops: [lookup(16), insert(22), lookup(5), insert(13), lookup(21)],
    par: 11,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
