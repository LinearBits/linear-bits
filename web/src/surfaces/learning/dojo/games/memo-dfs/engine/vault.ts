/**
 * Pure memoized-DFS engine for the Three Colours dojo game.
 *
 * Every board is a directed state graph with a fixed out-edge order per node
 * and a fixed root order, so a recursive DFS over it is one sequence and the
 * player is never guessing where the walk goes next. What the player supplies
 * is the decision the recursion makes at every step: read the colour of the
 * node the top frame's next out-edge points at, and press the matching key —
 * white descends and pushes a frame, a stamped node is read from the vault
 * instead of re-entered, a gray node is a frame still open on the stack (a
 * loop, in cycle mode), and a frame with nothing left to ask returns and
 * paints its node black.
 *
 * The mode decides what the return folds into the vault: 1 + max of the
 * children (longest increasing path), OR of the branches with a short-circuit
 * (regex / run-length matching), a finish stamp (topological order), a copy
 * allocated on ENTRY before any neighbour is touched (clone graph, deep copy
 * with random pointers), or nothing but the colour itself (cycle detection,
 * where black means "no loop through here").
 */

import {
  gridEdges,
  gridNodes,
  regexLattice,
  ringNodes,
  runLengthLattice,
  undirectedEdges,
} from './vaultLayouts';
import { LEVEL_IDS, LEVELS } from './vaultLevels';
import type {
  VaultColour,
  VaultFrame,
  VaultLevel,
  VaultMode,
  VaultMove,
  VaultMoveResult,
  VaultNode,
  VaultShape,
  VaultState,
} from './vaultTypes';

export {
  LEVEL_IDS,
  LEVELS,
  type VaultFrame,
  type VaultLevel,
  type VaultMode,
  type VaultMove,
  type VaultMoveResult,
  type VaultNode,
  type VaultShape,
  type VaultState,
  gridEdges,
  gridNodes,
  regexLattice,
  ringNodes,
  runLengthLattice,
  undirectedEdges,
};

function memoOnEntry(mode: VaultMode): boolean {
  return mode === 'clone';
}

export function createState(level: VaultLevel): VaultState {
  return {
    colour: Array.from({ length: level.nodes.length }, (): VaultColour => 0),
    memo: Array.from({ length: level.nodes.length }, (): number | null => null),
    stack: [],
    finish: [],
    copies: 0,
    cycle: null,
    consumed: {},
    done: false,
  };
}

export function isComplete(state: VaultState): boolean {
  return state.done;
}

export function topFrame(state: VaultState): VaultFrame | null {
  return state.stack.length === 0 ? null : state.stack[state.stack.length - 1]!;
}

/** The out-edge the top frame is about to decide on, or null when it has none left. */
export function nextEdge(
  level: VaultLevel,
  state: VaultState,
): { from: number; slot: number; target: number } | null {
  const frame = topFrame(state);
  if (!frame) return null;
  const list = level.edges[frame.node]!;
  if (frame.cursor >= list.length) return null;
  return { from: frame.node, slot: frame.cursor, target: list[frame.cursor]! };
}

/** The root the outer loop would open next, or null when every root is stamped. */
export function nextRoot(level: VaultLevel, state: VaultState): number | null {
  for (const root of level.roots) if (state.colour[root] === 0) return root;
  return null;
}

/** Match mode: the top frame already has its answer and must return now. */
export function mustReturn(level: VaultLevel, state: VaultState): boolean {
  const frame = topFrame(state);
  return level.mode === 'match' && frame !== null && frame.known;
}

function openFrame(node: number, mode: VaultMode): VaultFrame {
  return { node, cursor: 0, stamped: !memoOnEntry(mode), best: 0, known: false };
}

function settle(level: VaultLevel, state: VaultState): VaultState {
  if (state.stack.length > 0) return state;
  // Every root stamped is the outer loop running dry. In match mode the
  // short-circuit legitimately leaves states never searched, so the walk is
  // judged by its roots, not by every node it could have reached.
  if (level.roots.some((root) => state.colour[root] !== 2)) return state;
  return { ...state, done: true };
}

function withTop(state: VaultState, frame: VaultFrame): VaultFrame[] {
  return [...state.stack.slice(0, -1), frame];
}

export function applyMove(level: VaultLevel, state: VaultState, move: VaultMove): VaultMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const frame = topFrame(state);

  if (move.kind === 'next') {
    if (frame) return { ok: false, reason: 'stackBusy', node: frame.node };
    const root = nextRoot(level, state);
    if (root === null) return { ok: false, reason: 'noRootLeft' };
    const colour = [...state.colour];
    colour[root] = 1;
    return {
      ok: true,
      kind: 'next',
      node: root,
      state: { ...state, colour, stack: [openFrame(root, level.mode)] },
    };
  }

  if (!frame) return { ok: false, reason: 'stackEmpty' };
  const node = frame.node;

  if (move.kind === 'emit') {
    if (!memoOnEntry(level.mode)) return { ok: false, reason: 'emitNotHere', node };
    if (frame.stamped) {
      return { ok: false, reason: 'alreadyEmitted', node, value: state.memo[node] ?? null };
    }
    const copies = state.copies + 1;
    const memo = [...state.memo];
    memo[node] = copies;
    return {
      ok: true,
      kind: 'emit',
      node,
      value: copies,
      state: { ...state, copies, memo, stack: withTop(state, { ...frame, stamped: true }) },
    };
  }

  // In clone mode nothing else happens at a node until its copy is in the
  // vault: recursing first is exactly the bug that loops forever on a cycle.
  if (!frame.stamped) return { ok: false, reason: 'needEmit', node };

  if (move.kind === 'return') {
    const edge = nextEdge(level, state);
    if (edge && !frame.known) {
      return { ok: false, reason: 'edgesLeft', node, target: edge.target };
    }
    const colour = [...state.colour];
    const memo = [...state.memo];
    colour[node] = 2;
    const finish = [...state.finish, node];
    let value: number | null = memo[node] ?? null;
    if (level.mode === 'longest') value = frame.best + 1;
    else if (level.mode === 'match') value = frame.known || level.nodes[node]!.accept ? 1 : 0;
    else if (level.mode === 'topo') value = finish.length;
    if (level.mode !== 'clone' && level.mode !== 'cycle') memo[node] = value;
    const stack = state.stack.slice(0, -1);
    const parent = stack[stack.length - 1];
    if (parent) {
      stack[stack.length - 1] = {
        ...parent,
        best: level.mode === 'longest' ? Math.max(parent.best, value ?? 0) : parent.best,
        known: level.mode === 'match' ? parent.known || value === 1 : parent.known,
      };
    }
    return {
      ok: true,
      kind: 'return',
      node,
      value,
      state: settle(level, { ...state, colour, memo, finish, stack }),
    };
  }

  const edge = nextEdge(level, state);
  if (!edge) return { ok: false, reason: 'noEdgeLeft', node };
  // OR has already answered: touching another branch is work the real
  // recursion never does.
  if (frame.known) return { ok: false, reason: 'answerKnown', node, target: edge.target };
  const target = edge.target;
  const targetColour = state.colour[target]!;
  const key = `${edge.from}-${edge.slot}`;

  if (move.kind === 'descend') {
    if (targetColour === 1) return { ok: false, reason: 'targetGray', node, target };
    if (targetColour === 2) {
      return { ok: false, reason: 'targetBlack', node, target, value: state.memo[target] ?? null };
    }
    const colour = [...state.colour];
    colour[target] = 1;
    return {
      ok: true,
      kind: 'descend',
      node,
      target,
      state: {
        ...state,
        colour,
        consumed: { ...state.consumed, [key]: 'tree' },
        stack: [
          ...withTop(state, { ...frame, cursor: frame.cursor + 1 }),
          openFrame(target, level.mode),
        ],
      },
    };
  }

  if (move.kind === 'reuse') {
    if (targetColour === 0) return { ok: false, reason: 'targetWhite', node, target };
    if (targetColour === 1 && !memoOnEntry(level.mode)) {
      return {
        ok: false,
        reason: level.mode === 'cycle' ? 'grayIsCycle' : 'grayNotStamped',
        node,
        target,
      };
    }
    const value = state.memo[target] ?? null;
    return {
      ok: true,
      kind: 'reuse',
      node,
      target,
      value,
      state: settle(level, {
        ...state,
        consumed: { ...state.consumed, [key]: 'memo' },
        stack: withTop(state, {
          ...frame,
          cursor: frame.cursor + 1,
          best: level.mode === 'longest' ? Math.max(frame.best, value ?? 0) : frame.best,
          known: level.mode === 'match' ? frame.known || value === 1 : frame.known,
        }),
      }),
    };
  }

  // cycle
  if (level.mode !== 'cycle') return { ok: false, reason: 'notCycleMode', node, target };
  if (targetColour !== 1)
    return { ok: false, reason: 'notGray', node, target, value: targetColour };
  // The real detector returns true the moment a back edge shows up — nothing
  // above this frame gets a say — so the flag is also the end of the walk.
  return {
    ok: true,
    kind: 'cycle',
    node,
    target,
    state: {
      ...state,
      consumed: { ...state.consumed, [key]: 'cycle' },
      stack: withTop(state, { ...frame, cursor: frame.cursor + 1 }),
      cycle: { from: node, to: target },
      done: true,
    },
  };
}

/** The one key the recursion would press from here — what the touch pad accents. */
export function canonicalMove(level: VaultLevel, state: VaultState): VaultMove | null {
  if (state.done) return null;
  const frame = topFrame(state);
  if (!frame) return { kind: 'next' };
  if (!frame.stamped) return { kind: 'emit' };
  if (mustReturn(level, state)) return { kind: 'return' };
  const edge = nextEdge(level, state);
  if (!edge) return { kind: 'return' };
  const colour = state.colour[edge.target]!;
  if (colour === 0) return { kind: 'descend' };
  if (colour === 2) return { kind: 'reuse' };
  if (level.mode === 'clone') return { kind: 'reuse' };
  if (level.mode === 'cycle') return { kind: 'cycle' };
  // A gray hit in a stamp-on-return mode means the board has a cycle its memo
  // cannot settle — the level is unsolvable.
  return null;
}

export interface CanonicalRun {
  actions: number;
  state: VaultState;
}

/**
 * The textbook run: open roots in order, descend into white, read stamped from
 * the vault, return when nothing is left to ask. Throws on a board the
 * recursion cannot settle, so a generator can discard it.
 */
export function simulateCanonical(level: VaultLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const edgeCount = level.edges.reduce((sum, list) => sum + list.length, 0);
  const limit = level.nodes.length * 3 + edgeCount + level.roots.length + 8;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const move = canonicalMove(level, state);
    if (!move) throw new Error(`canonical vault run blocked on ${level.id}: gray hit`);
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`canonical vault run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical vault run did not finish ${level.id}`);
}

/**
 * Clone mode: how many of this board's vault reads land on a node whose frame is
 * still open. The board forces one edge order and one root order, so the run a
 * player finishes is the canonical one and this count is exactly what they saw —
 * which is what lets the completion card say "still open" only when it happened.
 */
export function openFrameReads(level: VaultLevel): number {
  let state = createState(level);
  let reads = 0;
  const edgeCount = level.edges.reduce((sum, list) => sum + list.length, 0);
  const limit = level.nodes.length * 3 + edgeCount + level.roots.length + 8;
  for (let guard = 0; guard <= limit && !isComplete(state); guard += 1) {
    const move = canonicalMove(level, state);
    if (!move) return reads;
    const result = applyMove(level, state, move);
    if (!result.ok) return reads;
    if (
      result.kind === 'reuse' &&
      result.target !== undefined &&
      state.colour[result.target] === 1
    ) {
      reads += 1;
    }
    state = result.state;
  }
  return reads;
}

/** Does the board hold a directed cycle at all (independent of the walk)? */
export function hasCycle(level: VaultLevel): boolean {
  const colour = Array.from({ length: level.nodes.length }, (): VaultColour => 0);
  const visit = (node: number): boolean => {
    colour[node] = 1;
    for (const next of level.edges[node]!) {
      if (colour[next] === 1) return true;
      if (colour[next] === 0 && visit(next)) return true;
    }
    colour[node] = 2;
    return false;
  };
  return level.nodes.some((_, index) => colour[index] === 0 && visit(index));
}

/** Longest mode: the true longest path (in nodes) from each node, by brute force over the DAG. */
export function bruteLongest(level: VaultLevel): number[] {
  const cache = new Map<number, number>();
  const walk = (node: number, seen: Set<number>): number => {
    const hit = cache.get(node);
    if (hit !== undefined) return hit;
    let best = 0;
    for (const next of level.edges[node]!) {
      if (seen.has(next)) throw new Error('cycle in longest board');
      seen.add(next);
      best = Math.max(best, walk(next, seen));
      seen.delete(next);
    }
    cache.set(node, best + 1);
    return best + 1;
  };
  return level.nodes.map((_, index) => walk(index, new Set([index])));
}

/** Match mode: can the root reach an accepting leaf at all? */
export function bruteMatch(level: VaultLevel): boolean {
  const seen = new Set<number>();
  const walk = (node: number): boolean => {
    if (seen.has(node)) return false;
    seen.add(node);
    if (level.nodes[node]!.accept) return true;
    return level.edges[node]!.some(walk);
  };
  return level.roots.some(walk);
}

export function isTopologicalOrder(level: VaultLevel, order: readonly number[]): boolean {
  if (order.length !== level.nodes.length) return false;
  const rank = new Map(order.map((node, index) => [node, index]));
  if (rank.size !== level.nodes.length) return false;
  return level.edges.every((list, from) =>
    list.every((to) => (rank.get(from) ?? -1) < (rank.get(to) ?? -1)),
  );
}

/** Topological order the finished run produced: the finish list, reversed. */
export function topoOrder(state: VaultState): number[] {
  return [...state.finish].reverse();
}

/**
 * Everything a generated or authored level must satisfy, as one description of
 * the first thing wrong — null when the level is sound. The ladder test and the
 * engine test both lean on this so a board that lies about its answer can never
 * reach a player.
 */
export function vaultAudit(level: VaultLevel): string | null {
  if (level.nodes.length < 2) return 'fewer than two nodes';
  if (level.edges.length !== level.nodes.length) return 'edge list does not match node list';
  if (level.roots.length === 0) return 'no roots';
  for (const list of level.edges) {
    for (const target of list) {
      if (!Number.isInteger(target) || target < 0 || target >= level.nodes.length) {
        return `edge to missing node ${target}`;
      }
    }
  }
  let run: CanonicalRun;
  try {
    run = simulateCanonical(level);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  if (run.actions !== level.par)
    return `par ${level.par} but the canonical run took ${run.actions}`;
  if (!isComplete(run.state)) return 'canonical run did not complete';
  const cyclic = hasCycle(level);
  switch (level.mode) {
    case 'cycle': {
      if (cyclic !== (run.state.cycle !== null)) return 'cycle verdict is wrong';
      if (run.state.cycle) {
        const { from, to } = run.state.cycle;
        if (!level.edges[from]!.includes(to)) return 'flagged cycle is not an edge';
      }
      return null;
    }
    case 'longest': {
      if (cyclic) return 'longest board has a cycle';
      const truth = bruteLongest(level);
      if (truth.some((value, index) => run.state.memo[index] !== value)) {
        return 'vault disagrees with brute-force longest path';
      }
      return null;
    }
    case 'match': {
      if (cyclic) return 'match board has a cycle';
      const root = level.roots[0]!;
      if ((run.state.memo[root] === 1) !== bruteMatch(level)) {
        return 'vault disagrees with brute-force match';
      }
      return null;
    }
    case 'topo': {
      if (cyclic) return 'topo board has a cycle';
      if (!isTopologicalOrder(level, topoOrder(run.state))) {
        return 'reversed finish list is not a topological order';
      }
      return null;
    }
    case 'clone': {
      if (run.state.memo.some((value) => value === null)) return 'a node was never copied';
      const copies = new Set(run.state.memo);
      if (copies.size !== level.nodes.length) return 'two nodes share a copy';
      return null;
    }
    default:
      return 'unknown mode';
  }
}

/** The settled answer a finished board reports, for the completion copy. */
export function answerOf(level: VaultLevel, state: VaultState): string {
  switch (level.mode) {
    case 'longest':
      return `longest path ${Math.max(0, ...state.memo.map((value) => value ?? 0))}`;
    case 'match': {
      const root = level.roots[0]!;
      return state.memo[root] === 1 ? 'match: yes' : 'match: no';
    }
    case 'topo':
      return `order ${topoOrder(state)
        .map((node) => level.nodes[node]!.label)
        .join(' → ')}`;
    case 'clone':
      return `${state.copies} copies linked`;
    case 'cycle':
      return state.cycle
        ? `cycle: ${level.nodes[state.cycle.from]!.label} → ${level.nodes[state.cycle.to]!.label}`
        : 'no cycle';
    default:
      return '';
  }
}

/** How a stamped value reads on the board, per mode. */
export function memoLabel(mode: VaultMode, value: number | null): string {
  if (value === null) return '·';
  if (mode === 'clone') return `#${value}`;
  if (mode === 'match') return value === 1 ? 'yes' : 'no';
  if (mode === 'topo') return `f${value}`;
  return String(value);
}
