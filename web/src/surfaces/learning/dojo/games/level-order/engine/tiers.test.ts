import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  canonicalMove,
  createState,
  depthOf,
  expectedRows,
  isComplete,
  levelsOf,
  owedChildren,
  parentIndex,
  simulateCanonical,
  type TiersLevel,
  type TiersMove,
  type TiersState,
} from './tiers';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

/**
 *        1
 *      /   \
 *     2     3
 *      \   /
 *       4 5
 */
const base: TiersLevel = {
  id: 'test',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'levels',
  arity: 'binary',
  nodes: [
    { value: 1, children: [1, 2] },
    { value: 2, children: [null, 3] },
    { value: 3, children: [4, null] },
    { value: 4, children: [null, null] },
    { value: 5, children: [null, null] },
  ],
  par: 99,
};

const zig: TiersLevel = { ...base, mode: 'zigzag' };
const side: TiersLevel = { ...base, mode: 'sideview' };

const wide: TiersLevel = {
  ...base,
  arity: 'nary',
  nodes: [
    { value: 1, children: [1, 2, 3] },
    { value: 2, children: [4] },
    { value: 3, children: [] },
    { value: 4, children: [5, 6] },
    { value: 5, children: [] },
    { value: 6, children: [] },
    { value: 7, children: [] },
  ],
};

function walk(level: TiersLevel, moves: TiersMove[], from = createState(level)): TiersState {
  let state = from;
  for (const move of moves) {
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`${move.kind} refused: ${result.reason}`);
    state = result.state;
  }
  return state;
}

function refused(level: TiersLevel, state: TiersState, move: TiersMove): string {
  const result = applyMove(level, state, move);
  if (result.ok) throw new Error(`${move.kind} was accepted`);
  return result.reason;
}

const pop: TiersMove = { kind: 'pop' };
const left: TiersMove = { kind: 'push', slot: 'left' };
const right: TiersMove = { kind: 'push', slot: 'right' };
const child: TiersMove = { kind: 'pushChild' };
const close: TiersMove = { kind: 'close' };
const record: TiersMove = { kind: 'record' };
const toggle: TiersMove = { kind: 'toggle' };

describe('tiers tree helpers', () => {
  it('knows parents, depths and levels', () => {
    expect(parentIndex(base.nodes, 0)).toBeNull();
    expect(parentIndex(base.nodes, 3)).toBe(1);
    expect(depthOf(base.nodes, 4)).toBe(2);
    expect(levelsOf(base.nodes)).toEqual([[0], [1, 2], [3, 4]]);
    expect(levelsOf(wide.nodes)).toEqual([[0], [1, 2, 3], [4, 5, 6]]);
  });

  it('computes the answer each mode owes', () => {
    expect(expectedRows(base)).toEqual([[1], [2, 3], [4, 5]]);
    expect(expectedRows(zig)).toEqual([[1], [3, 2], [4, 5]]);
    expect(expectedRows(side)).toEqual([[1], [3], [5]]);
  });
});

describe('tiers level order', () => {
  it('starts with the root snapshotted as a level of one', () => {
    const state = createState(base);
    expect(state.queue).toEqual([0]);
    expect(state.sz).toBe(1);
    expect(state.row).toEqual([null]);
    expect(isComplete(state)).toBe(false);
  });

  it('pops the head, pushes children left then right, closes on the snapshot', () => {
    let state = walk(base, [pop]);
    expect(state.queue).toEqual([]);
    expect(state.current).toBe(0);
    expect(owedChildren(base, state)).toEqual([1, 2]);
    state = walk(base, [left, right], state);
    expect(state.queue).toEqual([1, 2]);
    expect(state.current).toBeNull();
    state = walk(base, [close], state);
    expect(state.rows).toEqual([[1]]);
    expect(state.sz).toBe(2);
    expect(state.row).toEqual([null, null]);
    expect(state.level).toBe(1);
  });

  it('refuses a pop while the last node still owes children', () => {
    const state = walk(base, [pop]);
    expect(refused(base, state, pop)).toBe('childrenOwed');
    expect(refused(base, state, close)).toBe('childrenOwed');
  });

  it('refuses the right child before the left one, and pushes that exist twice', () => {
    const state = walk(base, [pop]);
    expect(refused(base, state, right)).toBe('leftFirst');
    const after = walk(base, [left], state);
    expect(refused(base, after, left)).toBe('leftPushed');
  });

  it('refuses a push of a child that is not there', () => {
    const state = walk(base, [pop, left, right, close, pop]);
    expect(state.current).toBe(1);
    expect(refused(base, state, left)).toBe('noLeftChild');
    const done = walk(base, [right], state);
    expect(done.current).toBeNull();
    expect(refused(base, done, right)).toBe('nothingPopped');
  });

  it('refuses a pop past the snapshot and a close before it', () => {
    const state = walk(base, [pop, left, right, close, pop, right]);
    expect(refused(base, state, close)).toBe('levelShort');
    const spent = walk(base, [pop, left], state);
    expect(spent.popped).toBe(2);
    expect(refused(base, spent, pop)).toBe('snapshotSpent');
  });

  it('refuses the n-ary key on a binary tree and the binary keys on an n-ary one', () => {
    expect(refused(base, walk(base, [pop]), child)).toBe('notNary');
    expect(refused(wide, walk(wide, [pop]), left)).toBe('notBinary');
  });

  it('pushes n-ary children one c at a time, in order', () => {
    let state = walk(wide, [pop]);
    expect(owedChildren(wide, state)).toEqual([1, 2, 3]);
    state = walk(wide, [child, child], state);
    expect(state.queue).toEqual([1, 2]);
    expect(state.current).toBe(0);
    state = walk(wide, [child], state);
    expect(state.current).toBeNull();
    expect(refused(wide, state, child)).toBe('nothingPopped');
    state = walk(wide, [close, pop, child], state);
    expect(refused(wide, state, child)).toBe('nothingPopped');
  });

  it('refuses record and toggle outside their modes', () => {
    const state = walk(base, [pop]);
    expect(refused(base, state, record)).toBe('notSideview');
    expect(refused(base, state, toggle)).toBe('notZigzag');
  });

  it('finishes when a close leaves the queue empty and refuses everything after', () => {
    const run = simulateCanonical(base);
    expect(isComplete(run.state)).toBe(true);
    expect(run.state.rows).toEqual(expectedRows(base));
    expect(run.actions).toBe(5 + 4 + 3);
    expect(refused(base, run.state, pop)).toBe('done');
  });
});

describe('tiers zigzag', () => {
  it('fills right-to-left levels from the far slot without changing the queue', () => {
    let state = walk(zig, [pop, left, right, close]);
    expect(state.toggled).toBe(false);
    expect(refused(zig, state, pop)).toBe('notToggled');
    state = walk(zig, [toggle], state);
    expect(state.leftToRight).toBe(false);
    expect(refused(zig, state, toggle)).toBe('alreadyToggled');
    state = walk(zig, [pop], state);
    expect(state.row).toEqual([null, 2]);
    expect(refused(zig, state, toggle)).toBe('levelOpen');
    state = walk(zig, [right, pop, left, close], state);
    expect(state.rows).toEqual([[1], [3, 2]]);
    expect(state.queue).toEqual([3, 4]);
  });

  it('costs one toggle per level after the first', () => {
    const run = simulateCanonical(zig);
    expect(run.state.rows).toEqual(expectedRows(zig));
    expect(run.actions).toBe(5 + 4 + 3 + 2);
  });
});

describe('tiers side view', () => {
  it('appends only the pop whose index is sz-1', () => {
    let state = walk(side, [pop, left, right]);
    expect(refused(side, state, close)).toBe('notRecorded');
    state = walk(side, [record], state);
    expect(refused(side, state, record)).toBe('alreadyRecorded');
    state = walk(side, [close, pop, right], state);
    expect(refused(side, state, record)).toBe('notLast');
    expect(refused(side, createState(side), record)).toBe('nothingPopped');
    state = walk(side, [pop, record, left, close], state);
    expect(state.rows).toEqual([[1], [3]]);
  });

  it('finds the rightmost node under the left subtree', () => {
    const run = simulateCanonical(LEVELS[4]!);
    expect(run.state.rows).toEqual([[6], [14], [17], [5]]);
    expect(run.state.rows).toEqual(expectedRows(LEVELS[4]!));
  });
});

describe('tiers authored ladder', () => {
  it('completes every level under the canonical run at exactly par', () => {
    for (const level of LEVELS) {
      const run = simulateCanonical(level);
      expect(isComplete(run.state), level.id).toBe(true);
      expect(run.actions, level.id).toBe(level.par);
      expect(run.state.rows, level.id).toEqual(expectedRows(level));
    }
  });

  it('never proposes a move the engine refuses', () => {
    for (const level of LEVELS) {
      let state = createState(level);
      while (!isComplete(state)) {
        const result = applyMove(level, state, canonicalMove(level, state));
        expect(result.ok, level.id).toBe(true);
        if (result.ok) state = result.state;
      }
    }
  });

  it('exposes ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(['lt-01', 'lt-02', 'lt-03', 'lt-04', 'lt-05']);
    expect(getLevel('lt-02')?.arity).toBe('nary');
  });

  it('treats an empty tree as already done', () => {
    const empty = { ...base, nodes: [] };
    expect(isComplete(createState(empty))).toBe(true);
  });
});
