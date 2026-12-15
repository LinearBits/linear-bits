import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  LRU_HEAD,
  LRU_TAIL,
  applyMove,
  canonicalMove,
  createState,
  gapFits,
  isComplete,
  josephusSurvivor,
  lruReference,
  movesFor,
  simulateCanonical,
  tailCutMade,
  walkOrder,
  type SpliceLevel,
  type SpliceMove,
  type SpliceState,
} from './splice';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const base = { id: 'test', title: 't', objective: 'o', lesson: 'l', par: 99 };

const kth: SpliceLevel = { ...base, mode: 'kth', values: [10, 20, 30, 40, 50], k: 2 };
const ring: SpliceLevel = { ...base, mode: 'josephus', values: [1, 2, 3, 4, 5], k: 3 };
const sorted: SpliceLevel = {
  ...base,
  mode: 'sortedRing',
  values: [3, 5, 8, 1],
  inserts: [6, 9, 2],
};
const lru: SpliceLevel = {
  ...base,
  mode: 'lru',
  values: [],
  capacity: 2,
  ops: [
    { kind: 'put', key: 1, value: 10 },
    { kind: 'put', key: 2, value: 20 },
    { kind: 'get', key: 1 },
    { kind: 'put', key: 3, value: 30 },
    { kind: 'get', key: 2 },
  ],
};

function walk(level: SpliceLevel, moves: SpliceMove[], from?: SpliceState): SpliceState {
  let state = from ?? createState(level);
  for (const move of moves) {
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`${move} refused: ${result.reason}`);
    state = result.state;
  }
  return state;
}

function refused(level: SpliceLevel, state: SpliceState, move: SpliceMove): string {
  const result = applyMove(level, state, move);
  return result.ok ? 'ok' : result.reason;
}

function values(state: SpliceState): number[] {
  return walkOrder(state).map((index) => state.nodes[index]!.value);
}

describe('splice engine — authored ladder', () => {
  it('completes every authored level under the canonical run at par', () => {
    for (const level of LEVELS) {
      const run = simulateCanonical(level);
      expect(run.actions, level.id).toBe(level.par);
      expect(isComplete(run.state), level.id).toBe(true);
      expect(level.par).toBeGreaterThanOrEqual(3);
      expect(level.par).toBeLessThanOrEqual(30);
    }
  });

  it('exposes ids in order and level lookups', () => {
    expect(LEVEL_IDS).toEqual(['sp-01', 'sp-02', 'sp-03', 'sp-04', 'sp-05']);
    expect(getLevel('sp-03')?.mode).toBe('sortedRing');
  });

  it('only offers the moves that exist on each list shape', () => {
    expect(movesFor('josephus')).not.toContain('back');
    expect(movesFor('sortedRing')).not.toContain('unlink');
    expect(movesFor('lru')).not.toContain('step');
    expect(movesFor('kth')).toEqual(['step', 'unlink', 'back']);
  });
});

describe('kth — delete every kth node in a doubly linked list', () => {
  it('cuts the second node on both sides, one write per key', () => {
    const state = walk(kth, ['step', 'unlink']);
    expect(state.next[0]).toBe(2);
    // The forward write landed; the back write is still owed.
    expect(state.prev[2]).toBe(1);
    expect(state.back).toEqual({ node: 2, expect: 0, why: 'unlink' });
    expect(state.alive[1]).toBe(false);
    expect(state.step).toBe(1);
    const paid = walk(kth, ['back'], state);
    expect(paid.prev[2]).toBe(0);
    expect(paid.back).toBeNull();
  });

  it('refuses a walk past the kth node and a cut before it', () => {
    const start = createState(kth);
    expect(refused(kth, start, 'unlink')).toBe('notKth');
    const onKth = walk(kth, ['step']);
    expect(refused(kth, onKth, 'step')).toBe('skippedKth');
  });

  it('refuses everything but the back write while it is owed', () => {
    const owed = walk(kth, ['step', 'unlink']);
    expect(refused(kth, owed, 'step')).toBe('backOwed');
    expect(refused(kth, owed, 'unlink')).toBe('backOwed');
    expect(refused(kth, createState(kth), 'back')).toBe('noBackOwed');
  });

  it('leaves exactly the nodes whose count is not a multiple of k', () => {
    for (const k of [2, 3, 4]) {
      const level = { ...kth, values: [1, 2, 3, 4, 5, 6, 7], k };
      const run = simulateCanonical(level);
      expect(values(run.state)).toEqual(level.values.filter((_, index) => (index + 1) % k !== 0));
      expect(run.state.back).toBeNull();
      // Every surviving prev pointer points at the surviving node before it.
      const order = walkOrder(run.state);
      order.forEach((node, at) => {
        expect(run.state.prev[node]).toBe(at === 0 ? null : order[at - 1]);
      });
    }
  });

  it('cutting the last node owes no back write and ends the walk', () => {
    const level = { ...kth, values: [1, 2], k: 2 };
    const state = walk(level, ['step', 'unlink']);
    expect(state.back).toBeNull();
    expect(isComplete(state)).toBe(true);
    expect(refused(level, state, 'step')).toBe('done');
    expect(tailCutMade(state)).toBe(true);
  });

  it('reports no tail cut when every cut had a node after it', () => {
    const run = simulateCanonical({ ...kth, values: [1, 2, 3], k: 2 });
    expect(tailCutMade(run.state)).toBe(false);
  });

  it('paying a back write on a row settles nothing — there is no op strip', () => {
    const owed = walk(kth, ['step', 'unlink']);
    const paid = applyMove(kth, owed, 'back');
    expect(paid.ok && paid.settled).toBe(false);
  });
});

describe('josephus — a singly linked ring', () => {
  it('has no prev pointers to write', () => {
    expect(refused(ring, createState(ring), 'back')).toBe('noPrev');
    expect(refused(ring, createState(ring), 'insert')).toBe('wrongMode');
  });

  it('cuts the node after the cursor, never the cursor itself', () => {
    const state = walk(ring, ['step', 'step', 'unlink']);
    // Cursor started behind soldier 1, walked two, so soldier 3 was cut.
    expect(state.alive[2]).toBe(false);
    expect(state.cur).toBe(1);
    expect(state.next[1]).toBe(3);
    expect(state.step).toBe(1);
    expect(state.size).toBe(4);
  });

  it('refuses cutting early and counting past k', () => {
    expect(refused(ring, createState(ring), 'unlink')).toBe('notKth');
    expect(refused(ring, walk(ring, ['step', 'step']), 'step')).toBe('skippedKth');
  });

  it('leaves the survivor straight simulation predicts', () => {
    for (const [n, k] of [
      [5, 2],
      [5, 3],
      [7, 3],
      [8, 4],
      [6, 2],
    ] as const) {
      const level = { ...ring, values: Array.from({ length: n }, (_, i) => i + 1), k };
      const run = simulateCanonical(level);
      expect(run.actions).toBe((n - 1) * k);
      expect(values(run.state)).toEqual([josephusSurvivor(level.values, k)]);
      expect(isComplete(run.state)).toBe(true);
    }
    expect(josephusSurvivor([1, 2, 3, 4, 5], 2)).toBe(3);
    expect(josephusSurvivor([1, 2, 3, 4, 5, 6, 7], 3)).toBe(4);
  });
});

describe('sortedRing — insert into a sorted circular list', () => {
  it('hands you the first value and walks to its gap', () => {
    const start = createState(sorted);
    expect(start.held).toBe(4);
    expect(start.nodes[4]!.value).toBe(6);
    expect(gapFits(start, 0)).toBe(false);
    expect(refused(sorted, start, 'insert')).toBe('notTheGap');
    const at = walk(sorted, ['step']);
    expect(gapFits(at, 1)).toBe(true);
    expect(refused(sorted, at, 'step')).toBe('passedGap');
    const linked = walk(sorted, ['insert'], at);
    expect(values(linked)).toEqual([3, 5, 6, 8, 1]);
    expect(linked.held).toBe(5);
    expect(linked.nodes[5]!.value).toBe(9);
    expect(linked.cur).toBe(0);
  });

  it('finds the max-to-min seam for values off either end', () => {
    const level = { ...sorted, inserts: [9, 0] };
    const run = simulateCanonical(level);
    expect(values(run.state)).toEqual([3, 5, 8, 9, 0, 1]);
    expect(run.actions).toBe(2 + 1 + 3 + 1);
  });

  it('inserts beside the head after a full loop when no gap exists', () => {
    const level = { ...sorted, values: [4, 4, 4], inserts: [7] };
    let state = createState(level);
    for (let i = 0; i < 3; i += 1) {
      expect(refused(level, state, 'insert')).toBe('notTheGap');
      state = walk(level, ['step'], state);
    }
    expect(refused(level, state, 'step')).toBe('loopDone');
    const done = walk(level, ['insert'], state);
    expect(isComplete(done)).toBe(true);
    expect(done.size).toBe(4);
    expect(values(done)).toEqual([4, 7, 4, 4]);
  });

  it('keeps the ring sorted around exactly one seam after every insert', () => {
    const run = simulateCanonical(sorted);
    const order = values(run.state);
    expect(order).toHaveLength(sorted.values.length + sorted.inserts!.length);
    const descents = order.filter((v, i) => v > order[(i + 1) % order.length]!).length;
    expect(descents).toBeLessThanOrEqual(1);
    expect(run.actions).toBe(12);
  });
});

describe('lru — hash map + doubly linked list', () => {
  it('starts as two sentinels and no walk key', () => {
    const start = createState(lru);
    expect(start.next[LRU_HEAD]).toBe(LRU_TAIL);
    expect(start.prev[LRU_TAIL]).toBe(LRU_HEAD);
    expect(refused(lru, start, 'step')).toBe('noWalk');
    expect(refused(lru, start, 'unlink')).toBe('sentinelCut');
  });

  it('a put on a new key is hold, insert behind the head, back write', () => {
    expect(refused(lru, createState(lru), 'insert')).toBe('nothingHeld');
    expect(refused(lru, createState(lru), 'jump')).toBe('notInMap');
    expect(refused(lru, createState(lru), 'miss')).toBe('notAGet');
    const held = walk(lru, ['hold']);
    expect(held.held).toBe(2);
    expect(held.map[1]).toBe(2);
    expect(refused(lru, held, 'hold')).toBe('holding');
    expect(refused(lru, held, 'jump')).toBe('holding');
    const inserted = walk(lru, ['insert'], held);
    expect(inserted.next[LRU_HEAD]).toBe(2);
    expect(inserted.next[2]).toBe(LRU_TAIL);
    expect(inserted.back).toEqual({ node: LRU_TAIL, expect: 2, why: 'insert' });
    expect(inserted.opIndex).toBe(0);
    const settled = walk(lru, ['back'], inserted);
    expect(settled.prev[LRU_TAIL]).toBe(2);
    expect(settled.opIndex).toBe(1);
  });

  it('a get hit jumps by the map, lifts the node and re-hooks it at the front', () => {
    const two = walk(lru, ['hold', 'insert', 'back', 'hold', 'insert', 'back']);
    expect(values(two)).toEqual([20, 10]);
    expect(refused(lru, two, 'miss')).toBe('keyPresent');
    expect(refused(lru, two, 'hold')).toBe('notAPut');
    const rePut: SpliceLevel = {
      ...lru,
      ops: [...lru.ops!.slice(0, 2), { kind: 'put', key: 1, value: 11 }],
    };
    expect(refused(rePut, two, 'hold')).toBe('keyPresent');
    const jumped = walk(lru, ['jump'], two);
    expect(jumped.cur).toBe(two.map[1]);
    const lifted = walk(lru, ['unlink'], jumped);
    expect(lifted.held).toBe(two.map[1]);
    expect(lifted.size).toBe(1);
    expect(refused(lru, lifted, 'insert')).toBe('backOwed');
    const paid = walk(lru, ['back'], lifted);
    expect(refused(lru, paid, 'insert')).toBe('notFront');
    const done = walk(lru, ['front', 'insert', 'back'], paid);
    expect(values(done)).toEqual([10, 20]);
    expect(done.answers).toEqual([10]);
    expect(done.opIndex).toBe(3);
  });

  it('refuses lifting a node the live op did not ask for', () => {
    const two = walk(lru, ['hold', 'insert', 'back', 'hold', 'insert', 'back']);
    const onWrong = { ...two, cur: two.map[2]! };
    expect(refused(lru, onWrong, 'unlink')).toBe('wrongNode');
  });

  it('over capacity the only legal cut is tail.prev', () => {
    const full = walk(lru, [
      'hold',
      'insert',
      'back',
      'hold',
      'insert',
      'back',
      'jump',
      'unlink',
      'back',
      'front',
      'insert',
      'back',
    ]);
    expect(refused(lru, full, 'evict')).toBe('notOverCapacity');
    const over = walk(lru, ['hold', 'insert', 'back'], full);
    expect(over.size).toBe(3);
    expect(over.opIndex).toBe(3);
    expect(refused(lru, { ...over, cur: over.map[3]! }, 'unlink')).toBe('mustEvict');
    const evicted = walk(lru, ['evict', 'unlink', 'back'], over);
    expect(evicted.map[2]).toBeUndefined();
    expect(values(evicted)).toEqual([30, 10]);
    expect(evicted.opIndex).toBe(4);
    // The next get on the evicted key is a miss.
    expect(refused(lru, evicted, 'jump')).toBe('notInMap');
    const missed = walk(lru, ['miss'], evicted);
    expect(missed.answers).toEqual([10, null]);
    expect(isComplete(missed)).toBe(true);
  });

  it('a put on a present key overwrites the value and moves it to the front', () => {
    const level: SpliceLevel = {
      ...lru,
      ops: [
        { kind: 'put', key: 1, value: 10 },
        { kind: 'put', key: 2, value: 20 },
        { kind: 'put', key: 1, value: 11 },
        { kind: 'get', key: 1 },
      ],
    };
    const run = simulateCanonical(level);
    expect(values(run.state)).toEqual([11, 20]);
    expect(run.state.answers).toEqual([11]);
    expect(run.state.size).toBe(2);
  });

  it('matches the reference cache order and answers on every authored strip', () => {
    for (const level of LEVELS.filter((entry) => entry.mode === 'lru')) {
      const run = simulateCanonical(level);
      const reference = lruReference(level);
      expect(walkOrder(run.state).map((i) => run.state.nodes[i]!.key)).toEqual(reference.keys);
      expect(run.state.answers).toEqual(reference.answers);
      expect(run.state.size).toBeLessThanOrEqual(level.capacity!);
    }
  });
});

describe('the op strip', () => {
  it('reports the lru op as settled on the back write that finishes it', () => {
    const level: SpliceLevel = { ...lru, ops: [{ kind: 'put', key: 1, value: 10 }], capacity: 2 };
    const state = walk(level, ['hold', 'front', 'insert']);
    expect(state.opIndex).toBe(0);
    const paid = applyMove(level, state, 'back');
    expect(paid.ok && paid.settled).toBe(true);
    expect(paid.ok && paid.state.opIndex).toBe(1);
  });

  it('does not report the back write in the middle of an op as settled', () => {
    // Two puts settled, then the get hit: the back write after the lift leaves
    // the node in hand, so that op is not over until it is hooked in at front.
    const lifted = walk(lru, [
      'hold',
      'front',
      'insert',
      'back',
      'hold',
      'front',
      'insert',
      'back',
      'jump',
      'unlink',
    ]);
    expect(lifted.opIndex).toBe(2);
    const midway = applyMove(lru, lifted, 'back');
    expect(midway.ok && midway.settled).toBe(false);
    expect(midway.ok && midway.state.opIndex).toBe(2);
    const closing = walk(lru, ['front', 'insert'], midway.ok ? midway.state : lifted);
    const settled = applyMove(lru, closing, 'back');
    expect(settled.ok && settled.settled).toBe(true);
    expect(settled.ok && settled.state.opIndex).toBe(3);
  });
});

describe('canonical run', () => {
  it('pays the back write before anything else', () => {
    const owed = walk(kth, ['step', 'unlink']);
    expect(canonicalMove(kth, owed)).toBe('back');
  });

  it('throws on a level it cannot finish', () => {
    const stuck: SpliceLevel = { ...lru, ops: [{ kind: 'put', key: 1, value: 1 }], capacity: 0 };
    expect(() => simulateCanonical(stuck)).toThrow();
  });

  it('refuses every key once a level is settled', () => {
    const run = simulateCanonical(ring);
    for (const move of movesFor('josephus')) expect(refused(ring, run.state, move)).toBe('done');
  });
});

describe('keys that move nothing', () => {
  it('marks the three lru cursor keys a no-op when the cursor is already there', () => {
    const start = createState(lru);
    const onHead = applyMove(lru, start, 'front');
    expect(onHead.ok && onHead.noop).toBe(true);
    expect(onHead.ok && onHead.state.cur).toBe(LRU_HEAD);

    const two = walk(lru, ['hold', 'insert', 'back', 'hold', 'insert', 'back']);
    const jumped = applyMove(lru, two, 'jump');
    expect(jumped.ok && jumped.noop).toBeFalsy();
    const again = applyMove(lru, jumped.ok ? jumped.state : two, 'jump');
    expect(again.ok && again.noop).toBe(true);

    const over = walk(lru, ['jump', 'unlink', 'back', 'front', 'insert', 'back', 'hold'], two);
    const filled = walk(lru, ['front', 'insert', 'back'], over);
    expect(filled.size).toBeGreaterThan(lru.capacity!);
    const evicted = applyMove(lru, filled, 'evict');
    expect(evicted.ok && evicted.noop).toBeFalsy();
    const evictedAgain = applyMove(lru, evicted.ok ? evicted.state : filled, 'evict');
    expect(evictedAgain.ok && evictedAgain.noop).toBe(true);
  });

  it('never asks the canonical run for a key that moves nothing', () => {
    for (const level of LEVELS) {
      let state = createState(level);
      while (!isComplete(state)) {
        const result = applyMove(level, state, canonicalMove(level, state));
        expect(result.ok, level.id).toBe(true);
        if (!result.ok) break;
        expect(result.noop, level.id).toBeFalsy();
        state = result.state;
      }
    }
  });
});

describe('walk order', () => {
  it('reads a kth row from the first node still linked in', () => {
    const everyNode: SpliceLevel = { ...base, mode: 'kth', values: [10, 20, 30], k: 1 };
    const cutHead = walk(everyNode, ['unlink', 'back']);
    expect(values(cutHead)).toEqual([20, 30]);
    const cutTwo = walk(everyNode, ['unlink', 'back'], cutHead);
    expect(values(cutTwo)).toEqual([30]);
    const empty = walk(everyNode, ['unlink'], cutTwo);
    expect(values(empty)).toEqual([]);
    expect(isComplete(empty)).toBe(true);
  });
});
