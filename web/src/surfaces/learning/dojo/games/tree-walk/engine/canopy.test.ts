import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  createState,
  depthOf,
  isComplete,
  nextTarget,
  parentIndex,
  pathBetween,
  simulateCanonical,
  subtree,
  traversalSequence,
  type CanopyLevel,
} from './canopy';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const tree: CanopyLevel = {
  id: 'test',
  title: 't',
  objective: 'o',
  lesson: 'l',
  //      0(5)
  //   1(3)   2(9)
  //  3(2)
  nodes: [
    { value: 5, left: 1, right: 2 },
    { value: 3, left: 3, right: null },
    { value: 9, left: null, right: null },
    { value: 2, left: null, right: null },
  ],
  order: 'inorder',
  par: 99,
};

describe('canopy engine', () => {
  it('orders a tree three different ways', () => {
    expect(traversalSequence(tree.nodes, 'inorder')).toEqual([3, 1, 0, 2]);
    expect(traversalSequence(tree.nodes, 'preorder')).toEqual([0, 1, 3, 2]);
    expect(traversalSequence(tree.nodes, 'postorder')).toEqual([3, 1, 2, 0]);
  });

  it('knows parents, depths and subtrees', () => {
    expect(parentIndex(tree.nodes, 0)).toBeNull();
    expect(parentIndex(tree.nodes, 3)).toBe(1);
    expect(depthOf(tree.nodes, 3)).toBe(2);
    expect(subtree(tree.nodes, 1).sort()).toEqual([1, 3]);
  });

  it('walks the shortest path between any two nodes', () => {
    expect(pathBetween(tree.nodes, 0, 3)).toEqual(['left', 'left']);
    expect(pathBetween(tree.nodes, 3, 2)).toEqual(['up', 'up', 'right']);
    expect(pathBetween(tree.nodes, 2, 2)).toEqual([]);
  });

  it('refuses a move into a missing child and above the root', () => {
    const state = createState(tree);
    expect(applyMove(tree, state, 'up')).toEqual({ ok: false, reason: 'atRoot' });
    const atNine = applyMove(tree, state, 'right');
    expect(atNine.ok).toBe(true);
    if (!atNine.ok) return;
    expect(applyMove(tree, atNine.state, 'left')).toEqual({ ok: false, reason: 'noChild' });
  });

  it('accepts a visit only in traversal order, and never twice', () => {
    let state = createState(tree);
    expect(nextTarget(tree, state)).toBe(3);
    // The root is not first in inorder: its left subtree is unvisited.
    expect(applyMove(tree, state, 'visit')).toEqual({
      ok: false,
      reason: 'outOfOrder',
      expected: 3,
    });

    for (const move of pathBetween(tree.nodes, 0, 3)) {
      const result = applyMove(tree, state, move);
      expect(result.ok).toBe(true);
      if (result.ok) state = result.state;
    }
    const first = applyMove(tree, state, 'visit');
    expect(first.ok && first.kind).toBe('visit');
    if (!first.ok) return;
    state = first.state;
    expect(applyMove(tree, state, 'visit')).toEqual({ ok: false, reason: 'alreadyVisited' });
    expect(nextTarget(tree, state)).toBe(1);
  });

  it.each(LEVELS.map((level) => [level.id, level] as const))(
    '%s: the canonical walk finishes exactly at par',
    (_id, level) => {
      const run = simulateCanonical(level);
      expect(run.actions).toBe(level.par);
      expect(isComplete(level, run.state)).toBe(true);
      expect(run.state.visited).toEqual(traversalSequence(level.nodes, level.order));
    },
  );

  it.each(LEVELS.map((level) => [level.id, level] as const))(
    '%s: every node is reachable and has exactly one parent',
    (_id, level) => {
      expect(level.nodes.length).toBeGreaterThan(0);
      const parents = level.nodes.map((_, index) => parentIndex(level.nodes, index));
      expect(parents[0]).toBeNull();
      for (let index = 1; index < level.nodes.length; index += 1) {
        expect(parents[index], `node ${index}`).not.toBeNull();
      }
      expect(subtree(level.nodes, 0)).toHaveLength(level.nodes.length);
      expect(new Set(traversalSequence(level.nodes, level.order)).size).toBe(level.nodes.length);
    },
  );

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(LEVELS.map((level) => level.id));
    expect(getLevel('cw-01')?.order).toBe('inorder');
  });
});
