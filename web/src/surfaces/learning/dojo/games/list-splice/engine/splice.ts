/**
 * Pure pointer-splice engine for the Splice Bench dojo game.
 *
 * Four lists, one bench: every key is one pointer beat (or one O(1) jump) on a
 * visible node row or ring. A beat is not always a single write — `insert`
 * hands the new node its own prev in the same breath as the two next writes it
 * makes — but the beat the key is named for is always the one it is billed for.
 * Doubly linked lists cut a node out of themselves: the forward write and the
 * back write are two separate beats, and the back write is the one everybody
 * forgets. Singly linked rings can only cut the node after the cursor, because
 * nothing behind it can be reached.
 *
 * - `lru`        — hash map + doubly linked list: the map hands you the node,
 *                  unlink it, hook it in behind the head sentinel, and evict
 *                  tail.prev when the cache runs over capacity.
 * - `kth`        — walk a doubly linked list counting; every kth node is cut on
 *                  both sides and the count restarts.
 * - `josephus`   — a singly linked ring: advance k-1, cut the node after the
 *                  cursor, repeat until one stands.
 * - `sortedRing` — a sorted circular list: walk to the first gap the value fits,
 *                  the max-to-min seam, or all the way round, then link it in.
 */

export type SpliceMode = 'lru' | 'kth' | 'josephus' | 'sortedRing';

export type LruOp = { kind: 'get'; key: number } | { kind: 'put'; key: number; value: number };

export interface SpliceLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  mode: SpliceMode;
  /** Node values head-first (kth, josephus, sortedRing). The lru cache starts empty. */
  values: number[];
  /** kth / josephus: the count that gets cut. */
  k?: number;
  /** lru: how many entries the cache may hold. */
  capacity?: number;
  /** lru: the get/put strip, in order. */
  ops?: LruOp[];
  /** sortedRing: the values to link in, one op each, each starting from the head. */
  inserts?: number[];
  par: number;
}

interface SpliceNode {
  value: number;
  /** lru: the cache key this node carries. */
  key: number | null;
  sentinel: 'head' | 'tail' | null;
}

/** A back pointer the last splice left stale: `node.prev` must become `expect`. */
interface SpliceBack {
  node: number;
  expect: number | null;
  why: 'unlink' | 'insert';
}

export interface SpliceState {
  mode: SpliceMode;
  nodes: readonly SpliceNode[];
  /** Live next pointers, node index → node index (null off the end). */
  next: readonly (number | null)[];
  /** Live prev pointers on doubly linked modes; all null on singly linked rings. */
  prev: readonly (number | null)[];
  /** Whether each node is currently linked into the list. */
  alive: readonly boolean[];
  cur: number | null;
  /** kth / josephus: which count the node under the tally is on (1 = first). */
  step: number;
  /** The node in your hand — lifted out, or freshly made, not yet linked in. */
  held: number | null;
  /** The back write the last splice still owes; nothing else is legal until it is paid. */
  back: SpliceBack | null;
  /** Which op of the strip is live (lru ops, sortedRing inserts). */
  opIndex: number;
  /** lru: key → node index. */
  map: Readonly<Record<number, number>>;
  /** How many real nodes are linked in right now (sentinels and the held node excluded). */
  size: number;
  /** lru: the live op's node has been lifted or made, so the op is under way. */
  touched: boolean;
  /** lru: what each get answered, in op order — null is a miss. */
  answers: readonly (number | null)[];
  /** sortedRing: how many steps the cursor has walked this op. */
  walked: number;
  done: boolean;
}

export type SpliceMove =
  | 'step'
  | 'unlink'
  | 'back'
  | 'insert'
  | 'front'
  | 'jump'
  | 'hold'
  | 'miss'
  | 'evict';

type SpliceMoveError =
  | 'done'
  | 'wrongMode'
  | 'noPrev'
  | 'noWalk'
  | 'backOwed'
  | 'noBackOwed'
  | 'notKth'
  | 'skippedKth'
  | 'offList'
  | 'notTheGap'
  | 'passedGap'
  | 'loopDone'
  | 'nothingHeld'
  | 'holding'
  | 'notFront'
  | 'notInMap'
  | 'keyPresent'
  | 'notAGet'
  | 'notAPut'
  | 'wrongNode'
  | 'sentinelCut'
  | 'mustEvict'
  | 'notOverCapacity';

export type SpliceMoveResult =
  | {
      ok: true;
      state: SpliceState;
      kind: SpliceMove;
      /** The node this key cut out of the list, if it cut one. */
      cut?: number;
      /** The op strip advanced past the live op. */
      settled?: boolean;
      /**
       * The key was legal but the cursor was already where it would have put it,
       * so no pointer and no cursor moved. Legal — pressing `f` before `i` is the
       * taught rhythm even when the cursor never left the head — but it is not an
       * action, so nothing bills it against par.
       */
      noop?: boolean;
    }
  | {
      ok: false;
      reason: SpliceMoveError;
      step?: number;
      k?: number;
      /** The values either side of the cursor's gap, or the cache size. */
      a?: number;
      b?: number;
      value?: number;
      key?: number;
      size?: number;
      capacity?: number;
    };

export const LRU_HEAD = 0;
export const LRU_TAIL = 1;

const MOVES_BY_MODE: Record<SpliceMode, readonly SpliceMove[]> = {
  lru: ['unlink', 'back', 'insert', 'front', 'jump', 'hold', 'miss', 'evict'],
  kth: ['step', 'unlink', 'back'],
  josephus: ['step', 'unlink'],
  sortedRing: ['step', 'insert'],
};

export function movesFor(mode: SpliceMode): readonly SpliceMove[] {
  return MOVES_BY_MODE[mode];
}

function isDoubly(mode: SpliceMode): boolean {
  return mode === 'lru' || mode === 'kth';
}

function ringNext(count: number): (number | null)[] {
  return Array.from({ length: count }, (_, index) => (index + 1) % count);
}

function plainNode(value: number): SpliceNode {
  return { value, key: null, sentinel: null };
}

export function createState(level: SpliceLevel): SpliceState {
  const base: SpliceState = {
    mode: level.mode,
    nodes: [],
    next: [],
    prev: [],
    alive: [],
    cur: null,
    step: 1,
    held: null,
    back: null,
    opIndex: 0,
    map: {},
    size: 0,
    touched: false,
    answers: [],
    walked: 0,
    done: false,
  };
  if (level.mode === 'lru') {
    return {
      ...base,
      nodes: [
        { value: 0, key: null, sentinel: 'head' },
        { value: 0, key: null, sentinel: 'tail' },
      ],
      next: [LRU_TAIL, null],
      prev: [null, LRU_HEAD],
      alive: [true, true],
      cur: LRU_HEAD,
      done: (level.ops?.length ?? 0) === 0,
    };
  }
  const count = level.values.length;
  const nodes = level.values.map(plainNode);
  const alive = level.values.map(() => true);
  if (level.mode === 'kth') {
    return {
      ...base,
      nodes,
      next: level.values.map((_, index) => (index + 1 < count ? index + 1 : null)),
      prev: level.values.map((_, index) => (index > 0 ? index - 1 : null)),
      alive,
      cur: count ? 0 : null,
      size: count,
      done: count === 0,
    };
  }
  if (level.mode === 'josephus') {
    return {
      ...base,
      nodes,
      next: ringNext(count),
      prev: level.values.map(() => null),
      alive,
      // The cursor starts on the last soldier, so the first one counts as 1.
      cur: count ? count - 1 : null,
      size: count,
      done: count <= 1,
    };
  }
  const inserts = level.inserts ?? [];
  const first = inserts[0];
  const withHeld = first === undefined ? nodes : [...nodes, plainNode(first)];
  return {
    ...base,
    nodes: withHeld,
    next: [...ringNext(count), ...(first === undefined ? [] : [null])],
    prev: withHeld.map(() => null),
    alive: [...alive, ...(first === undefined ? [] : [false])],
    cur: count ? 0 : null,
    held: first === undefined ? null : count,
    size: count,
    done: first === undefined || count === 0,
  };
}

export function isComplete(state: SpliceState): boolean {
  return state.done;
}

/**
 * Whether one of the cuts took the last node of the row: that cut had no next
 * to fix, so it owed no back write and cost one key instead of two.
 */
export function tailCutMade(state: SpliceState): boolean {
  return state.alive.some(
    (alive, index) => !alive && index !== state.held && (state.next[index] ?? null) === null,
  );
}

/** Whether the held value belongs in the gap after `at` on a sorted ring. */
export function gapFits(state: SpliceState, at: number): boolean {
  if (state.held === null) return false;
  const after = state.next[at];
  if (after === null || after === undefined) return false;
  const a = state.nodes[at]!.value;
  const b = state.nodes[after]!.value;
  const v = state.nodes[state.held]!.value;
  // A normal sorted gap, or the max-to-min seam where anything above the max
  // or below the min belongs.
  return (a <= v && v <= b) || (a > b && (v >= a || v <= b));
}

/** The node indices the list holds right now, in walk order from its anchor. */
export function walkOrder(state: SpliceState): number[] {
  const out: number[] = [];
  if (state.mode === 'lru') {
    let at = state.next[LRU_HEAD] ?? null;
    while (at !== null && at !== LRU_TAIL && out.length <= state.nodes.length) {
      out.push(at);
      at = state.next[at] ?? null;
    }
    return out;
  }
  if (state.mode === 'kth') {
    // From the first node still linked in: cutting the head writes no forward
    // pointer, so index 0 is not always a node the list still reaches.
    const first = state.alive.findIndex((alive) => alive);
    let at: number | null = first === -1 ? null : first;
    while (at !== null && out.length <= state.nodes.length) {
      out.push(at);
      at = state.next[at] ?? null;
    }
    return out;
  }
  // Rings: josephus reads from the cursor, the sorted ring from its head.
  let at: number | null = state.mode === 'josephus' ? state.cur : state.nodes.length ? 0 : null;
  if (at === null) return out;
  if (state.mode === 'josephus') at = state.next[at] ?? null;
  for (let count = 0; count < state.size && at !== null; count += 1) {
    out.push(at);
    at = state.next[at] ?? null;
  }
  return out;
}

function liveOp(level: SpliceLevel, state: SpliceState): LruOp | undefined {
  return level.ops?.[state.opIndex];
}

function advanceOp(level: SpliceLevel, state: SpliceState, answer?: number | null): SpliceState {
  const op = liveOp(level, state);
  const answers =
    op?.kind === 'get' ? [...state.answers, answer === undefined ? null : answer] : state.answers;
  const opIndex = state.opIndex + 1;
  return {
    ...state,
    opIndex,
    touched: false,
    answers,
    done: opIndex >= (level.ops?.length ?? 0),
  };
}

/** An lru op is over once its node sits right behind the head and the cache fits. */
function settleLru(level: SpliceLevel, state: SpliceState): SpliceState {
  const op = liveOp(level, state);
  if (!op || !state.touched || state.held !== null || state.back !== null) return state;
  if (state.size > (level.capacity ?? 0)) return state;
  const node = state.map[op.key];
  if (node === undefined || state.next[LRU_HEAD] !== node) return state;
  return advanceOp(level, state, state.nodes[node]!.value);
}

function write<T>(list: readonly T[], at: number, value: T): T[] {
  const copy = [...list];
  copy[at] = value;
  return copy;
}

export function applyMove(
  level: SpliceLevel,
  state: SpliceState,
  move: SpliceMove,
): SpliceMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const { mode } = state;

  if (!MOVES_BY_MODE[mode].includes(move)) {
    if (move === 'back' && !isDoubly(mode)) return { ok: false, reason: 'noPrev' };
    if (move === 'step' && mode === 'lru') return { ok: false, reason: 'noWalk' };
    return { ok: false, reason: 'wrongMode' };
  }

  if (move === 'back') {
    if (state.back === null) return { ok: false, reason: 'noBackOwed' };
    const paid: SpliceState = {
      ...state,
      prev: write(state.prev, state.back.node, state.back.expect),
      back: null,
    };
    // Paying the back write is what finishes an lru op, so this is the beat the
    // strip advances on — say so, instead of leaving it to the next key.
    const after = mode === 'lru' ? settleLru(level, paid) : paid;
    return { ok: true, kind: move, settled: after.opIndex !== state.opIndex, state: after };
  }
  // A splice with its back write still owed is half a splice: the next node
  // points back at something that is no longer there.
  if (state.back !== null) return { ok: false, reason: 'backOwed' };

  if (mode === 'kth') {
    const k = level.k ?? 2;
    if (state.cur === null) return { ok: false, reason: 'offList' };
    if (move === 'step') {
      if (state.step === k) return { ok: false, reason: 'skippedKth', step: state.step, k };
      const cur = state.next[state.cur] ?? null;
      return {
        ok: true,
        kind: move,
        state: { ...state, cur, step: state.step + 1, done: cur === null },
      };
    }
    // unlink: the node under the tally cuts itself out on both sides.
    if (state.step !== k) return { ok: false, reason: 'notKth', step: state.step, k };
    const gone = state.cur;
    const before = state.prev[gone] ?? null;
    const after = state.next[gone] ?? null;
    const next = before === null ? [...state.next] : write(state.next, before, after);
    return {
      ok: true,
      kind: move,
      cut: gone,
      state: {
        ...state,
        next,
        alive: write(state.alive, gone, false),
        cur: after,
        step: 1,
        size: state.size - 1,
        back: after === null ? null : { node: after, expect: before, why: 'unlink' },
        done: after === null,
      },
    };
  }

  if (mode === 'josephus') {
    const k = level.k ?? 2;
    if (state.cur === null) return { ok: false, reason: 'offList' };
    if (move === 'step') {
      if (state.step === k) return { ok: false, reason: 'skippedKth', step: state.step, k };
      return {
        ok: true,
        kind: move,
        state: { ...state, cur: state.next[state.cur] ?? state.cur, step: state.step + 1 },
      };
    }
    if (state.step !== k) return { ok: false, reason: 'notKth', step: state.step, k };
    // cur.next = cur.next.next — the only cut a singly linked ring can make.
    const gone = state.next[state.cur]!;
    const after = state.next[gone]!;
    const size = state.size - 1;
    return {
      ok: true,
      kind: move,
      cut: gone,
      state: {
        ...state,
        next: write(state.next, state.cur, after),
        alive: write(state.alive, gone, false),
        step: 1,
        size,
        done: size <= 1,
      },
    };
  }

  if (mode === 'sortedRing') {
    if (state.cur === null || state.held === null) return { ok: false, reason: 'offList' };
    const held = state.held;
    const after = state.next[state.cur]!;
    const a = state.nodes[state.cur]!.value;
    const b = state.nodes[after]!.value;
    const value = state.nodes[held]!.value;
    const fits = gapFits(state, state.cur);
    const looped = state.walked >= state.size;
    if (move === 'step') {
      if (fits) return { ok: false, reason: 'passedGap', a, b, value };
      if (looped) return { ok: false, reason: 'loopDone', a, b, value };
      return { ok: true, kind: move, state: { ...state, cur: after, walked: state.walked + 1 } };
    }
    if (!fits && !looped) return { ok: false, reason: 'notTheGap', a, b, value };
    const next = write(write(state.next, held, after), state.cur, held);
    const opIndex = state.opIndex + 1;
    const upcoming = level.inserts?.[opIndex];
    const nodes = upcoming === undefined ? state.nodes : [...state.nodes, plainNode(upcoming)];
    return {
      ok: true,
      kind: move,
      settled: true,
      state: {
        ...state,
        nodes,
        next: upcoming === undefined ? next : [...next, null],
        prev: nodes.map(() => null),
        alive: [...write(state.alive, held, true), ...(upcoming === undefined ? [] : [false])],
        cur: 0,
        held: upcoming === undefined ? null : state.nodes.length,
        opIndex,
        size: state.size + 1,
        walked: 0,
        done: upcoming === undefined,
      },
    };
  }

  // lru
  const op = liveOp(level, state);
  if (!op) return { ok: false, reason: 'done' };
  const capacity = level.capacity ?? 0;
  const over = state.size > capacity;

  // The three cursor keys are free when the cursor is already there: the taught
  // rhythm says "f then i" even on the first put, when the cursor never left the
  // head, and a key that moves nothing must not cost an action.
  if (move === 'front') {
    return {
      ok: true,
      kind: move,
      noop: state.cur === LRU_HEAD,
      state: { ...state, cur: LRU_HEAD },
    };
  }
  if (move === 'evict') {
    if (!over) return { ok: false, reason: 'notOverCapacity', size: state.size, capacity };
    const lru = state.prev[LRU_TAIL] ?? LRU_HEAD;
    return { ok: true, kind: move, noop: state.cur === lru, state: { ...state, cur: lru } };
  }
  if (move === 'jump') {
    if (state.held !== null) return { ok: false, reason: 'holding', key: op.key };
    const node = state.map[op.key];
    if (node === undefined) return { ok: false, reason: 'notInMap', key: op.key };
    return { ok: true, kind: move, noop: state.cur === node, state: { ...state, cur: node } };
  }
  if (move === 'miss') {
    if (op.kind !== 'get') return { ok: false, reason: 'notAGet', key: op.key };
    if (state.map[op.key] !== undefined) return { ok: false, reason: 'keyPresent', key: op.key };
    return { ok: true, kind: move, settled: true, state: advanceOp(level, state, null) };
  }
  if (move === 'hold') {
    if (op.kind !== 'put') return { ok: false, reason: 'notAPut', key: op.key };
    if (state.held !== null) return { ok: false, reason: 'holding', key: op.key };
    if (state.map[op.key] !== undefined) return { ok: false, reason: 'keyPresent', key: op.key };
    const index = state.nodes.length;
    return {
      ok: true,
      kind: move,
      state: {
        ...state,
        nodes: [...state.nodes, { value: op.value, key: op.key, sentinel: null }],
        next: [...state.next, null],
        prev: [...state.prev, null],
        alive: [...state.alive, false],
        map: { ...state.map, [op.key]: index },
        held: index,
        touched: true,
      },
    };
  }
  if (move === 'insert') {
    if (state.held === null) return { ok: false, reason: 'nothingHeld', key: op.key };
    if (state.cur !== LRU_HEAD) return { ok: false, reason: 'notFront', key: op.key };
    const held = state.held;
    const first = state.next[LRU_HEAD]!;
    return {
      ok: true,
      kind: move,
      state: {
        ...state,
        next: write(write(state.next, held, first), LRU_HEAD, held),
        prev: write(state.prev, held, LRU_HEAD),
        alive: write(state.alive, held, true),
        held: null,
        size: state.size + 1,
        back: { node: first, expect: held, why: 'insert' },
      },
    };
  }
  // unlink: the cursor's node cuts itself out via its own prev.
  const gone = state.cur;
  if (gone === null || state.nodes[gone]!.sentinel !== null) {
    return { ok: false, reason: 'sentinelCut', key: op.key };
  }
  const before = state.prev[gone]!;
  const after = state.next[gone]!;
  const next = write(state.next, before, after);
  const back: SpliceBack = { node: after, expect: before, why: 'unlink' };
  if (over) {
    if (gone !== state.prev[LRU_TAIL]) {
      return { ok: false, reason: 'mustEvict', key: state.nodes[state.prev[LRU_TAIL]!]!.key ?? 0 };
    }
    const map = { ...state.map };
    delete map[state.nodes[gone]!.key!];
    return {
      ok: true,
      kind: move,
      cut: gone,
      state: {
        ...state,
        next,
        alive: write(state.alive, gone, false),
        map,
        cur: after,
        size: state.size - 1,
        back,
      },
    };
  }
  if (state.map[op.key] !== gone || state.touched) {
    return { ok: false, reason: 'wrongNode', key: op.key, value: state.nodes[gone]!.key ?? 0 };
  }
  const nodes =
    op.kind === 'put'
      ? write(state.nodes, gone, { ...state.nodes[gone]!, value: op.value })
      : state.nodes;
  return {
    ok: true,
    kind: move,
    cut: gone,
    state: {
      ...state,
      nodes,
      next,
      alive: write(state.alive, gone, false),
      cur: after,
      held: gone,
      touched: true,
      size: state.size - 1,
      back,
    },
  };
}

export interface CanonicalRun {
  actions: number;
  state: SpliceState;
}

/** What the textbook loop presses next from this position. */
export function canonicalMove(level: SpliceLevel, state: SpliceState): SpliceMove {
  if (state.back !== null) return 'back';
  const k = level.k ?? 2;
  if (state.mode === 'kth' || state.mode === 'josephus') {
    return state.step === k ? 'unlink' : 'step';
  }
  if (state.mode === 'sortedRing') {
    if (state.cur === null) return 'insert';
    return gapFits(state, state.cur) || state.walked >= state.size ? 'insert' : 'step';
  }
  const capacity = level.capacity ?? 0;
  if (state.size > capacity) return state.cur === state.prev[LRU_TAIL] ? 'unlink' : 'evict';
  if (state.held !== null) return state.cur === LRU_HEAD ? 'insert' : 'front';
  const op = level.ops?.[state.opIndex];
  if (!op) return 'front';
  const node = state.map[op.key];
  if (node === undefined) return op.kind === 'get' ? 'miss' : 'hold';
  return state.cur === node ? 'unlink' : 'jump';
}

/** The textbook run, one pointer write at a time. */
export function simulateCanonical(level: SpliceLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const width = level.values.length + (level.ops?.length ?? 0) + (level.inserts?.length ?? 0);
  const limit = (width + 2) * (Math.max(level.k ?? 2, 2) + 8) + 32;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const move = canonicalMove(level, state);
    const result = applyMove(level, state, move);
    if (!result.ok)
      throw new Error(`canonical splice run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical splice run did not finish ${level.id}`);
}

/** Which soldier a josephus ring leaves standing, by straight simulation. */
export function josephusSurvivor(values: readonly number[], k: number): number | undefined {
  const ring = [...values];
  let at = 0;
  while (ring.length > 1) {
    at = (at + k - 1) % ring.length;
    ring.splice(at, 1);
    at %= ring.length;
  }
  return ring[0];
}

/** The keys an lru cache holds after the strip, most recent first, plus every get's answer. */
export function lruReference(level: SpliceLevel): { keys: number[]; answers: (number | null)[] } {
  const order: number[] = [];
  const values = new Map<number, number>();
  const answers: (number | null)[] = [];
  for (const op of level.ops ?? []) {
    const at = order.indexOf(op.key);
    if (op.kind === 'get') {
      if (at === -1) {
        answers.push(null);
        continue;
      }
      order.splice(at, 1);
      order.unshift(op.key);
      answers.push(values.get(op.key)!);
      continue;
    }
    if (at !== -1) order.splice(at, 1);
    order.unshift(op.key);
    values.set(op.key, op.value);
    while (order.length > (level.capacity ?? 0)) {
      values.delete(order.pop()!);
    }
  }
  return { keys: order, answers };
}

export const LEVELS: SpliceLevel[] = [
  {
    id: 'sp-01',
    title: 'Round the ring',
    objective: 'Count two round a ring of five and cut every second soldier until one stands.',
    lesson:
      'A singly linked ring only lets you cut the node AFTER the cursor — cur.next = cur.next.next — because nothing behind you can be reached. So the count runs k−1 steps, stops one short, and cuts the kth from there.',
    mode: 'josephus',
    values: [1, 2, 3, 4, 5],
    k: 2,
    par: 8,
  },
  {
    id: 'sp-02',
    title: 'Both sides of the cut',
    objective: 'Walk a doubly linked list of six and delete every second node on both sides.',
    lesson:
      'A doubly linked node cuts itself out: prev.next = next is the forward write, and next.prev = prev is the back write. Skip the second and the list still reads fine forwards while every backwards walk lands on a ghost.',
    mode: 'kth',
    values: [12, 7, 19, 4, 23, 9],
    k: 2,
    par: 8,
  },
  {
    id: 'sp-03',
    title: 'Find the seam',
    objective:
      'Link three values into a sorted ring: a plain gap, past the maximum, and below the minimum.',
    lesson:
      'A sorted ring has one place where the order breaks — the maximum pointing back at the minimum. A value that fits no ordinary gap belongs at that seam, and the head you were handed can be anywhere on the ring.',
    mode: 'sortedRing',
    values: [3, 5, 8, 1],
    inserts: [6, 9, 2],
    par: 12,
  },
  {
    id: 'sp-04',
    title: 'Most recent to the front',
    objective:
      'Run four cache ops at capacity two: get hits move to the front, an overflow evicts the tail.',
    lesson:
      'The hash map is why nothing walks: it hands you the node, the node knows its own prev, and the splice is O(1). Every get or put is unlink + insert behind the head; over capacity, tail.prev is the least recently used and goes first.',
    mode: 'lru',
    values: [],
    capacity: 2,
    ops: [
      { kind: 'put', key: 1, value: 10 },
      { kind: 'put', key: 2, value: 20 },
      { kind: 'get', key: 1 },
      { kind: 'put', key: 3, value: 30 },
    ],
    par: 18,
  },
  {
    id: 'sp-05',
    title: 'The whole strip',
    objective:
      'Six ops, capacity two: hits, a miss, an eviction and an overwrite, no pointer left stale.',
    lesson:
      'Every op is the same handful of writes, and the order never changes: lift the node (forward, then back), hook it in behind the head (forward, then back), evict tail.prev when the cache runs over. That rhythm is the whole design.',
    mode: 'lru',
    values: [],
    capacity: 2,
    ops: [
      { kind: 'put', key: 4, value: 40 },
      { kind: 'put', key: 7, value: 70 },
      { kind: 'get', key: 4 },
      { kind: 'put', key: 9, value: 90 },
      { kind: 'get', key: 7 },
      { kind: 'put', key: 4, value: 44 },
    ],
    par: 25,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
