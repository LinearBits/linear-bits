import { describe, expect, it } from 'vitest';
import { buildFaultlineArcadeLevels } from '@/surfaces/learning/dojo/problem-arcade/levels/faultlineLevels';
import type { ProblemArcadeSpec } from '@/surfaces/learning/dojo/problem-arcade/levels/arcadeSpec';
import { ringPoint } from '../ui/ringLayout';
import {
  LEVELS,
  LEVEL_IDS,
  adjacency,
  applyMove,
  classifyEdges,
  createState,
  currentNode,
  isComplete,
  isCut,
  nextNeighbour,
  simulateCanonical,
  stackEdges,
  type FaultLineLevel,
  type FaultLineMove,
  type FaultLineState,
} from './faultline';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

/** A loop of three (0-1-2) with a tail of two hanging off cavern 2. */
const level: FaultLineLevel = {
  id: 'test',
  title: 't',
  objective: 'o',
  lesson: 'l',
  nodes: 5,
  edges: [
    [0, 1],
    [0, 2],
    [1, 2],
    [2, 3],
    [3, 4],
  ],
  par: 99,
};

function walk(from: FaultLineState, moves: FaultLineMove[]): FaultLineState {
  let state = from;
  for (const move of moves) {
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`walk blocked: ${result.reason}`);
    state = result.state;
  }
  return state;
}

const descend: FaultLineMove = { kind: 'descend' };
const back: FaultLineMove = { kind: 'back' };
const unwind: FaultLineMove = { kind: 'unwind' };
const cut: FaultLineMove = { kind: 'verdict', bridge: true };
const safe: FaultLineMove = { kind: 'verdict', bridge: false };

/** The one walk key that is legal from here — what the touch pad accents. */
function liveKey(lv: FaultLineLevel, state: FaultLineState): 'descend' | 'back' | 'unwind' {
  const neighbour = nextNeighbour(lv, state);
  if (neighbour === null) return 'unwind';
  return state.disc[neighbour] === 0 ? 'descend' : 'back';
}

interface Replay {
  kinds: FaultLineMove['kind'][];
  /** `b` presses aimed at a cavern numbered AFTER the one the crew stands in. */
  downwardBacks: number;
  state: FaultLineState;
}

/** The canonical survey, move by move, with each decision named. */
function replay(lv: FaultLineLevel): Replay {
  let state = createState(lv);
  const kinds: FaultLineMove['kind'][] = [];
  let downwardBacks = 0;
  for (let guard = 0; !isComplete(state); guard += 1) {
    if (guard > lv.nodes * 3 + lv.edges.length * 2 + 8) throw new Error(`stuck on ${lv.id}`);
    const node = currentNode(state);
    const neighbour = nextNeighbour(lv, state);
    const move: FaultLineMove = state.pending
      ? { kind: 'verdict', bridge: isCut(state, state.pending) }
      : { kind: liveKey(lv, state) };
    if (move.kind === 'back' && state.disc[neighbour!]! > state.disc[node]!) downwardBacks += 1;
    const result = applyMove(lv, state, move);
    if (!result.ok) throw new Error(`${lv.id} blocked: ${result.reason}`);
    kinds.push(move.kind);
    state = result.state;
  }
  return { kinds, downwardBacks, state };
}

function countKind(kinds: FaultLineMove['kind'][], kind: FaultLineMove['kind']): number {
  return kinds.filter((entry) => entry === kind).length;
}

function orient(
  a: { x: number; y: number },
  b: { x: number; y: number },
  c: { x: number; y: number },
): number {
  const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  return cross > 1e-9 ? 1 : cross < -1e-9 ? -1 : 0;
}

/**
 * Tunnels that cross each other somewhere other than at a shared cavern. The
 * board pins cavern i to ring slot i, so this is a property of the LABELLING: a
 * cave numbered along the ring draws clean, and a shuffled one draws a hairball
 * the copy no longer describes.
 */
function crossings(lv: FaultLineLevel): number {
  const points = Array.from({ length: lv.nodes }, (_, index) => ringPoint(index, lv.nodes));
  let total = 0;
  for (let i = 0; i < lv.edges.length; i += 1) {
    for (let j = i + 1; j < lv.edges.length; j += 1) {
      const [a, b] = lv.edges[i]!;
      const [c, d] = lv.edges[j]!;
      if (a === c || a === d || b === c || b === d) continue;
      const p1 = points[a]!;
      const p2 = points[b]!;
      const p3 = points[c]!;
      const p4 = points[d]!;
      if (
        orient(p1, p2, p3) * orient(p1, p2, p4) < 0 &&
        orient(p3, p4, p1) * orient(p3, p4, p2) < 0
      ) {
        total += 1;
      }
    }
  }
  return total;
}

const ARCADE_SPEC: ProblemArcadeSpec = {
  pluginId: 'imp-25-critical-connections-in-a-network',
  title: 'Critical Connections in a Network',
  difficulty: 'Hard',
  pattern: 'graph',
  statement: 'Find every server link whose loss splits the network.',
  invariant: 'Every cavern reports the earliest arrival anything beneath it can reach.',
  nextMove: 'Take the lowest unchecked tunnel and decide what kind it is.',
  guardrail: 'A tunnel already recorded is never revisited from the same end.',
  proof: 'low[v] > disc[u] means nothing under v has a route back past u.',
};

describe('fault line engine', () => {
  it('starts at the mouth of the cave with cavern 0 already stamped', () => {
    const state = createState(level);
    expect(state.disc[0]).toBe(1);
    expect(state.low[0]).toBe(1);
    expect(state.stack).toEqual([0]);
    expect(currentNode(state)).toBe(0);
    // Neighbours are taken lowest first, so the next tunnel is never a guess.
    expect(adjacency(level)).toEqual([[1, 2], [0, 2], [0, 1, 3], [2, 4], [3]]);
    expect(nextNeighbour(level, state)).toBe(1);
    expect(classifyEdges(level, state)).toEqual(['idle', 'idle', 'idle', 'idle', 'idle']);
  });

  it('walks the whole survey by hand and finds only the tail tunnels', () => {
    // 0 → 1 → 2, back edge 2→0, 2 → 3 → 4, then climb out judging each tunnel.
    const state = walk(createState(level), [
      descend,
      descend,
      back,
      descend,
      descend,
      unwind,
      cut,
      unwind,
      cut,
      unwind,
      safe,
      unwind,
      safe,
      back,
    ]);
    expect(isComplete(state)).toBe(true);
    expect(state.disc).toEqual([1, 2, 3, 4, 5]);
    // Cavern 2 reaches arrival 1 through its back edge, and 1 inherits it.
    expect(state.low).toEqual([1, 1, 1, 4, 5]);
    expect(state.bridges).toEqual([
      [3, 4],
      [2, 3],
    ]);
    expect(classifyEdges(level, state)).toEqual(['tree', 'back', 'tree', 'bridge', 'bridge']);
    expect(stackEdges(state).size).toBe(0);
  });

  it('tracks the tunnels the crew is standing inside', () => {
    const state = walk(createState(level), [descend, descend]);
    expect(state.stack).toEqual([0, 1, 2]);
    expect([...stackEdges(state)].sort()).toEqual(['0-1', '1-2']);
  });

  it('names the rule when a fresh cavern is confused with a tunnel back up', () => {
    const state = walk(createState(level), [descend, descend]);
    // From cavern 2 the lowest unchecked neighbour is 0, already numbered.
    expect(nextNeighbour(level, state)).toBe(0);
    expect(applyMove(level, state, descend)).toEqual({
      ok: false,
      reason: 'neighbourVisited',
      node: 2,
      neighbour: 0,
    });
    expect(applyMove(level, createState(level), back)).toEqual({
      ok: false,
      reason: 'neighbourUnvisited',
      node: 0,
      neighbour: 1,
    });
  });

  it('refuses to unwind early, or at the mouth of the cave', () => {
    const start = createState(level);
    expect(applyMove(level, start, unwind)).toEqual({ ok: false, reason: 'atRoot', node: 0 });
    const deep = walk(start, [descend, descend]);
    expect(applyMove(level, deep, unwind)).toEqual({
      ok: false,
      reason: 'hasNeighbourLeft',
      node: 2,
      neighbour: 0,
    });
  });

  it('refuses to descend out of a cavern with nothing left to check', () => {
    const leaf = walk(createState(level), [descend, descend, back, descend, descend]);
    expect(currentNode(leaf)).toBe(4);
    expect(nextNeighbour(level, leaf)).toBeNull();
    expect(applyMove(level, leaf, descend)).toEqual({
      ok: false,
      reason: 'noNeighbourLeft',
      node: 4,
    });
  });

  it('holds every other move until the climbed tunnel is judged', () => {
    const climbed = walk(createState(level), [descend, descend, back, descend, descend, unwind]);
    expect(climbed.pending).toEqual({ child: 4, parent: 3 });
    for (const move of [descend, back, unwind]) {
      expect(applyMove(level, climbed, move)).toEqual({
        ok: false,
        reason: 'awaitingVerdict',
        node: 4,
        neighbour: 3,
      });
    }
    expect(applyMove(level, createState(level), cut)).toEqual({
      ok: false,
      reason: 'noVerdictPending',
      node: 0,
    });
  });

  it('teaches both halves of low[v] > disc[u] with the numbers in hand', () => {
    const tail = walk(createState(level), [descend, descend, back, descend, descend, unwind]);
    expect(isCut(tail, tail.pending!)).toBe(true);
    // Nothing under cavern 4 reaches past cavern 3, so calling it safe is wrong.
    expect(applyMove(level, tail, safe)).toEqual({
      ok: false,
      reason: 'isBridge',
      node: 4,
      neighbour: 3,
      low: 5,
      disc: 4,
    });
    const loop = walk(tail, [cut, unwind, cut, unwind]);
    expect(isCut(loop, loop.pending!)).toBe(false);
    // Cavern 2 reaches arrival 1, which is above cavern 1's own arrival of 2.
    expect(applyMove(level, loop, cut)).toEqual({
      ok: false,
      reason: 'notBridge',
      node: 2,
      neighbour: 1,
      low: 1,
      disc: 2,
    });
  });

  it('refuses every move once the survey is settled', () => {
    const run = simulateCanonical(level);
    for (const move of [descend, back, unwind, cut, safe]) {
      expect(applyMove(level, run.state, move)).toEqual({ ok: false, reason: 'done' });
    }
  });

  it('leaves the state untouched when a move is refused', () => {
    const state = walk(createState(level), [descend, descend]);
    const before = JSON.parse(JSON.stringify(state));
    for (const move of [descend, unwind, cut, safe]) {
      expect(applyMove(level, state, move).ok).toBe(false);
    }
    expect(JSON.parse(JSON.stringify(state))).toEqual(before);
  });

  it.each(LEVELS.map((lv) => [lv.id, lv] as const))(
    '%s: the canonical survey settles at par',
    (_id, lv) => {
      const run = simulateCanonical(lv);
      expect(run.actions).toBe(lv.par);
      expect(isComplete(run.state)).toBe(true);
      // Every tunnel is looked at from both ends, and each cavern is entered once.
      expect(run.actions).toBe(lv.nodes + 2 * lv.edges.length - 1);
      expect(run.state.disc.every((arrival) => arrival > 0)).toBe(true);
      expect(new Set(run.state.disc).size).toBe(lv.nodes);
      expect(run.state.bridges.length).toBeGreaterThan(0);
      expect(run.state.pending).toBeNull();
    },
  );

  it('charges the shallow end of a non-tree tunnel too, and leaves its low-link alone', () => {
    // Back at the mouth after the whole survey, the last unchecked slot of
    // cavern 0 holds cavern 2 — numbered LATER and already finished. The press
    // is still b, but nothing about it leads back up and low[0] cannot move.
    const home = walk(createState(level), [
      descend,
      descend,
      back,
      descend,
      descend,
      unwind,
      cut,
      unwind,
      cut,
      unwind,
      safe,
      unwind,
      safe,
    ]);
    expect(currentNode(home)).toBe(0);
    expect(home.stack).toEqual([0]);
    const target = nextNeighbour(level, home);
    expect(target).toBe(2);
    expect(home.disc[target!]).toBeGreaterThan(home.disc[0]!);
    expect(applyMove(level, home, descend)).toEqual({
      ok: false,
      reason: 'neighbourVisited',
      node: 0,
      neighbour: 2,
    });
    const settled = walk(home, [back]);
    expect(settled.low[0]).toBe(home.low[0]);
    expect(settled.backEdges).toEqual([
      [2, 0],
      [0, 2],
    ]);
    expect(isComplete(settled)).toBe(true);
  });

  it.each(LEVELS.map((lv) => [lv.id, lv] as const))(
    '%s: one verdict per climb, and every non-tree tunnel pressed from both ends',
    (_id, lv) => {
      const run = replay(lv);
      expect(run.kinds).toHaveLength(lv.par);
      expect(countKind(run.kinds, 'descend')).toBe(lv.nodes - 1);
      expect(countKind(run.kinds, 'unwind')).toBe(lv.nodes - 1);
      // What the complete card and the slot-1 objective may claim was judged:
      // a verdict follows a climb, never every tunnel on the board.
      expect(countKind(run.kinds, 'verdict')).toBe(lv.nodes - 1);
      // Both ends of every non-tree tunnel cost a b press, and exactly half of
      // those presses aim DOWN at a cavern the survey already finished.
      const nonTree = lv.edges.length - (lv.nodes - 1);
      expect(countKind(run.kinds, 'back')).toBe(nonTree * 2);
      expect(run.downwardBacks).toBe(nonTree);
    },
  );

  it('leaves exactly one walk key legal at every step of every level', () => {
    for (const lv of LEVELS) {
      let state = createState(lv);
      for (let guard = 0; !isComplete(state); guard += 1) {
        expect(guard, lv.id).toBeLessThan(lv.par + 1);
        if (!state.pending) {
          // The key the touch pad accents is the only one the engine accepts;
          // the other two cost an action and shake the board.
          const live = liveKey(lv, state);
          for (const move of [descend, back, unwind]) {
            expect(applyMove(lv, state, move).ok, `${lv.id} ${move.kind}`).toBe(move.kind === live);
          }
        }
        const move: FaultLineMove = state.pending
          ? { kind: 'verdict', bridge: isCut(state, state.pending) }
          : { kind: liveKey(lv, state) };
        const result = applyMove(lv, state, move);
        if (!result.ok) throw new Error(`${lv.id} blocked: ${result.reason}`);
        state = result.state;
      }
    }
  });

  it('draws every authored and generated cave without a crossed tunnel', () => {
    for (const lv of LEVELS) expect(crossings(lv), lv.id).toBe(0);
    for (const difficulty of ['Easy', 'Medium', 'Hard'] as const) {
      for (const suffix of ['', '-two', '-three', '-four', '-five', '-six']) {
        const spec = {
          ...ARCADE_SPEC,
          difficulty,
          pluginId: `${ARCADE_SPEC.pluginId}${suffix}`,
        };
        const levels = buildFaultlineArcadeLevels(spec);
        // Same problem, same cave — the ladder is that problem's identity.
        expect(buildFaultlineArcadeLevels(spec)).toEqual(levels);
        for (const lv of levels) {
          expect(crossings(lv), `${spec.pluginId}/${difficulty}/${lv.id}`).toBe(0);
          const run = replay(lv);
          expect(run.kinds, `${spec.pluginId}/${difficulty}/${lv.id}`).toHaveLength(lv.par);
          expect(isComplete(run.state)).toBe(true);
        }
      }
    }
  });

  it('finds every tunnel of a line and none of a closed loop', () => {
    const line = simulateCanonical(LEVELS[0]!);
    expect(line.state.bridges).toHaveLength(LEVELS[0]!.edges.length);
    const ring: FaultLineLevel = {
      ...level,
      nodes: 4,
      edges: [
        [0, 1],
        [1, 2],
        [2, 3],
        [0, 3],
      ],
    };
    expect(simulateCanonical(ring).state.bridges).toHaveLength(0);
  });

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(LEVELS.map((lv) => lv.id));
    expect(getLevel('fl-01')?.nodes).toBe(5);
  });
});
