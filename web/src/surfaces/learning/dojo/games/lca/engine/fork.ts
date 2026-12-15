/**
 * Pure lowest-common-ancestor engine for the Fork Finder dojo game.
 * Two nodes of a rooted tree are marked. The player walks the tree in
 * postorder and, on leaving each node, declares what that node hands back to
 * its parent — nothing, one hit, or "the two hits meet here". The first node
 * where two hits meet is the fork, which is the lowest common ancestor; the
 * distance levels then walk the two legs that hang below it.
 */

type ForkPhase = 'fold' | 'legs' | 'done';

/**
 * How a node folds its subtree, i.e. which recipe the level runs:
 * - `stop`: the binary recipe. A target returns itself the moment the walk
 *   reaches it and its subtree is never entered; a parent returns whatever its
 *   children handed back, and is the fork when both are non-nil.
 * - `count`: the n-ary recipe. A marked node never stops the walk, so every
 *   subtree below the fork is entered; a node counts hits below it plus itself,
 *   propagates one, and is the fork on two or more.
 */
export type ForkFold = 'stop' | 'count';

/** What a node returns to its parent. */
export type ForkVerdict = 'nil' | 'hit' | 'fork';

export interface ForkNode {
  value: number;
  /** Child indices into the level's node list, first child first. */
  children: number[];
}

export interface ForkLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** Index 0 is the root. */
  nodes: ForkNode[];
  /** The two marked nodes, p then q. */
  targets: [number, number];
  fold: ForkFold;
  /** Whether the level goes on to measure the two legs below the fork. */
  legs: boolean;
  par: number;
}

export interface ForkState {
  phase: ForkPhase;
  cursor: number;
  /** Fold: the verdict each node has handed back, or null while it still owes one. */
  verdicts: readonly (ForkVerdict | null)[];
  /** The settled lowest common ancestor, once the fold has produced it. */
  lca: number | null;
  /** Legs: edges from the fork down to each target, sealed in any order. */
  legLengths: readonly [number | null, number | null];
  done: boolean;
}

export type ForkMove =
  | { kind: 'child'; index: number }
  | { kind: 'up' }
  | { kind: 'declare'; verdict: ForkVerdict }
  | { kind: 'seal' };

type ForkMoveError =
  | 'done'
  | 'noChild'
  | 'atRoot'
  | 'aboveFork'
  | 'notFolding'
  | 'alreadyDeclared'
  | 'childrenPending'
  | 'outOfOrder'
  | 'wrongVerdict'
  | 'notTracing'
  | 'notTarget'
  | 'legSealed';

export type ForkMoveResult =
  | {
      ok: true;
      state: ForkState;
      kind: ForkMove['kind'];
      /** Declare: the verdict the node handed back. */
      verdict?: ForkVerdict;
      /** Seal: the leg length just recorded. */
      sealed?: number;
    }
  | {
      ok: false;
      reason: ForkMoveError;
      /** The node the postorder demands next, or the verdict it demands here. */
      expected?: number | ForkVerdict;
      /** wrongVerdict: how many hits the node holds (children plus itself where counted). */
      hits?: number;
      /** noChild: how many children the cursor actually has. */
      count?: number;
    };

export function parentIndex(nodes: readonly ForkNode[], index: number): number | null {
  for (let i = 0; i < nodes.length; i += 1) {
    if (nodes[i]!.children.includes(index)) return i;
  }
  return null;
}

export function depthOf(nodes: readonly ForkNode[], index: number): number {
  let depth = 0;
  let cursor = parentIndex(nodes, index);
  while (cursor !== null && depth < nodes.length) {
    depth += 1;
    cursor = parentIndex(nodes, cursor);
  }
  return depth;
}

/** Root-first list of ancestors of `index`, ending with the node itself. */
export function ancestorPath(nodes: readonly ForkNode[], index: number): number[] {
  const path: number[] = [index];
  let cursor = parentIndex(nodes, index);
  while (cursor !== null && path.length <= nodes.length) {
    path.push(cursor);
    cursor = parentIndex(nodes, cursor);
  }
  return path.reverse();
}

/** Nodes of the subtree rooted at `index`, including it. */
export function subtree(nodes: readonly ForkNode[], index: number): number[] {
  const out: number[] = [];
  const stack = [index];
  while (stack.length) {
    const current = stack.pop()!;
    out.push(current);
    for (let i = nodes[current]!.children.length - 1; i >= 0; i -= 1) {
      stack.push(nodes[current]!.children[i]!);
    }
  }
  return out;
}

/** The true lowest common ancestor of the two targets, by ancestry alone. */
export function lcaOf(level: ForkLevel): number {
  const [p, q] = level.targets;
  const pathP = ancestorPath(level.nodes, p);
  const pathQ = ancestorPath(level.nodes, q);
  let shared = 0;
  while (shared < pathP.length && shared < pathQ.length && pathP[shared] === pathQ[shared]) {
    shared += 1;
  }
  return pathP[shared - 1]!;
}

function isTarget(level: ForkLevel, index: number): boolean {
  return level.targets[0] === index || level.targets[1] === index;
}

/**
 * Whether this level's fold ever hands back a `fork` verdict. The binary recipe
 * returns at a marked node, so when one target is an ancestor of the other no
 * node ever holds two hits: the single hit climbs to the root instead. The
 * n-ary recipe always declares a fork, because a marked node counts itself.
 */
export function declaresFork(level: ForkLevel): boolean {
  return !(level.fold === 'stop' && isTarget(level, lcaOf(level)));
}

/**
 * The order the recipe folds nodes in: left-to-right postorder. The `stop`
 * recipe returns at a target without entering its subtree, so those nodes
 * never get a turn.
 */
export function foldSequence(level: ForkLevel): number[] {
  const out: number[] = [];
  const walk = (index: number): void => {
    if (!(level.fold === 'stop' && isTarget(level, index))) {
      for (const child of level.nodes[index]!.children) walk(child);
    }
    out.push(index);
  };
  if (level.nodes.length) walk(0);
  return out;
}

/** How many hits a node holds once its children have reported. */
export function hitsAt(
  level: ForkLevel,
  verdicts: readonly (ForkVerdict | null)[],
  index: number,
): number {
  const node = level.nodes[index]!;
  if (level.fold === 'stop' && isTarget(level, index)) return 1;
  let hits = level.fold === 'count' && isTarget(level, index) ? 1 : 0;
  for (const child of node.children) {
    const verdict = verdicts[child];
    if (verdict === 'hit' || verdict === 'fork') hits += 1;
  }
  return hits;
}

/** The one verdict the recipe hands back from this node. */
export function expectedVerdict(
  level: ForkLevel,
  verdicts: readonly (ForkVerdict | null)[],
  index: number,
): ForkVerdict {
  const hits = hitsAt(level, verdicts, index);
  if (hits >= 2) return 'fork';
  return hits === 1 ? 'hit' : 'nil';
}

export function createState(_level: ForkLevel): ForkState {
  return {
    phase: 'fold',
    cursor: 0,
    verdicts: _level.nodes.map(() => null),
    lca: null,
    legLengths: [null, null],
    done: false,
  };
}

export function isComplete(state: ForkState): boolean {
  return state.done;
}

export function declaredCount(state: ForkState): number {
  return state.verdicts.filter((verdict) => verdict !== null).length;
}

/** The node the fold demands next, or null once the fold is over. */
export function nextToDeclare(level: ForkLevel, state: ForkState): number | null {
  if (state.phase !== 'fold') return null;
  return foldSequence(level)[declaredCount(state)] ?? null;
}

export function distanceOf(state: ForkState): number | null {
  const [a, b] = state.legLengths;
  return a === null || b === null ? null : a + b;
}

function enterLegs(level: ForkLevel, state: ForkState, lca: number): ForkState {
  if (!level.legs) return { ...state, phase: 'done', lca, done: true };
  return { ...state, phase: 'legs', lca, cursor: lca };
}

export function applyMove(level: ForkLevel, state: ForkState, move: ForkMove): ForkMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const node = level.nodes[state.cursor]!;

  if (move.kind === 'child') {
    const child = node.children[move.index];
    if (child === undefined) {
      return { ok: false, reason: 'noChild', count: node.children.length };
    }
    return { ok: true, kind: move.kind, state: { ...state, cursor: child } };
  }

  if (move.kind === 'up') {
    if (state.phase === 'legs' && state.cursor === state.lca) {
      return { ok: false, reason: 'aboveFork' };
    }
    const parent = parentIndex(level.nodes, state.cursor);
    if (parent === null) return { ok: false, reason: 'atRoot' };
    return { ok: true, kind: move.kind, state: { ...state, cursor: parent } };
  }

  if (move.kind === 'declare') {
    if (state.phase !== 'fold') return { ok: false, reason: 'notFolding' };
    if (state.verdicts[state.cursor] !== null) return { ok: false, reason: 'alreadyDeclared' };
    const expected = nextToDeclare(level, state);
    if (expected === null) return { ok: false, reason: 'notFolding' };
    if (expected !== state.cursor) {
      const pending = subtree(level.nodes, state.cursor).includes(expected);
      return { ok: false, reason: pending ? 'childrenPending' : 'outOfOrder', expected };
    }
    const verdict = expectedVerdict(level, state.verdicts, state.cursor);
    if (move.verdict !== verdict) {
      return {
        ok: false,
        reason: 'wrongVerdict',
        expected: verdict,
        hits: hitsAt(level, state.verdicts, state.cursor),
      };
    }
    const verdicts = [...state.verdicts];
    verdicts[state.cursor] = verdict;
    const next = { ...state, verdicts };
    // The fold is over the moment two hits meet, or when the root reports and
    // nothing ever met: then the one hit that climbed to the root is the answer.
    if (verdict === 'fork' || state.cursor === 0) {
      return { ok: true, kind: move.kind, verdict, state: enterLegs(level, next, lcaOf(level)) };
    }
    return { ok: true, kind: move.kind, verdict, state: next };
  }

  if (state.phase !== 'legs') return { ok: false, reason: 'notTracing' };
  // The first slot this node still owes, so a level that marked one node twice
  // seals both of its legs instead of stranding the second one forever.
  const slot = level.targets.findIndex(
    (target, index) => target === state.cursor && state.legLengths[index] === null,
  );
  if (slot === -1) {
    return { ok: false, reason: isTarget(level, state.cursor) ? 'legSealed' : 'notTarget' };
  }
  const sealed = depthOf(level.nodes, state.cursor) - depthOf(level.nodes, state.lca!);
  const legLengths: [number | null, number | null] = [...state.legLengths];
  legLengths[slot] = sealed;
  const finished = legLengths[0] !== null && legLengths[1] !== null;
  return {
    ok: true,
    kind: move.kind,
    sealed,
    state: finished
      ? { ...state, legLengths, phase: 'done', done: true }
      : { ...state, legLengths, cursor: state.lca! },
  };
}

/** Shortest walk between two nodes, as the moves the player would press. */
export function pathBetween(nodes: readonly ForkNode[], from: number, to: number): ForkMove[] {
  if (from === to) return [];
  const cameFrom = new Map<number, { previous: number; move: ForkMove }>();
  const queue = [from];
  const seen = new Set([from]);
  while (queue.length) {
    const current = queue.shift()!;
    if (current === to) break;
    const steps: [number | null, ForkMove][] = nodes[current]!.children.map((child, index) => [
      child,
      { kind: 'child', index },
    ]);
    steps.push([parentIndex(nodes, current), { kind: 'up' }]);
    for (const [next, move] of steps) {
      if (next === null || seen.has(next)) continue;
      seen.add(next);
      cameFrom.set(next, { previous: current, move });
      queue.push(next);
    }
  }
  const moves: ForkMove[] = [];
  let cursor = to;
  while (cursor !== from) {
    const step = cameFrom.get(cursor);
    if (!step) return [];
    moves.push(step.move);
    cursor = step.previous;
  }
  return moves.reverse();
}

export interface CanonicalRun {
  actions: number;
  state: ForkState;
}

/**
 * The textbook run: fold the tree in postorder, walking straight to each next
 * node and declaring what it returns, until the fork is found; then walk each
 * leg down from the fork and seal it.
 */
export function simulateCanonical(level: ForkLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const apply = (move: ForkMove): void => {
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`canonical fork run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  };
  const limit = level.nodes.length * 6 + 8;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    if (state.phase === 'fold') {
      const target = nextToDeclare(level, state);
      if (target === null) break;
      for (const move of pathBetween(level.nodes, state.cursor, target)) apply(move);
      apply({ kind: 'declare', verdict: expectedVerdict(level, state.verdicts, target) });
    } else {
      const slot = state.legLengths[0] === null ? 0 : 1;
      const target = level.targets[slot];
      for (const move of pathBetween(level.nodes, state.cursor, target)) apply(move);
      apply({ kind: 'seal' });
    }
  }
  if (!isComplete(state)) throw new Error(`canonical fork run did not finish ${level.id}`);
  return { actions, state };
}

const node = (value: number, ...children: number[]): ForkNode => ({ value, children });

export const LEVELS: ForkLevel[] = [
  {
    id: 'fk-01',
    title: 'Where two hits meet',
    objective: 'Fold the tree in postorder and declare the node where both hits arrive.',
    lesson:
      'Every node hands one thing back to its parent: nil when neither marked node is below it, the hit when exactly one is, and the moment two hits arrive from two different children, that node is the lowest common ancestor. The answer is not searched for — it falls out of what the children return.',
    //        0(8)
    //    1(3)     2(12)
    //  3(1) 4(5)
    nodes: [node(8, 1, 2), node(3, 3, 4), node(12), node(1), node(5)],
    targets: [4, 2],
    fold: 'stop',
    legs: false,
    par: 13,
  },
  {
    id: 'fk-02',
    title: 'Return at the target',
    objective: 'Fold the tree without entering a marked node; stop the moment the fork declares.',
    lesson:
      'The binary recipe returns the moment it stands on p or q — whatever hangs below a target is never entered, because the target itself is already the answer for that whole subtree. And once two hits meet the answer is settled: every node above the fork only passes that same fork up, so the fold stops there.',
    //           0(20)
    //      1(9)        2(31)
    //   3(4)  4(14)   5(27) 6(40)
    //  7(2)  8(11)
    nodes: [
      node(20, 1, 2),
      node(9, 3, 4),
      node(31, 5, 6),
      node(4, 7),
      node(14, 8),
      node(27),
      node(40),
      node(2),
      node(11),
    ],
    targets: [7, 4],
    fold: 'stop',
    legs: false,
    par: 11,
  },
  {
    id: 'fk-03',
    title: 'Count the hits',
    objective: 'Fold an n-ary tree by counting hits, and let a marked node count itself.',
    lesson:
      'With any number of children there is no "left and right", only a count: hits below plus one if this node is itself marked. One hit is propagated upward, two or more make this node the fork — so a marked node standing on the path to the other one is its own lowest common ancestor.',
    //           0(15)
    //     1(6)   2(9)   3(22)
    //   4(2) 5(4)      6(18) 7(25) 8(30)
    nodes: [
      node(15, 1, 2, 3),
      node(6, 4, 5),
      node(9),
      node(22, 6, 7, 8),
      node(2),
      node(4),
      node(18),
      node(25),
      node(30),
    ],
    targets: [3, 7],
    fold: 'count',
    legs: false,
    par: 23,
  },
  {
    id: 'fk-04',
    title: 'Two legs down',
    objective: 'Find the fork, then walk and seal each leg from the fork down to its marked node.',
    lesson:
      'The distance between two nodes is not a search either: it is the depth of each one measured from their lowest common ancestor, and those two legs add up. Find the fork first, then count the edges down each side.',
    //           0(50)
    //      1(30)        2(70)
    //   3(20)  4(40)   5(60)  6(80)
    //  7(10)             8(65)
    nodes: [
      node(50, 1, 2),
      node(30, 3, 4),
      node(70, 5, 6),
      node(20, 7),
      node(40),
      node(60, 8),
      node(80),
      node(10),
      node(65),
    ],
    targets: [7, 4],
    fold: 'stop',
    legs: true,
    par: 16,
  },
  {
    id: 'fk-05',
    title: 'Levels below the fork',
    objective: 'Count hits through a wide tree, then seal both legs of the distance.',
    lesson:
      'A wide tree changes nothing about the fold: every child reports before its parent, one hit climbs, two hits stop the climb. The legs that hang below the fork are the level distance from it to each marked node, and their sum is the whole path between the two.',
    //             0(41)
    //      1(12)    2(28)     3(55)
    //   4(7) 5(9)            6(51) 7(58)
    //                       8(49)
    nodes: [
      node(41, 1, 2, 3),
      node(12, 4, 5),
      node(28),
      node(55, 6, 7),
      node(7),
      node(9),
      node(51, 8),
      node(58),
      node(49),
    ],
    targets: [8, 7],
    fold: 'count',
    legs: true,
    par: 28,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
