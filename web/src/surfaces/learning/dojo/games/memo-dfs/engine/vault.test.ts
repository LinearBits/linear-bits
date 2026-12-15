import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  bruteLongest,
  bruteMatch,
  canonicalMove,
  createState,
  gridEdges,
  gridNodes,
  hasCycle,
  isComplete,
  isTopologicalOrder,
  memoLabel,
  nextEdge,
  regexLattice,
  ringNodes,
  runLengthLattice,
  simulateCanonical,
  topFrame,
  topoOrder,
  vaultAudit,
  type VaultLevel,
  type VaultMove,
  type VaultState,
} from './vault';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const topo = getLevel('mv-01')!;
const longest = getLevel('mv-02')!;
const clone = getLevel('mv-03')!;
const cycle = getLevel('mv-04')!;
const match = getLevel('mv-05')!;

const M = {
  n: { kind: 'next' } as VaultMove,
  d: { kind: 'descend' } as VaultMove,
  m: { kind: 'reuse' } as VaultMove,
  r: { kind: 'return' } as VaultMove,
  e: { kind: 'emit' } as VaultMove,
  c: { kind: 'cycle' } as VaultMove,
};

function walk(level: VaultLevel, keys: string, start?: VaultState): VaultState {
  let state = start ?? createState(level);
  for (const key of keys) {
    const result = applyMove(level, state, M[key as keyof typeof M]);
    if (!result.ok) throw new Error(`${key} refused at "${keys}": ${result.reason}`);
    state = result.state;
  }
  return state;
}

function refused(level: VaultLevel, state: VaultState, move: VaultMove): string {
  const result = applyMove(level, state, move);
  if (result.ok) throw new Error(`${move.kind} was accepted`);
  return result.reason;
}

describe('vault engine — authored ladder', () => {
  it('ships five levels in order', () => {
    expect(LEVEL_IDS).toEqual(['mv-01', 'mv-02', 'mv-03', 'mv-04', 'mv-05']);
  });

  it.each(LEVELS.map((level) => [level.id, level] as const))(
    '%s completes under the canonical run in exactly par actions',
    (_id, level) => {
      const run = simulateCanonical(level);
      expect(run.actions).toBe(level.par);
      expect(isComplete(run.state)).toBe(true);
      expect(vaultAudit(level)).toBeNull();
      expect(level.lesson.length).toBeGreaterThan(40);
    },
  );

  it.each(LEVELS.map((level) => [level.id, level] as const))(
    '%s enters every node at most once and consumes every edge at most once',
    (_id, level) => {
      let state = createState(level);
      const entered = new Array<number>(level.nodes.length).fill(0);
      while (!isComplete(state)) {
        const move = canonicalMove(level, state)!;
        const result = applyMove(level, state, move);
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        if (result.kind === 'descend' || result.kind === 'next') {
          const opened = result.target ?? result.node;
          entered[opened] = (entered[opened] ?? 0) + 1;
        }
        state = result.state;
      }
      expect(Math.max(...entered)).toBeLessThanOrEqual(1);
      const edgeCount = level.edges.reduce((sum, list) => sum + list.length, 0);
      expect(Object.keys(state.consumed).length).toBeLessThanOrEqual(edgeCount);
      expect(state.stack.length === 0 || state.cycle !== null).toBe(true);
    },
  );
});

describe('vault engine — the walk itself (topo)', () => {
  it('follows the textbook sequence and reverses the finish list into a topological order', () => {
    // A→B→D, D returns, B returns, A→C, C reads D, C returns, A returns; then E reads A.
    const state = walk(topo, 'nddrrdmrrnmr');
    expect(state.done).toBe(true);
    expect(state.finish.map((node) => topo.nodes[node]!.label)).toEqual(['D', 'B', 'C', 'A', 'E']);
    expect(isTopologicalOrder(topo, topoOrder(state))).toBe(true);
    expect(memoLabel('topo', state.memo[3]!)).toBe('f1');
  });

  it('refuses every key that is not what the recursion does next', () => {
    const empty = createState(topo);
    expect(refused(topo, empty, M.d)).toBe('stackEmpty');
    expect(refused(topo, empty, M.r)).toBe('stackEmpty');
    expect(refused(topo, empty, M.m)).toBe('stackEmpty');

    const onA = walk(topo, 'n');
    expect(refused(topo, onA, M.n)).toBe('stackBusy');
    expect(refused(topo, onA, M.r)).toBe('edgesLeft');
    expect(refused(topo, onA, M.m)).toBe('targetWhite');
    expect(refused(topo, onA, M.e)).toBe('emitNotHere');
    expect(refused(topo, onA, M.c)).toBe('notCycleMode');

    const onD = walk(topo, 'ndd');
    expect(nextEdge(topo, onD)).toBeNull();
    expect(refused(topo, onD, M.d)).toBe('noEdgeLeft');

    // Back on A after the B subtree: the next edge points at C (white), and
    // after C is entered its edge points at D (black).
    const onC = walk(topo, 'nddrrd');
    expect(refused(topo, onC, M.d)).toBe('targetBlack');
    const result = applyMove(topo, onC, M.m);
    expect(result.ok && result.value).toBe(1);

    const done = walk(topo, 'nddrrdmrrnmr');
    expect(refused(topo, done, M.n)).toBe('done');
  });
});

describe('vault engine — longest increasing path', () => {
  it('stamps 1 + max over strictly-larger neighbours, matching brute force', () => {
    const run = simulateCanonical(longest);
    expect([...run.state.memo]).toEqual(bruteLongest(longest));
    expect(Math.max(...bruteLongest(longest))).toBe(6);
  });

  it('folds a vault read into the parent frame the same way a return does', () => {
    const values = [
      [1, 2],
      [4, 3],
    ];
    const level: VaultLevel = {
      ...longest,
      id: 'grid',
      nodes: gridNodes(values),
      edges: gridEdges(values),
      roots: [0, 1, 2, 3],
      par: 0,
    };
    // 1 → 2 → 3 → 4 is one chain; 1's second edge (down to 4) is then a read.
    expect(level.edges).toEqual([[1, 2], [3], [], [2]]);
    const state = walk(level, 'ndddrrr');
    expect([...state.memo]).toEqual([null, 3, 1, 2]);
    expect(nextEdge(level, state)?.target).toBe(2);
    const read = applyMove(level, state, M.m);
    expect(read.ok && read.value).toBe(1);
    if (!read.ok) return;
    expect(topFrame(read.state)?.best).toBe(3);
    const settled = walk(level, 'r', read.state);
    expect([...settled.memo]).toEqual([4, 3, 1, 2]);
    expect(isComplete(settled)).toBe(true);
    expect(simulateCanonical(level).actions).toBe(9);
  });

  it('only opens edges to strictly larger cells', () => {
    expect(
      gridEdges([
        [2, 2],
        [2, 2],
      ]),
    ).toEqual([[], [], [], []]);
  });
});

describe('vault engine — clone graph (memo on entry)', () => {
  it('refuses to touch a neighbour before the copy is in the vault', () => {
    const entered = walk(clone, 'n');
    expect(refused(clone, entered, M.d)).toBe('needEmit');
    expect(refused(clone, entered, M.m)).toBe('needEmit');
    expect(refused(clone, entered, M.r)).toBe('needEmit');
    const stamped = walk(clone, 'ne');
    expect(stamped.memo[0]).toBe(1);
    expect(refused(clone, stamped, M.e)).toBe('alreadyEmitted');
  });

  it('links an edge back to a GRAY node through its copy, because the copy already exists', () => {
    // 1 → 2, and 2's first edge points back at 1, whose frame is still open.
    const state = walk(clone, 'nede');
    expect(state.colour[0]).toBe(1);
    const result = applyMove(clone, state, M.m);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.target).toBe(0);
    expect(result.value).toBe(1);
    expect(refused(clone, state, M.d)).toBe('targetGray');
    expect(refused(clone, state, M.c)).toBe('notCycleMode');
  });

  it('allocates exactly one copy per node across the whole run', () => {
    const run = simulateCanonical(clone);
    expect(run.state.copies).toBe(clone.nodes.length);
    expect(new Set(run.state.memo).size).toBe(clone.nodes.length);
    expect(memoLabel('clone', run.state.memo[2]!)).toBe('#3');
  });
});

describe('vault engine — cycle detection', () => {
  it('flags the edge into a gray node and stops right there, like the real detector', () => {
    // A B D E settle; C reads D; roots B..E are black; F → G → (D read) → H → F gray.
    const state = walk(cycle, 'ndddrrrdmrrndmd');
    expect(state.colour[5]).toBe(1);
    expect(nextEdge(cycle, state)?.target).toBe(5);
    expect(refused(cycle, state, M.m)).toBe('grayIsCycle');
    expect(refused(cycle, state, M.d)).toBe('targetGray');
    expect(refused(cycle, state, M.r)).toBe('edgesLeft');
    const flagged = walk(cycle, 'c', state);
    expect(flagged.done).toBe(true);
    expect(flagged.cycle).toEqual({ from: 7, to: 5 });
    expect(cycle.edges[7]).toContain(5);
    expect(flagged.stack.length).toBeGreaterThan(0);
    expect(refused(cycle, flagged, M.r)).toBe('done');
    expect(simulateCanonical(cycle).actions).toBe(16);
  });

  it('refuses c on a target that is not gray, and names its colour', () => {
    const onA = walk(cycle, 'n');
    const white = applyMove(cycle, onA, M.c);
    expect(white.ok).toBe(false);
    if (white.ok) return;
    expect(white.reason).toBe('notGray');
    expect(white.value).toBe(0);
    const onC = walk(cycle, 'ndddrrrd');
    const black = applyMove(cycle, onC, M.c);
    expect(black.ok).toBe(false);
    if (black.ok) return;
    expect(black.reason).toBe('notGray');
    expect(black.value).toBe(2);
  });

  it('proves a loop-free board by returning every root black', () => {
    const dag: VaultLevel = {
      ...cycle,
      id: 'dag',
      edges: [[1, 2], [3], [3], [4], [], [6], [3, 7], []],
      par: 0,
    };
    expect(hasCycle(dag)).toBe(false);
    const run = simulateCanonical(dag);
    expect(run.state.cycle).toBeNull();
    expect(run.state.colour.every((colour) => colour === 2)).toBe(true);
    expect(vaultAudit({ ...dag, par: run.actions })).toBeNull();
    expect(hasCycle(cycle)).toBe(true);
  });
});

describe('vault engine — regex match (OR with short-circuit)', () => {
  it('lets a frame return early once a branch says yes, and refuses to search further', () => {
    let state = createState(match);
    let seen = false;
    while (!isComplete(state)) {
      const frame = topFrame(state);
      const edge = nextEdge(match, state);
      if (frame?.known && edge) {
        seen = true;
        expect(refused(match, state, M.d)).toBe('answerKnown');
        expect(refused(match, state, M.m)).toBe('answerKnown');
        const result = applyMove(match, state, M.r);
        expect(result.ok && result.value).toBe(1);
      }
      const result = applyMove(match, state, canonicalMove(match, state)!);
      if (!result.ok) throw new Error(result.reason);
      state = result.state;
    }
    expect(seen).toBe(true);
    expect(state.memo[match.roots[0]!]).toBe(1);
    expect(bruteMatch(match)).toBe(true);
    expect(memoLabel('match', 0)).toBe('no');
  });

  it('builds the (i, j) lattice a star opens: skip the pair first, then consume', () => {
    const lattice = regexLattice('a', 'a*');
    expect(lattice.nodes.map((node) => node.label)).toEqual(['0,0', '0,2', '1,0', '1,2']);
    expect(lattice.edges[0]).toEqual([1, 2]);
    expect(lattice.nodes[3]!.accept).toBe(true);
    expect(lattice.nodes[1]!.accept).toBeFalsy();
    const level: VaultLevel = { ...match, id: 'tiny', ...lattice, par: 0 };
    const run = simulateCanonical(level);
    expect(run.state.memo[0]).toBe(1);
    expect(vaultAudit({ ...level, par: run.actions })).toBeNull();
  });

  it('builds the (i, j, diff) states of the two-encodings check', () => {
    const lattice = runLengthLattice('2', 'ab');
    const level: VaultLevel = { ...match, id: 'rl', ...lattice, par: 0 };
    expect(lattice.nodes[0]!.label).toBe('0,0,0');
    expect(bruteMatch(level)).toBe(true);
    const run = simulateCanonical(level);
    expect(run.state.memo[0]).toBe(1);
    const no = runLengthLattice('1', 'ab');
    expect(bruteMatch({ ...level, ...no })).toBe(false);
    expect(
      lattice.nodes.every((node) => node.x >= 0 && node.x <= 1 && node.y >= 0 && node.y <= 1),
    ).toBe(true);
  });
});

describe('vault engine — boards that cannot settle', () => {
  it('throws on a stamp-on-return board with a loop, and the audit names it', () => {
    const looped: VaultLevel = {
      ...topo,
      id: 'loop',
      nodes: ringNodes(['A', 'B']),
      edges: [[1], [0]],
      roots: [0, 1],
      par: 4,
    };
    expect(() => simulateCanonical(looped)).toThrow(/gray hit/);
    expect(vaultAudit(looped)).toMatch(/gray hit/);
    expect(vaultAudit({ ...topo, par: topo.par + 1 })).toMatch(/par/);
    expect(vaultAudit({ ...topo, roots: [] })).toBe('no roots');
    expect(vaultAudit({ ...topo, edges: [[9], [], [], [], []] })).toMatch(/missing node/);
  });
});
