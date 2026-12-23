import type {
  LruOp,
  SpliceLevel,
  SpliceMode,
  SpliceMove,
  SpliceNode,
  SpliceState,
} from './spliceTypes';

export const LRU_HEAD = 0;
export const LRU_TAIL = 1;

export const MOVES_BY_MODE: Record<SpliceMode, readonly SpliceMove[]> = {
  lru: ['unlink', 'back', 'insert', 'front', 'jump', 'hold', 'miss', 'evict'],
  kth: ['step', 'unlink', 'back'],
  josephus: ['step', 'unlink'],
  sortedRing: ['step', 'insert'],
};

export function movesFor(mode: SpliceMode): readonly SpliceMove[] {
  return MOVES_BY_MODE[mode];
}

export function isDoubly(mode: SpliceMode): boolean {
  return mode === 'lru' || mode === 'kth';
}

function ringNext(count: number): (number | null)[] {
  return Array.from({ length: count }, (_, index) => (index + 1) % count);
}

export function plainNode(value: number): SpliceNode {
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

export function liveOp(level: SpliceLevel, state: SpliceState): LruOp | undefined {
  return level.ops?.[state.opIndex];
}

export function advanceOp(
  level: SpliceLevel,
  state: SpliceState,
  answer?: number | null,
): SpliceState {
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
export function settleLru(level: SpliceLevel, state: SpliceState): SpliceState {
  const op = liveOp(level, state);
  if (!op || !state.touched || state.held !== null || state.back !== null) return state;
  if (state.size > (level.capacity ?? 0)) return state;
  const node = state.map[op.key];
  if (node === undefined || state.next[LRU_HEAD] !== node) return state;
  return advanceOp(level, state, state.nodes[node]!.value);
}

export function write<T>(list: readonly T[], at: number, value: T): T[] {
  const copy = [...list];
  copy[at] = value;
  return copy;
}
