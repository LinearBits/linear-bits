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

import { LEVEL_IDS, LEVELS } from './spliceLevels';
import {
  LRU_HEAD,
  LRU_TAIL,
  MOVES_BY_MODE,
  advanceOp,
  createState,
  gapFits,
  isComplete,
  isDoubly,
  liveOp,
  movesFor,
  plainNode,
  settleLru,
  tailCutMade,
  walkOrder,
  write,
} from './spliceState';
import type {
  LruOp,
  SpliceBack,
  SpliceLevel,
  SpliceMode,
  SpliceMove,
  SpliceMoveResult,
  SpliceState,
} from './spliceTypes';

export {
  LEVEL_IDS,
  LEVELS,
  LRU_HEAD,
  LRU_TAIL,
  type LruOp,
  type SpliceLevel,
  type SpliceMode,
  type SpliceMove,
  type SpliceMoveResult,
  type SpliceState,
  createState,
  gapFits,
  isComplete,
  movesFor,
  tailCutMade,
  walkOrder,
};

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
