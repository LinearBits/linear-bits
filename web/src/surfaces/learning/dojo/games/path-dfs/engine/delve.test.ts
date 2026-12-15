import { describe, expect, it } from 'vitest';
import {
  GRID_DIRS,
  LEVELS,
  LEVEL_IDS,
  allLeafPaths,
  allSimplePaths,
  applyMove,
  createState,
  gridBoard,
  isComplete,
  isReachable,
  isTarget,
  layerGraph,
  layoutTree,
  nextOpenSlot,
  pathNodes,
  simulateCanonical,
  type DelveLevel,
  type DelveMove,
  type DelveState,
} from './delve';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const base = { title: 't', objective: 'o', lesson: 'l', par: 99 };

/** 0→1, 0→2, 1→2, 1→3, 2→0 (back to the source), 2→3, 3→1 (back), 3→4 = dest. */
const paths: DelveLevel = {
  ...base,
  id: 'paths',
  mode: 'paths',
  shape: 'graph',
  nodes: [0, 1, 2, 3, 4].map((node) => ({ label: String(node), x: node, y: 0 })),
  adj: [[1, 2], [2, 3], [0, 3], [1, 4], []],
  source: 0,
  dest: 4,
};

/** 5 with children 3 and 8; 3 with children 1 and 4; 8 with a single (left) child 9. */
const leaves: DelveLevel = {
  ...base,
  id: 'leaves',
  mode: 'leaves',
  shape: 'tree',
  nodes: [5, 3, 8, 1, 4, 9].map((value, node) => ({ label: String(value), x: node, y: 0 })),
  adj: [[1, 2], [3, 4], [5], [], [], []],
  source: 0,
  dest: null,
};

const grid: DelveLevel = {
  ...base,
  id: 'grid',
  mode: 'first',
  shape: 'grid',
  ...gridBoard(['S..#', '.#..', '.#.#', '...D']),
};

function walk(level: DelveLevel, moves: DelveMove[], start = createState(level)): DelveState {
  let state = start;
  for (const move of moves) {
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`${move.kind} refused: ${result.reason}`);
    state = result.state;
  }
  return state;
}

function refusal(level: DelveLevel, state: DelveState, move: DelveMove) {
  const result = applyMove(level, state, move);
  if (result.ok) throw new Error(`${move.kind} was accepted`);
  return result;
}

const go = (slot: number): DelveMove => ({ kind: 'go', slot });
const act: DelveMove = { kind: 'act' };
const pop: DelveMove = { kind: 'pop' };

describe('delve engine', () => {
  it('starts with the source pushed and marked, and nothing recorded', () => {
    const state = createState(paths);
    expect(pathNodes(state)).toEqual([0]);
    expect(state.visited).toEqual([true, false, false, false, false]);
    expect(state.ledger).toEqual([]);
    expect(isComplete(state)).toBe(false);
  });

  it('pushes on descend and pops on return, unmarking the node it leaves', () => {
    const down = walk(paths, [go(1)]);
    expect(pathNodes(down)).toEqual([0, 1]);
    expect(down.visited[1]).toBe(true);
    // 1's exits are 2 then 3; 2 is open, so 2 is next.
    expect(nextOpenSlot(paths, down)).toBe(0);
    const deeper = walk(paths, [go(1)], down);
    expect(pathNodes(deeper)).toEqual([0, 1, 2]);
    // 2's exits: 0 is on the path (closed), 3 is open — the loop skips to slot 2.
    expect(nextOpenSlot(paths, deeper)).toBe(1);
    const through = walk(paths, [go(2), go(2), act, pop], deeper);
    expect(pathNodes(through)).toEqual([0, 1, 2, 3]);
    expect(through.visited[4]).toBe(false);
    expect(through.ledger).toEqual([[0, 1, 2, 3, 4]]);
  });

  it('refuses an exit into a node already on the path, and names the exit the loop tries instead', () => {
    const state = walk(paths, [go(1), go(1)]);
    const refused = refusal(paths, state, go(1));
    expect(refused.reason).toBe('edgeClosed');
    expect(refused.into).toBe(0);
    expect(refused.next).toBe(2);
    // Taking the open exit past a closed one reports the skip.
    const taken = applyMove(paths, state, go(2));
    expect(taken.ok && taken.skipped).toBe(1);
  });

  it('refuses exits out of order, already tried, or that do not exist', () => {
    const state = createState(paths);
    expect(refusal(paths, state, go(2)).reason).toBe('edgeOutOfOrder');
    expect(refusal(paths, state, go(3)).reason).toBe('noSuchEdge');
    expect(refusal(paths, state, go(3)).exits).toBe(2);
    const back = walk(paths, [go(1), go(1), go(2), go(2), act, pop, pop, pop]);
    expect(pathNodes(back)).toEqual([0, 1]);
    expect(refusal(paths, back, go(1)).reason).toBe('edgeTried');
    expect(nextOpenSlot(paths, back)).toBe(1);
  });

  it('refuses popping while an open exit is still untried', () => {
    const state = walk(paths, [go(1)]);
    const refused = refusal(paths, state, pop);
    expect(refused.reason).toBe('edgesLeft');
    expect(refused.next).toBe(1);
  });

  it('only records at a target, records once, and returns from the destination without descending', () => {
    expect(refusal(paths, createState(paths), act).reason).toBe('actOff');
    const atDest = walk(paths, [go(1), go(1), go(2), go(2)]);
    expect(isTarget(paths, 4)).toBe(true);
    expect(refusal(paths, atDest, pop).reason).toBe('actFirst');
    expect(refusal(paths, atDest, go(1)).reason).toBe('atTarget');
    const recorded = walk(paths, [act], atDest);
    expect(refusal(paths, recorded, act).reason).toBe('actTwice');
    expect(isComplete(recorded)).toBe(false);
  });

  it('a popped node is open again from another road — simple paths, not a visited sweep', () => {
    // 0→1→2→3→4 recorded, back to 1, then 1→3: 3 was popped so it is open; from
    // 3 the exit to 1 is closed (on path) and 4 is open.
    const state = walk(paths, [go(1), go(1), go(2), go(2), act, pop, pop, pop, go(2)]);
    expect(pathNodes(state)).toEqual([0, 1, 3]);
    expect(refusal(paths, state, go(1)).reason).toBe('edgeClosed');
    expect(nextOpenSlot(paths, state)).toBe(1);
  });

  it('finishes the all-paths walk when the source pops, with every simple path in loop order', () => {
    const run = simulateCanonical(paths);
    expect(isComplete(run.state)).toBe(true);
    expect(run.state.stack).toHaveLength(0);
    expect(run.state.ledger).toEqual(allSimplePaths(paths));
    expect(run.state.ledger).toEqual([
      [0, 1, 2, 3, 4],
      [0, 1, 3, 4],
      [0, 2, 3, 4],
    ]);
    expect(refusal(paths, run.state, go(1)).reason).toBe('done');
    // 10 pushes (0→2→3→1 is walked and dead-ends, since 1 is off the path by
    // then), 3 snapshots, 11 pops — the source's own pop ends the walk.
    expect(run.actions).toBe(24);
  });

  it('copies the buffer at every leaf of a tree and pops on every return', () => {
    const run = simulateCanonical(leaves);
    expect(run.state.ledger).toEqual(allLeafPaths(leaves));
    expect(run.state.ledger).toEqual([
      [0, 1, 3],
      [0, 1, 4],
      [0, 2, 5],
    ]);
    // 5 pushes, 3 copies, 6 pops.
    expect(run.actions).toBe(14);
    const atLeaf = walk(leaves, [go(1), go(1)]);
    expect(isTarget(leaves, 3)).toBe(true);
    expect(refusal(leaves, atLeaf, pop).reason).toBe('actFirst');
    expect(refusal(leaves, atLeaf, go(1)).reason).toBe('noSuchEdge');
    // An inner node is not a target, even after its left subtree is done.
    const inner = walk(leaves, [act, pop], atLeaf);
    expect(refusal(leaves, inner, act).reason).toBe('actOff');
    expect(refusal(leaves, inner, pop).reason).toBe('edgesLeft');
  });

  it('keeps visited marks on the first-path grid and ends the moment D is underfoot', () => {
    const run = simulateCanonical(grid);
    expect(isComplete(run.state)).toBe(true);
    expect(run.state.ledger).toHaveLength(1);
    const found = run.state.ledger[0]!;
    expect(found[0]).toBe(grid.source);
    expect(found[found.length - 1]).toBe(grid.dest);
    // The stack is handed back whole: it still holds the path.
    expect(pathNodes(run.state)).toEqual(found);
    // Every consecutive pair of the path is a grid step.
    for (let index = 1; index < found.length; index += 1) {
      expect(grid.adj[found[index - 1]!]).toContain(found[index]);
    }
    // The dead end at (1,3) was entered, popped, and stayed closed.
    const deadEnd = grid.nodes.findIndex((node) => node.label === '1,3');
    expect(found).not.toContain(deadEnd);
    expect(run.state.visited[deadEnd]).toBe(true);
    // 7 pushes, 1 pop, 1 hand-back.
    expect(run.actions).toBe(9);
  });

  it('orders grid exits right, down, left, up and drops walls from the exit list', () => {
    expect(GRID_DIRS).toEqual([
      [0, 1],
      [1, 0],
      [0, -1],
      [-1, 0],
    ]);
    const start = grid.nodes[grid.source]!;
    expect(start).toMatchObject({ x: 0, y: 0, label: '0,0' });
    const right = grid.nodes.findIndex((node) => node.label === '0,1');
    const down = grid.nodes.findIndex((node) => node.label === '1,0');
    expect(grid.adj[grid.source]).toEqual([right, down]);
    expect(grid.grid?.walls).toEqual([
      [0, 3],
      [1, 1],
      [2, 1],
      [2, 3],
    ]);
    expect(isReachable(grid)).toBe(true);
    const sealed: DelveLevel = { ...grid, ...gridBoard(['S#', '#D']) };
    expect(isReachable(sealed)).toBe(false);
    expect(() => gridBoard(['S..'])).toThrow();
  });

  it('a first-path walk that pops its source ends with nothing found', () => {
    const sealed: DelveLevel = { ...grid, ...gridBoard(['S.#', '.##', '##D']) };
    const run = simulateCanonical(sealed);
    expect(isComplete(run.state)).toBe(true);
    expect(run.state.ledger).toEqual([]);
  });

  it('lays graphs out by BFS depth and trees over their own leaves', () => {
    expect(layerGraph(paths.adj, 0).map(([column]) => column)).toEqual([0, 1, 1, 2, 3]);
    // An unreachable node has no depth, so it gets its own trailing column
    // instead of being drawn in the source's.
    expect(layerGraph([[2], [2], []], 0).map(([column]) => column)).toEqual([0, 2, 1]);
    const spots = layoutTree(leaves.adj, 0);
    // Three leaves, three columns: each parent sits over the middle of its kids.
    expect(spots.map(([across]) => across)).toEqual([1.25, 0.5, 2, 0, 1, 2]);
    expect(spots.map(([, depth]) => depth)).toEqual([0, 1, 1, 2, 2, 2]);
  });

  it('every authored level completes under the canonical run at exactly par', () => {
    expect(LEVEL_IDS).toEqual(['dv-01', 'dv-02', 'dv-03', 'dv-04', 'dv-05']);
    for (const level of LEVELS) {
      const run = simulateCanonical(level);
      expect(run.actions, level.id).toBe(level.par);
      expect(isComplete(run.state), level.id).toBe(true);
      expect(run.state.ledger.length, level.id).toBeGreaterThan(0);
      for (const exits of level.adj) expect(exits.length, level.id).toBeLessThanOrEqual(4);
      if (level.mode === 'paths') expect(run.state.ledger).toEqual(allSimplePaths(level));
      if (level.mode === 'leaves') expect(run.state.ledger).toEqual(allLeafPaths(level));
      if (level.mode === 'first') {
        expect(run.state.ledger).toHaveLength(1);
        expect(pathNodes(run.state)).toEqual(run.state.ledger[0]);
      }
    }
  });

  it('the authored ladder shows the loop closing on dv-03 and a dead end on dv-04', () => {
    const loop = getLevel('dv-03')!;
    const state = walk(loop, [go(1), go(1)]);
    expect(refusal(loop, state, go(1)).reason).toBe('edgeClosed');
    const room = getLevel('dv-04')!;
    const run = simulateCanonical(room);
    // actions = path length + 2 × pops, so a run longer than its path backed
    // out of at least one dead end.
    const found = run.state.ledger[0]!;
    expect(run.actions).toBeGreaterThan(found.length);
    expect((run.actions - found.length) % 2).toBe(0);
  });

  it('steps through the catalog in order', () => {
    expect(getLevel('dv-02')?.title).toBe('Every road to the gate');
  });
});
