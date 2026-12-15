/**
 * Pure binary-tree traversal engine for the Canopy Walk dojo game.
 * The player walks a real tree with h/l/u and visits nodes with ↵; a visit is
 * legal only when that node is the next one the chosen DFS order demands, so
 * "left subtree first" stops being a rule to memorize and becomes the only
 * move the tree accepts.
 */

export type TraversalOrder = 'inorder' | 'preorder' | 'postorder';

export interface CanopyNode {
  value: number;
  /** Child indices into the level's node list, or null for a missing child. */
  left: number | null;
  right: number | null;
}

export interface CanopyLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** Index 0 is the root. */
  nodes: CanopyNode[];
  order: TraversalOrder;
  par: number;
}

export interface CanopyState {
  cursor: number;
  /** Node indices in the order they were visited. */
  visited: readonly number[];
}

export type CanopyMove = 'left' | 'right' | 'up' | 'visit';

type CanopyMoveError = 'complete' | 'noChild' | 'atRoot' | 'alreadyVisited' | 'outOfOrder';

export type CanopyMoveResult =
  | { ok: true; state: CanopyState; kind: 'move' | 'visit' }
  | { ok: false; reason: CanopyMoveError; expected?: number };

export function parentIndex(nodes: readonly CanopyNode[], index: number): number | null {
  for (let i = 0; i < nodes.length; i += 1) {
    if (nodes[i]!.left === index || nodes[i]!.right === index) return i;
  }
  return null;
}

export function depthOf(nodes: readonly CanopyNode[], index: number): number {
  let depth = 0;
  let cursor = parentIndex(nodes, index);
  while (cursor !== null && depth < nodes.length) {
    depth += 1;
    cursor = parentIndex(nodes, cursor);
  }
  return depth;
}

/** Nodes of the subtree rooted at `index`, including it. */
export function subtree(nodes: readonly CanopyNode[], index: number): number[] {
  const out: number[] = [];
  const stack = [index];
  while (stack.length) {
    const current = stack.pop()!;
    out.push(current);
    const node = nodes[current]!;
    if (node.right !== null) stack.push(node.right);
    if (node.left !== null) stack.push(node.left);
  }
  return out;
}

/** The one correct visiting order for this tree and traversal. */
export function traversalSequence(nodes: readonly CanopyNode[], order: TraversalOrder): number[] {
  const out: number[] = [];
  const walk = (index: number | null): void => {
    if (index === null) return;
    const node = nodes[index]!;
    if (order === 'preorder') out.push(index);
    walk(node.left);
    if (order === 'inorder') out.push(index);
    walk(node.right);
    if (order === 'postorder') out.push(index);
  };
  walk(nodes.length ? 0 : null);
  return out;
}

export function createState(_level: CanopyLevel): CanopyState {
  return { cursor: 0, visited: [] };
}

/** The node the traversal demands next, or null once the walk is done. */
export function nextTarget(level: CanopyLevel, state: CanopyState): number | null {
  const sequence = traversalSequence(level.nodes, level.order);
  return sequence[state.visited.length] ?? null;
}

export function isComplete(level: CanopyLevel, state: CanopyState): boolean {
  return state.visited.length === level.nodes.length;
}

export function applyMove(
  level: CanopyLevel,
  state: CanopyState,
  move: CanopyMove,
): CanopyMoveResult {
  if (isComplete(level, state)) return { ok: false, reason: 'complete' };
  const node = level.nodes[state.cursor]!;

  if (move === 'left' || move === 'right') {
    const child = move === 'left' ? node.left : node.right;
    if (child === null) return { ok: false, reason: 'noChild' };
    return { ok: true, kind: 'move', state: { ...state, cursor: child } };
  }

  if (move === 'up') {
    const parent = parentIndex(level.nodes, state.cursor);
    if (parent === null) return { ok: false, reason: 'atRoot' };
    return { ok: true, kind: 'move', state: { ...state, cursor: parent } };
  }

  if (state.visited.includes(state.cursor)) return { ok: false, reason: 'alreadyVisited' };
  const expected = nextTarget(level, state);
  if (expected === null) return { ok: false, reason: 'complete' };
  if (expected !== state.cursor) return { ok: false, reason: 'outOfOrder', expected };
  return {
    ok: true,
    kind: 'visit',
    state: { ...state, visited: [...state.visited, state.cursor] },
  };
}

/** Shortest walk between two nodes, as the moves the player would press. */
export function pathBetween(nodes: readonly CanopyNode[], from: number, to: number): CanopyMove[] {
  if (from === to) return [];
  const cameFrom = new Map<number, { previous: number; move: CanopyMove }>();
  const queue = [from];
  const seen = new Set([from]);
  while (queue.length) {
    const current = queue.shift()!;
    if (current === to) break;
    const node = nodes[current]!;
    const parent = parentIndex(nodes, current);
    const steps: [number | null, CanopyMove][] = [
      [node.left, 'left'],
      [node.right, 'right'],
      [parent, 'up'],
    ];
    for (const [next, move] of steps) {
      if (next === null || seen.has(next)) continue;
      seen.add(next);
      cameFrom.set(next, { previous: current, move });
      queue.push(next);
    }
  }
  const moves: CanopyMove[] = [];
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
  state: CanopyState;
}

/** The textbook walk: go straight to each next node and visit it. */
export function simulateCanonical(level: CanopyLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  for (let guard = 0; guard <= level.nodes.length * 4; guard += 1) {
    if (isComplete(level, state)) return { actions, state };
    const target = nextTarget(level, state);
    if (target === null) break;
    for (const move of pathBetween(level.nodes, state.cursor, target)) {
      const result = applyMove(level, state, move);
      if (!result.ok) throw new Error(`canonical walk blocked on ${level.id}: ${result.reason}`);
      state = result.state;
      actions += 1;
    }
    const visited = applyMove(level, state, 'visit');
    if (!visited.ok) throw new Error(`canonical visit rejected on ${level.id}: ${visited.reason}`);
    state = visited.state;
    actions += 1;
  }
  if (!isComplete(level, state)) throw new Error(`canonical walk did not finish ${level.id}`);
  return { actions, state };
}

const node = (
  value: number,
  left: number | null = null,
  right: number | null = null,
): CanopyNode => ({
  value,
  left,
  right,
});

export const LEVELS: CanopyLevel[] = [
  {
    id: 'cw-01',
    title: 'Left, node, right',
    objective: 'Visit all 5 nodes in inorder.',
    lesson:
      'Inorder is a promise about order: nothing is visited until its entire LEFT subtree is done. Walk down-left with h until there is no left child — that leaf is the first node of the whole traversal — then climb with u and take the right branch with l. On a binary search tree this exact walk prints the values in sorted order.',
    nodes: [node(8, 1, 2), node(3, 3, 4), node(10), node(1), node(6)],
    order: 'inorder',
    par: 12,
  },
  {
    id: 'cw-02',
    title: 'Node first',
    objective: 'Visit all 7 nodes in preorder.',
    lesson:
      'Preorder visits a node the moment you arrive, before either child. That is why it rebuilds a tree: the first value you read is always the root of whatever subtree you are standing in. Visit, then go left, and only climb back for the right branch once the left one is exhausted.',
    nodes: [node(5, 1, 2), node(3, 3, 4), node(9, 5, 6), node(2), node(4), node(7), node(11)],
    order: 'preorder',
    par: 17,
  },
  {
    id: 'cw-03',
    title: 'Children before the parent',
    objective: 'Visit all 7 nodes in postorder.',
    lesson:
      'Postorder is the accumulating order: a node is visited only after BOTH subtrees are done, so every answer it needs is already computed. Height, subtree sums, and “delete the whole tree” all run in this order — the parent is always last.',
    nodes: [node(5, 1, 2), node(3, 3, 4), node(9, 5, 6), node(2), node(4), node(7), node(11)],
    order: 'postorder',
    par: 19,
  },
  {
    id: 'cw-04',
    title: 'The long left spine',
    objective: 'Visit all 8 nodes of a lopsided tree in inorder.',
    lesson:
      'A skewed tree is the worst case every tree problem warns about: the walk is as deep as the tree is tall, so recursion here costs O(h) stack, not O(log n). Feel the depth — this is exactly the shape that overflows a stack when h is a million.',
    nodes: [
      node(20, 1, 7),
      node(15, 2),
      node(12, 3),
      node(9, 4),
      node(6, 5),
      node(4, 6),
      node(2),
      node(25),
    ],
    order: 'inorder',
    par: 21,
  },
  {
    id: 'cw-05',
    title: 'Full canopy',
    objective: 'Visit all 9 nodes in postorder — no wasted steps.',
    lesson:
      'The boss walk. Postorder on a full tree makes the pattern obvious: dive to the deepest-left leaf, take each sibling, then climb one level and take the parent. Every edge is crossed at most twice, which is why a traversal is O(n) no matter how the tree leans.',
    nodes: [
      node(50, 1, 2),
      node(30, 3, 4),
      node(70, 5, 6),
      node(20, 7, 8),
      node(40),
      node(60),
      node(80),
      node(10),
      node(25),
    ],
    order: 'postorder',
    par: 25,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
