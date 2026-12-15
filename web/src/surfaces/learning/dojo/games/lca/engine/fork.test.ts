import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  ancestorPath,
  applyMove,
  createState,
  declaresFork,
  depthOf,
  distanceOf,
  expectedVerdict,
  foldSequence,
  isComplete,
  lcaOf,
  nextToDeclare,
  parentIndex,
  pathBetween,
  simulateCanonical,
  subtree,
  type ForkLevel,
  type ForkMove,
  type ForkState,
} from './fork';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

//        0(5)
//    1(3)     2(9)
//  3(2) 4(4)
const shape = [
  { value: 5, children: [1, 2] },
  { value: 3, children: [3, 4] },
  { value: 9, children: [] },
  { value: 2, children: [] },
  { value: 4, children: [] },
];

const level = (over: Partial<ForkLevel> = {}): ForkLevel => ({
  id: 'test',
  title: 't',
  objective: 'o',
  lesson: 'l',
  nodes: shape.map((node) => ({ ...node, children: [...node.children] })),
  targets: [3, 4],
  fold: 'stop',
  legs: false,
  par: 99,
  ...over,
});

/**
 * What a node must hand back, from ancestry alone — no engine call. Under the
 * binary recipe a marked node inside another marked node's subtree never gets to
 * report, so it does not count towards its ancestors; under the n-ary one every
 * marked node in the subtree counts, this node included.
 */
function structuralVerdict(lvl: ForkLevel, index: number): 'nil' | 'hit' | 'fork' {
  const below = subtree(lvl.nodes, index);
  if (lvl.fold === 'stop') {
    if (lvl.targets.includes(index)) return 'hit';
    const visible = lvl.targets.filter(
      (target) =>
        below.includes(target) &&
        !lvl.targets.some(
          (other) =>
            other !== target && ancestorPath(lvl.nodes, target).slice(0, -1).includes(other),
        ),
    );
    return visible.length >= 2 ? 'fork' : visible.length === 1 ? 'hit' : 'nil';
  }
  const hits = lvl.targets.filter((target) => below.includes(target)).length;
  return hits >= 2 ? 'fork' : hits === 1 ? 'hit' : 'nil';
}

function play(lvl: ForkLevel, moves: ForkMove[]): ForkState {
  let state = createState(lvl);
  for (const move of moves) {
    const result = applyMove(lvl, state, move);
    if (!result.ok) throw new Error(`refused ${JSON.stringify(move)}: ${result.reason}`);
    state = result.state;
  }
  return state;
}

const child = (index: number): ForkMove => ({ kind: 'child', index });
const up: ForkMove = { kind: 'up' };
const declare = (verdict: 'nil' | 'hit' | 'fork'): ForkMove => ({ kind: 'declare', verdict });
const seal: ForkMove = { kind: 'seal' };

describe('fork engine', () => {
  it('knows parents, depths, ancestors and subtrees', () => {
    const nodes = level().nodes;
    expect(parentIndex(nodes, 0)).toBeNull();
    expect(parentIndex(nodes, 4)).toBe(1);
    expect(depthOf(nodes, 4)).toBe(2);
    expect(ancestorPath(nodes, 4)).toEqual([0, 1, 4]);
    expect(subtree(nodes, 1).sort()).toEqual([1, 3, 4]);
  });

  it('finds the lowest common ancestor by ancestry', () => {
    expect(lcaOf(level({ targets: [3, 4] }))).toBe(1);
    expect(lcaOf(level({ targets: [3, 2] }))).toBe(0);
    expect(lcaOf(level({ targets: [1, 4] }))).toBe(1);
  });

  it('folds in postorder, and the stop recipe never enters a target', () => {
    expect(foldSequence(level({ fold: 'count', targets: [1, 2] }))).toEqual([3, 4, 1, 2, 0]);
    expect(foldSequence(level({ fold: 'stop', targets: [1, 2] }))).toEqual([1, 2, 0]);
  });

  it('walks the shortest path between any two nodes with child picks and climbs', () => {
    const nodes = level().nodes;
    expect(pathBetween(nodes, 0, 4)).toEqual([child(0), child(1)]);
    expect(pathBetween(nodes, 3, 2)).toEqual([up, up, child(1)]);
    expect(pathBetween(nodes, 2, 2)).toEqual([]);
  });

  it('refuses a missing child and climbing above the root', () => {
    const lvl = level();
    const state = createState(lvl);
    expect(applyMove(lvl, state, up)).toEqual({ ok: false, reason: 'atRoot' });
    expect(applyMove(lvl, state, child(2))).toEqual({ ok: false, reason: 'noChild', count: 2 });
    expect(applyMove(lvl, { ...state, cursor: 2 }, child(0))).toEqual({
      ok: false,
      reason: 'noChild',
      count: 0,
    });
  });

  it('demands the postorder: children report before a parent, left before right', () => {
    const lvl = level({ fold: 'count', targets: [3, 2] });
    const atRoot = createState(lvl);
    expect(applyMove(lvl, atRoot, declare('nil'))).toEqual({
      ok: false,
      reason: 'childrenPending',
      expected: 3,
    });
    const atRight = play(lvl, [child(1)]);
    expect(applyMove(lvl, atRight, declare('nil'))).toEqual({
      ok: false,
      reason: 'outOfOrder',
      expected: 3,
    });
    expect(nextToDeclare(lvl, atRight)).toBe(3);
  });

  it('refuses the wrong verdict and says how many hits the node holds', () => {
    const lvl = level({ fold: 'stop', targets: [3, 4] });
    const atLeaf = play(lvl, [child(0), child(0)]);
    expect(applyMove(lvl, atLeaf, declare('nil'))).toEqual({
      ok: false,
      reason: 'wrongVerdict',
      expected: 'hit',
      hits: 1,
    });
    const bothIn = play(lvl, [
      child(0),
      child(0),
      declare('hit'),
      up,
      child(1),
      declare('hit'),
      up,
    ]);
    expect(expectedVerdict(lvl, bothIn.verdicts, 1)).toBe('fork');
    expect(applyMove(lvl, bothIn, declare('hit'))).toEqual({
      ok: false,
      reason: 'wrongVerdict',
      expected: 'fork',
      hits: 2,
    });
    expect(applyMove(lvl, bothIn, declare('nil'))).toMatchObject({
      ok: false,
      reason: 'wrongVerdict',
    });
  });

  it('refuses declaring a node twice', () => {
    const lvl = level({ fold: 'count', targets: [3, 2] });
    const state = play(lvl, [child(0), child(0), declare('hit')]);
    expect(applyMove(lvl, state, declare('hit'))).toEqual({ ok: false, reason: 'alreadyDeclared' });
  });

  it('ends the fold at the fork and settles the answer', () => {
    const lvl = level({ fold: 'stop', targets: [3, 4] });
    const state = play(lvl, [
      child(0),
      child(0),
      declare('hit'),
      up,
      child(1),
      declare('hit'),
      up,
      declare('fork'),
    ]);
    expect(state.lca).toBe(1);
    expect(state.phase).toBe('done');
    expect(isComplete(state)).toBe(true);
    // Nothing above the fork ever got a turn.
    expect(state.verdicts[0]).toBeNull();
    expect(applyMove(lvl, state, up)).toEqual({ ok: false, reason: 'done' });
  });

  it('under the stop recipe an ancestor target climbs alone to the root, which is the answer', () => {
    const lvl = level({ fold: 'stop', targets: [1, 4] });
    expect(foldSequence(lvl)).toEqual([1, 2, 0]);
    const state = play(lvl, [
      child(0),
      declare('hit'),
      up,
      child(1),
      declare('nil'),
      up,
      declare('hit'),
    ]);
    expect(state.lca).toBe(1);
    expect(isComplete(state)).toBe(true);
  });

  it('under the count recipe a marked node counts itself, so an ancestor target is its own fork', () => {
    const lvl = level({ fold: 'count', targets: [1, 4] });
    const state = play(lvl, [child(0), child(0), declare('nil'), up, child(1), declare('hit'), up]);
    expect(expectedVerdict(lvl, state.verdicts, 1)).toBe('fork');
    const done = play(lvl, [
      child(0),
      child(0),
      declare('nil'),
      up,
      child(1),
      declare('hit'),
      up,
      declare('fork'),
    ]);
    expect(done.lca).toBe(1);
  });

  it('the fork the player declares is always the true lowest common ancestor', () => {
    // `state.lca` is handed to the state by the engine, so comparing it with
    // lcaOf would compare a value with itself. The verdicts are the player's own
    // work, so they are what gets audited — against a truth computed from
    // ancestry alone, never from the fold.
    const audit = (lvl: ForkLevel, label: string): void => {
      const run = simulateCanonical(lvl);
      run.state.verdicts.forEach((verdict, index) => {
        if (verdict === null) return;
        expect(verdict, `${label} node ${index}`).toBe(structuralVerdict(lvl, index));
      });
      const declared = run.state.verdicts.indexOf('fork');
      expect(run.state.verdicts.filter((verdict) => verdict === 'fork').length, label).toBeLessThan(
        2,
      );
      expect(declared, label).toBe(declaresFork(lvl) ? lcaOf(lvl) : -1);
      if (!declaresFork(lvl)) expect([lvl.targets[0], lvl.targets[1]], label).toContain(lcaOf(lvl));
    };
    for (const lvl of LEVELS) audit(lvl, lvl.id);
    // Every pair of marked nodes on the fixture tree, under both recipes: the
    // shapes the ladder draws are all in here somewhere.
    for (const fold of ['stop', 'count'] as const) {
      for (let p = 0; p < shape.length; p += 1) {
        for (let q = 0; q < shape.length; q += 1) {
          if (p === q) continue;
          audit(level({ fold, targets: [p, q] }), `${fold} ${p}/${q}`);
        }
      }
    }
  });

  it('walks each leg down from the fork and seals it at a marked node', () => {
    const lvl = level({ fold: 'stop', targets: [3, 2], legs: true });
    const folded = play(lvl, [
      child(0),
      child(0),
      declare('hit'),
      up,
      child(1),
      declare('nil'),
      up,
      declare('hit'),
      up,
      child(1),
      declare('hit'),
      up,
      declare('fork'),
    ]);
    expect(folded.phase).toBe('legs');
    expect(folded.cursor).toBe(0);
    expect(applyMove(lvl, folded, up)).toEqual({ ok: false, reason: 'aboveFork' });
    expect(applyMove(lvl, folded, seal)).toEqual({ ok: false, reason: 'notTarget' });
    expect(applyMove(lvl, folded, declare('nil'))).toEqual({ ok: false, reason: 'notFolding' });
    const state = play(lvl, [
      child(0),
      child(0),
      declare('hit'),
      up,
      child(1),
      declare('nil'),
      up,
      declare('hit'),
      up,
      child(1),
      declare('hit'),
      up,
      declare('fork'),
      child(0),
      child(0),
    ]);
    const sealedA = applyMove(lvl, state, seal);
    expect(sealedA.ok && sealedA.sealed).toBe(2);
    const backAtFork = (sealedA as { state: ForkState }).state;
    expect(backAtFork.cursor).toBe(0);
    expect(backAtFork.legLengths).toEqual([2, null]);
    // A sealed leg cannot be sealed twice.
    let again = backAtFork;
    for (const move of [child(0), child(0)])
      again = (applyMove(lvl, again, move) as { state: ForkState }).state;
    expect(applyMove(lvl, again, seal)).toEqual({ ok: false, reason: 'legSealed' });
    const other = (applyMove(lvl, backAtFork, child(1)) as { state: ForkState }).state;
    const sealedB = applyMove(lvl, other, seal);
    expect(sealedB.ok && sealedB.sealed).toBe(1);
    const finished = (sealedB as { state: ForkState }).state;
    expect(isComplete(finished)).toBe(true);
    expect(distanceOf(finished)).toBe(3);
  });

  it('knows when the fold can never hand back a fork verdict', () => {
    // Binary recipe, one target above the other: the hit climbs, nothing forks.
    expect(declaresFork(level({ targets: [1, 3] }))).toBe(false);
    expect(declaresFork(level({ targets: [3, 4] }))).toBe(true);
    // The n-ary recipe always forks, because a marked node counts itself.
    expect(declaresFork(level({ fold: 'count', targets: [1, 3] }))).toBe(true);
  });

  it('seals both legs even when one node is marked twice', () => {
    // A degenerate pair used to strand the second leg forever, because both
    // slots resolved to the same index.
    const lvl = level({ fold: 'count', targets: [3, 3], legs: true });
    const state = play(lvl, [
      child(0),
      child(0),
      declare('hit'),
      up,
      child(1),
      declare('nil'),
      up,
      declare('hit'),
      up,
      child(1),
      declare('nil'),
      up,
      declare('hit'),
    ]);
    expect(state.phase).toBe('legs');
    expect(state.cursor).toBe(3);
    const first = applyMove(lvl, state, seal);
    expect(first.ok && first.sealed).toBe(0);
    const second = applyMove(lvl, (first as { state: ForkState }).state, seal);
    expect(second.ok && second.sealed).toBe(0);
    expect(isComplete((second as { state: ForkState }).state)).toBe(true);
  });

  it('refuses sealing before the fork is settled', () => {
    const lvl = level({ legs: true });
    expect(applyMove(lvl, createState(lvl), seal)).toEqual({ ok: false, reason: 'notTracing' });
  });

  it('completes every authored level at exactly par under the canonical run', () => {
    for (const lvl of LEVELS) {
      const run = simulateCanonical(lvl);
      expect(run.actions, lvl.id).toBe(lvl.par);
      expect(isComplete(run.state), lvl.id).toBe(true);
      if (lvl.legs) {
        const [p, q] = lvl.targets;
        const fork = lcaOf(lvl);
        expect(distanceOf(run.state), lvl.id).toBe(
          depthOf(lvl.nodes, p) + depthOf(lvl.nodes, q) - 2 * depthOf(lvl.nodes, fork),
        );
      } else {
        expect(run.state.legLengths).toEqual([null, null]);
      }
    }
  });

  it('keeps the authored ladder within the arcade par range', () => {
    for (const lvl of LEVELS) {
      expect(lvl.par).toBeGreaterThanOrEqual(3);
      expect(lvl.par).toBeLessThanOrEqual(30);
    }
  });

  it('exposes the level list', () => {
    expect(LEVEL_IDS).toEqual(['fk-01', 'fk-02', 'fk-03', 'fk-04', 'fk-05']);
    expect(getLevel('fk-03')?.fold).toBe('count');
  });
});
