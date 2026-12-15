import { describe, expect, it } from 'vitest';
import {
  buildFoldArcadeLevels,
  foldRungEarned,
} from '@/surfaces/learning/dojo/problem-arcade/levels/foldLevels';
import type { ProblemArcadeSpec } from '@/surfaces/learning/dojo/problem-arcade/levels/arcadeSpec';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  canonicalMove,
  createState,
  expectedReturns,
  isComplete,
  leafRounds,
  ledgerTotal,
  simulateCanonical,
  trueDiameter,
  type FoldLevel,
  type FoldMove,
  type FoldNode,
  type FoldState,
} from './fold';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const bin = (value: number, left: number | null = null, right: number | null = null): FoldNode => ({
  value,
  children: [left, right],
});

/**
 *        5
 *      /   \
 *     3     8
 *    /       \
 *   1         9
 */
const level: FoldLevel = {
  id: 'test',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'height',
  arity: 'binary',
  nodes: [bin(5, 1, 2), bin(3, 3, null), bin(8, null, 4), bin(1), bin(9)],
  par: 99,
};

const withMode = (mode: FoldLevel['mode'], nodes = level.nodes): FoldLevel => ({
  ...level,
  mode,
  nodes,
});

function walk(start: FoldState, moves: FoldMove[], lv: FoldLevel = level): FoldState {
  let state = start;
  for (const move of moves) {
    const result = applyMove(lv, state, move);
    if (!result.ok) throw new Error(`${move.kind} refused: ${result.reason}`);
    state = result.state;
  }
  return state;
}

const d: FoldMove = { kind: 'descend' };
const h: FoldMove = { kind: 'child', slot: 0 };
const l: FoldMove = { kind: 'child', slot: 1 };
const ret: FoldMove = { kind: 'return' };
const minus: FoldMove = { kind: 'sentinel' };
const b: FoldMove = { kind: 'bump' };

describe('fold engine: the recursion as keys', () => {
  it('a descent is a call, a resolve is a return that pops to the parent', () => {
    let state = walk(createState(level), [d]);
    expect(state.cursor).toBe(1);
    state = walk(state, [d, ret]);
    // The leaf returned 1 and the cursor is back on its parent.
    expect(state.returned[3]).toBe(1);
    expect(state.cursor).toBe(1);
  });

  it('refuses to resolve a node while a child has not returned', () => {
    const state = createState(level);
    expect(applyMove(level, state, h)).toMatchObject({
      ok: false,
      reason: 'childPending',
      slot: 0,
    });
    expect(applyMove(level, state, ret)).toEqual({ ok: false, reason: 'hasChildren' });
    // Both children back, but the sibling still open: the postorder rule holds.
    const half = walk(state, [d, d, ret, h]);
    expect(half.returned[1]).toBe(2);
    expect(applyMove(level, half, h)).toMatchObject({ ok: false, reason: 'childPending', slot: 1 });
  });

  it('refuses a descent once every child has returned', () => {
    const state = walk(createState(level), [d, d, ret]);
    expect(applyMove(level, state, d)).toEqual({ ok: false, reason: 'allReturned' });
  });

  it('refuses naming a nil child, a missing slot, or a child that is not the tallest', () => {
    const state = walk(createState(level), [d, d, ret]);
    expect(applyMove(level, state, l)).toMatchObject({ ok: false, reason: 'nilChild', slot: 1 });
    expect(applyMove(level, state, { kind: 'child', slot: 2 })).toMatchObject({
      ok: false,
      reason: 'noSuchChild',
    });
    const lopsided: FoldLevel = withMode('height', [bin(5, 1, 2), bin(3, 3, null), bin(8), bin(1)]);
    const both = walk(createState(lopsided), [d, d, ret, h, d, ret], lopsided);
    expect(both.cursor).toBe(0);
    expect(applyMove(lopsided, both, l)).toMatchObject({
      ok: false,
      reason: 'notTallest',
      slot: 1,
      value: 1,
      other: 2,
    });
    expect(applyMove(lopsided, both, h)).toMatchObject({ ok: true, returned: 3 });
  });

  it('accepts either child when both returned the same height', () => {
    const even: FoldLevel = withMode('height', [bin(5, 1, 2), bin(3), bin(8)]);
    const state = walk(createState(even), [d, ret, d, ret], even);
    expect(applyMove(even, state, h)).toMatchObject({ ok: true, returned: 2 });
    expect(applyMove(even, state, l)).toMatchObject({ ok: true, returned: 2 });
  });

  it('keeps the −1 flag and the global bump out of folds that have none', () => {
    const state = walk(createState(level), [d, d]);
    expect(applyMove(level, state, minus)).toEqual({ ok: false, reason: 'noSentinel' });
    expect(applyMove(level, state, b)).toEqual({ ok: false, reason: 'noGlobal' });
  });

  it('refuses every key once the root has returned', () => {
    const run = simulateCanonical(level);
    expect(isComplete(run.state)).toBe(true);
    expect(applyMove(level, run.state, d)).toEqual({ ok: false, reason: 'done' });
  });
});

describe('fold engine: sum', () => {
  const sum = withMode('sum');

  it('assembles val + sum(L) + sum(R) from the ledger, one term per real child', () => {
    let state = walk(createState(sum), [d, d, ret], sum);
    expect(state.returned[3]).toBe(1);
    expect(applyMove(sum, state, ret)).toMatchObject({ ok: false, reason: 'termMissing', slot: 0 });
    state = walk(state, [h], sum);
    expect(ledgerTotal(sum, state, 1)).toBe(4);
    expect(applyMove(sum, state, h)).toMatchObject({ ok: false, reason: 'alreadyAdded', value: 1 });
    expect(applyMove(sum, state, l)).toMatchObject({ ok: false, reason: 'nilChild' });
    state = walk(state, [ret], sum);
    expect(state.returned[1]).toBe(4);
    expect(state.cursor).toBe(0);
  });

  it('refuses to add a term whose call is still open', () => {
    const state = walk(createState(sum), [d], sum);
    expect(applyMove(sum, state, h)).toMatchObject({ ok: false, reason: 'childPending', slot: 0 });
  });

  it('returns the whole tree total at the root', () => {
    const run = simulateCanonical(sum);
    expect(run.state.returned[0]).toBe(26);
    expect(expectedReturns(sum)).toEqual([26, 4, 17, 1, 9]);
    // Every non-root node is descended into once, added once, and returns once.
    expect(run.actions).toBe(3 * sum.nodes.length - 2);
  });
});

describe('fold engine: balance', () => {
  /**
   *        1
   *      /   \
   *     2     3
   *    /
   *   4
   *  /
   * 5
   */
  const skew = withMode('balanced', [
    bin(1, 1, 2),
    bin(2, 3, null),
    bin(3),
    bin(4, 4, null),
    bin(5),
  ]);

  it('returns −1 where |L − R| > 1, and refuses a height there', () => {
    const state = walk(createState(skew), [d, d, d, ret, h], skew);
    expect(state.cursor).toBe(1);
    expect(applyMove(skew, state, h)).toMatchObject({
      ok: false,
      reason: 'sentinelOwed',
      value: 2,
      other: 0,
    });
    expect(applyMove(skew, state, minus)).toMatchObject({ ok: true, returned: -1 });
  });

  it('short-circuits: once a child reports −1 the parent returns −1 without calling the rest', () => {
    const state = walk(createState(skew), [d, d, d, ret, h, minus], skew);
    expect(state.cursor).toBe(0);
    expect(applyMove(skew, state, d)).toMatchObject({
      ok: false,
      reason: 'sentinelOwed',
      flagged: 0,
    });
    expect(applyMove(skew, state, l)).toMatchObject({ ok: false, reason: 'sentinelOwed' });
    const done = walk(state, [minus], skew);
    expect(done.done).toBe(true);
    expect(done.returned[2]).toBeNull();
    expect(expectedReturns(skew)[0]).toBe(-1);
  });

  it('refuses the flag on a node that is balanced', () => {
    const fine = withMode('balanced');
    const state = walk(createState(fine), [d, d, ret], fine);
    expect(applyMove(fine, state, minus)).toMatchObject({
      ok: false,
      reason: 'balancedHere',
      value: 1,
      other: 0,
    });
    // Nil beside a leaf is a difference of 1: still balanced.
    expect(applyMove(fine, state, h)).toMatchObject({ ok: true, returned: 2 });
    expect(simulateCanonical(fine).state.returned[0]).toBe(3);
  });

  it('refuses the flag while a child is still open', () => {
    const state = walk(createState(skew), [d], skew);
    expect(applyMove(skew, state, minus)).toMatchObject({ ok: false, reason: 'childPending' });
  });
});

describe('fold engine: diameter', () => {
  const diam = withMode('diameter');

  it('requires the bump exactly where L + R beats best, and refuses it elsewhere', () => {
    let state = walk(createState(diam), [d, d, ret], diam);
    // A leaf bends nothing through it: 0 + 0 never beats best.
    expect(applyMove(diam, walk(createState(diam), [d, d], diam), b)).toMatchObject({
      ok: false,
      reason: 'noGain',
      value: 0,
      other: 0,
    });
    // Node 3 (left leaf 1, nil 0): L + R = 1 > 0, so the height return is owed a bump first.
    expect(applyMove(diam, state, h)).toMatchObject({
      ok: false,
      reason: 'bumpOwed',
      value: 1,
      other: 0,
    });
    state = walk(state, [b], diam);
    expect(state.best).toBe(1);
    expect(applyMove(diam, state, b)).toMatchObject({
      ok: false,
      reason: 'noGain',
      value: 1,
      other: 1,
    });
    state = walk(state, [h, d, d, ret], diam);
    // Node 8 (nil 0, leaf 1): L + R = 1 ties best — no bump, the global does not move.
    expect(applyMove(diam, state, b)).toMatchObject({ ok: false, reason: 'noGain' });
    state = walk(state, [l], diam);
    // Root: 2 + 2 = 4 > 1.
    expect(applyMove(diam, state, b)).toMatchObject({ ok: true, bumped: 4 });
  });

  it('refuses the bump while a child is still open', () => {
    const state = walk(createState(diam), [d], diam);
    expect(applyMove(diam, state, b)).toMatchObject({ ok: false, reason: 'childPending' });
  });

  it('ends with best equal to the true diameter and the root height returned', () => {
    const run = simulateCanonical(diam);
    expect(run.state.best).toBe(trueDiameter(diam));
    expect(run.state.best).toBe(4);
    expect(run.state.returned[0]).toBe(3);
  });
});

describe('fold engine: leaves', () => {
  const leaves = withMode('leaves');

  it('a leaf falls in round 0 and every node one round after its tallest child', () => {
    const run = simulateCanonical(leaves);
    expect(run.state.returned).toEqual([2, 1, 1, 0, 0]);
    expect(leafRounds(run.state.returned)).toEqual([[3, 4], [1, 2], [0]]);
  });

  it('refuses to name nil as the farthest leaf', () => {
    const state = walk(createState(leaves), [d, d, ret], leaves);
    expect(applyMove(leaves, state, l)).toMatchObject({ ok: false, reason: 'nilChild' });
    expect(applyMove(leaves, state, h)).toMatchObject({ ok: true, returned: 1 });
  });
});

describe('fold engine: N-ary', () => {
  const tree: FoldLevel = {
    ...level,
    arity: 'nary',
    nodes: [
      { value: 1, children: [1, 2, 3] },
      { value: 2, children: [] },
      { value: 3, children: [4] },
      { value: 4, children: [] },
      { value: 5, children: [] },
    ],
  };

  it('names children by slot and returns 1 + the tallest of any number of them', () => {
    const state = walk(
      createState(tree),
      [d, ret, d, d, ret, { kind: 'child', slot: 0 }, d, ret],
      tree,
    );
    expect(state.cursor).toBe(0);
    expect(applyMove(tree, state, { kind: 'child', slot: 3 })).toMatchObject({
      ok: false,
      reason: 'noSuchChild',
    });
    expect(applyMove(tree, state, { kind: 'child', slot: 0 })).toMatchObject({
      ok: false,
      reason: 'notTallest',
      value: 1,
      other: 2,
    });
    expect(applyMove(tree, state, { kind: 'child', slot: 1 })).toMatchObject({
      ok: true,
      returned: 3,
    });
  });

  it('costs one call and one return per node', () => {
    expect(simulateCanonical(tree).actions).toBe(2 * tree.nodes.length - 1);
  });
});

describe('fold levels', () => {
  it('has five levels with the pf- prefix', () => {
    expect(LEVELS).toHaveLength(5);
    expect(LEVEL_IDS).toEqual(['pf-01', 'pf-02', 'pf-03', 'pf-04', 'pf-05']);
    expect(getLevel('pf-01')?.mode).toBe('height');
  });

  it.each(LEVELS)('$id completes under the canonical fold at exactly par', (lv) => {
    const run = simulateCanonical(lv);
    expect(run.actions).toBe(lv.par);
    expect(isComplete(run.state)).toBe(true);
    const expected = expectedReturns(lv);
    expect(run.state.returned[0]).toBe(expected[0]);
    // Every node that returned returned what the recipe says it returns.
    run.state.returned.forEach((value, index) => {
      if (value !== null) expect(value, `${lv.id} node ${index}`).toBe(expected[index]);
    });
    if (lv.mode === 'diameter') expect(run.state.best).toBe(trueDiameter(lv));
    if (lv.arity === 'binary') for (const node of lv.nodes) expect(node.children).toHaveLength(2);
    if (lv.arity === 'nary') for (const node of lv.nodes) expect(node.children).not.toContain(null);
  });

  it('the balance level really meets an imbalance and skips a subtree by the flag', () => {
    const run = simulateCanonical(getLevel('pf-04')!);
    expect(run.state.returned[0]).toBe(-1);
    expect(run.state.returned.filter((value) => value === null).length).toBeGreaterThan(0);
  });

  it('never proposes a move it then refuses', () => {
    for (const lv of LEVELS) {
      let state = createState(lv);
      for (let guard = 0; guard < 200 && !state.done; guard += 1) {
        const result = applyMove(lv, state, canonicalMove(lv, state));
        expect(result.ok, lv.id).toBe(true);
        if (result.ok) state = result.state;
      }
      expect(state.done).toBe(true);
    }
  });
});

describe('fold arcade ladders', () => {
  const spec = (
    pluginId: string,
    difficulty: ProblemArcadeSpec['difficulty'],
  ): ProblemArcadeSpec => ({
    pluginId,
    title: 'Some tree problem',
    difficulty,
    pattern: 'Post-order height',
    statement: 'Compute the height of the tree.',
    invariant: 'Each active node is a subtree with a known parent.',
    nextMove: 'nil->0; return 1+max(L,R).',
    guardrail: 'Do not return before the children have.',
    proof: 'Each node returns exactly once.',
  });

  it.each([
    ['prep-trees-get-height', 'height', 'binary'],
    ['prep-trees-nary-tree-height', 'height', 'nary'],
    ['prep-trees-sum-of-nodes', 'sum', 'binary'],
    ['prep-trees-is-balanced', 'balanced', 'binary'],
    ['prep-trees-get-diameter', 'diameter', 'binary'],
    ['prep-trees-find-leaves-of-binary-tree', 'leaves', 'binary'],
  ] as const)('%s plays its own recipe (%s, %s) on five solvable rungs', (id, mode, arity) => {
    const levels = buildFoldArcadeLevels(spec(id, 'Medium'));
    expect(levels).toHaveLength(5);
    for (const lv of levels) {
      expect(lv.mode).toBe(mode);
      expect(lv.arity).toBe(arity);
      const run = simulateCanonical(lv);
      expect(run.actions).toBe(lv.par);
      expect(lv.par).toBeGreaterThanOrEqual(3);
      expect(lv.par).toBeLessThanOrEqual(30);
      expect(run.state.returned[0]).toBe(expectedReturns(lv)[0]);
    }
    expect(buildFoldArcadeLevels(spec(id, 'Medium'))).toEqual(levels);
  });

  it('grows the board with the difficulty', () => {
    const easy = buildFoldArcadeLevels(spec('prep-trees-get-height', 'Easy'));
    const hard = buildFoldArcadeLevels(spec('prep-trees-get-height', 'Hard'));
    expect(hard[4]!.nodes.length).toBeGreaterThan(easy[4]!.nodes.length);
  });
});

describe('fold arcade ladders earn their titles', () => {
  const spec = (pluginId: string): ProblemArcadeSpec => ({
    pluginId,
    title: 'Some tree problem',
    difficulty: 'Medium',
    pattern: 'Post-order height',
    statement: 'Compute the height of the tree.',
    invariant: 'Each active node is a subtree with a known parent.',
    nextMove: 'Return 1 + the tallest child.',
    guardrail: 'Do not return before the children have.',
    proof: 'Each node returns exactly once.',
  });
  const arity = (nodes: FoldNode[]) =>
    nodes.map((node) => node.children.filter((c) => c !== null).length);

  it('every rung of every routed problem draws the board its title names', () => {
    for (const id of [
      'prep-trees-get-height',
      'prep-trees-nary-tree-height',
      'prep-trees-sum-of-nodes',
      'prep-trees-is-balanced',
      'prep-trees-get-diameter',
      'prep-trees-find-leaves-of-binary-tree',
    ]) {
      const s = spec(id);
      buildFoldArcadeLevels(s).forEach((lv, index) => {
        expect(foldRungEarned(s, index, lv.nodes), `${id} rung ${index + 1} "${lv.title}"`).toBe(
          true,
        );
      });
    }
  });

  it('"Nil counts 0" and "Nil is not a leaf" sit a nil beside a real child', () => {
    for (const id of ['prep-trees-get-height', 'prep-trees-find-leaves-of-binary-tree']) {
      const rung = buildFoldArcadeLevels(spec(id))[2]!;
      expect(rung.title).toMatch(/^Nil/);
      expect(arity(rung.nodes)).toContain(1);
    }
  });

  it('"Two terms in the ledger" has a node with two real children', () => {
    const rung = buildFoldArcadeLevels(spec('prep-trees-sum-of-nodes'))[1]!;
    expect(rung.title).toBe('Two terms in the ledger');
    expect(arity(rung.nodes)).toContain(2);
  });

  it('"Nothing undoes a −1" leaves a subtree uncalled behind the flag', () => {
    const rung = buildFoldArcadeLevels(spec('prep-trees-is-balanced'))[3]!;
    expect(rung.title).toBe('Nothing undoes a −1');
    const run = simulateCanonical(rung);
    expect(run.state.returned.filter((value) => value === null).length).toBeGreaterThan(0);
  });

  it('the N-ary ladder never talks about nil and names a node with three or more children', () => {
    const levels = buildFoldArcadeLevels(spec('prep-trees-nary-tree-height'));
    for (const lv of levels) {
      expect(lv.title.toLowerCase()).not.toContain('nil');
      expect(lv.lesson.toLowerCase()).not.toContain('nil');
      expect(lv.objective).toContain('-node N-ary tree');
    }
    expect(Math.max(...arity(levels[2]!.nodes))).toBeGreaterThanOrEqual(3);
  });
});
