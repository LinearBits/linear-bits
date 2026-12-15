/**
 * Pure path-stack DFS engine for the Delve dojo game.
 * One walker carries a path buffer down a graph, a binary tree or a grid:
 * every descent pushes the node it enters, every return pops it, and the
 * buffer is only ever read at a target — copied at the destination or at a
 * leaf, or handed back whole the moment the first path is found.
 *
 * Three modes, each the loop of one problem family:
 *   paths  — every simple path source→dest; on-path nodes are closed, the
 *            walk records at dest and returns without descending further.
 *   first  — the first path source→dest on a grid; visited never clears, the
 *            walk returns true (and ends) the moment it stands on dest.
 *   leaves — every root-to-leaf path of a binary tree; a leaf is any node
 *            with no children, and every leaf copies the buffer.
 */

export type DelveMode = 'paths' | 'first' | 'leaves';

type DelveShape = 'graph' | 'tree' | 'grid';

export interface DelveNode {
  label: string;
  /** Board column (grid: the cell column). */
  x: number;
  /** Board row (grid: the cell row). */
  y: number;
}

export interface DelveGrid {
  rows: number;
  cols: number;
  /** Cells the walk can never enter, as [row, col]. */
  walls: [number, number][];
}

export interface DelveLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  mode: DelveMode;
  shape: DelveShape;
  nodes: DelveNode[];
  /** adj[i]: the exits of node i in the order the loop tries them (at most 4). */
  adj: number[][];
  source: number;
  /** The destination — null in leaves mode, where every leaf is a target. */
  dest: number | null;
  /** Grid boards only: the shape of the room and its walls. */
  grid?: DelveGrid;
  par: number;
}

/** One frame of the recursion: the node the walk is standing in and how much of its exit list it has consumed. */
export interface DelveFrame {
  node: number;
  /** How many exits, in order, this frame has already dealt with. */
  tried: number;
  /** Whether the buffer has been recorded at this node. */
  acted: boolean;
}

export interface DelveState {
  /** The recursion stack — the path buffer, bottom to top. */
  stack: readonly DelveFrame[];
  /** paths/leaves: the nodes on the path. first: every node ever entered. */
  visited: readonly boolean[];
  /** Every path recorded so far. */
  ledger: readonly (readonly number[])[];
  done: boolean;
}

export type DelveMove = { kind: 'go'; slot: number } | { kind: 'act' } | { kind: 'pop' };

type DelveMoveError =
  | 'done'
  | 'noSuchEdge'
  | 'edgeTried'
  | 'edgeClosed'
  | 'edgeOutOfOrder'
  | 'atTarget'
  | 'actOff'
  | 'actTwice'
  | 'actFirst'
  | 'edgesLeft';

export type DelveMoveResult =
  | {
      ok: true;
      state: DelveState;
      kind: DelveMove['kind'];
      /** go: the node entered. pop: the node left. */
      node: number;
      /** act: the path just recorded. */
      recorded?: readonly number[];
      /** go: exits before this one that the loop skipped because they were closed. */
      skipped?: number;
    }
  | {
      ok: false;
      reason: DelveMoveError;
      /** The node the walk is standing in. */
      node: number;
      /** The 1-based exit the loop tries next, or null when none is open. */
      next: number | null;
      /** edgeClosed: the node that exit leads into. */
      into?: number;
      /** noSuchEdge: how many exits the node has. */
      exits?: number;
    };

export function top(state: DelveState): DelveFrame | undefined {
  return state.stack[state.stack.length - 1];
}

/** Whether the buffer should be read here: the destination, or any leaf in leaves mode. */
export function isTarget(level: DelveLevel, node: number): boolean {
  if (level.mode === 'leaves') return level.adj[node]!.length === 0;
  return node === level.dest;
}

/**
 * The 0-based exit the loop tries next from the top frame: the first exit not
 * yet dealt with whose node is open. Closed exits cost nothing — the loop
 * `continue`s past them.
 */
export function nextOpenSlot(level: DelveLevel, state: DelveState): number | null {
  const frame = top(state);
  if (!frame) return null;
  const exits = level.adj[frame.node]!;
  for (let slot = frame.tried; slot < exits.length; slot += 1) {
    if (!state.visited[exits[slot]!]) return slot;
  }
  return null;
}

export function pathNodes(state: DelveState): number[] {
  return state.stack.map((frame) => frame.node);
}

export function createState(level: DelveLevel): DelveState {
  const visited = level.nodes.map(() => false);
  visited[level.source] = true;
  return {
    stack: [{ node: level.source, tried: 0, acted: false }],
    visited,
    ledger: [],
    done: false,
  };
}

export function isComplete(state: DelveState): boolean {
  return state.done;
}

function refuse(
  reason: DelveMoveError,
  level: DelveLevel,
  state: DelveState,
  extra: { into?: number; exits?: number } = {},
): DelveMoveResult {
  const next = nextOpenSlot(level, state);
  return {
    ok: false,
    reason,
    node: top(state)?.node ?? level.source,
    next: next === null ? null : next + 1,
    ...extra,
  };
}

export function applyMove(level: DelveLevel, state: DelveState, move: DelveMove): DelveMoveResult {
  if (state.done) return refuse('done', level, state);
  const frame = top(state)!;
  const node = frame.node;
  const exits = level.adj[node]!;
  const target = isTarget(level, node);

  if (move.kind === 'go') {
    const slot = move.slot - 1;
    if (target && level.mode !== 'leaves') return refuse('atTarget', level, state);
    if (slot < 0 || slot >= exits.length)
      return refuse('noSuchEdge', level, state, { exits: exits.length });
    if (slot < frame.tried) return refuse('edgeTried', level, state);
    const into = exits[slot]!;
    if (state.visited[into]) return refuse('edgeClosed', level, state, { into });
    const next = nextOpenSlot(level, state)!;
    if (slot > next) return refuse('edgeOutOfOrder', level, state);
    const visited = [...state.visited];
    visited[into] = true;
    const stack = [
      ...state.stack.slice(0, -1),
      { ...frame, tried: slot + 1 },
      { node: into, tried: 0, acted: false },
    ];
    return {
      ok: true,
      kind: 'go',
      node: into,
      skipped: slot - frame.tried,
      state: { ...state, stack, visited },
    };
  }

  if (move.kind === 'act') {
    if (!target) return refuse('actOff', level, state);
    if (frame.acted) return refuse('actTwice', level, state);
    const recorded = pathNodes(state);
    const stack = [...state.stack.slice(0, -1), { ...frame, acted: true }];
    return {
      ok: true,
      kind: 'act',
      node,
      recorded,
      state: {
        ...state,
        stack,
        ledger: [...state.ledger, recorded],
        // The first path found is handed straight back: `return true` all the way up.
        done: level.mode === 'first',
      },
    };
  }

  if (target) {
    if (!frame.acted) return refuse('actFirst', level, state);
  } else if (nextOpenSlot(level, state) !== null) {
    return refuse('edgesLeft', level, state);
  }
  const stack = state.stack.slice(0, -1);
  const visited = [...state.visited];
  // Only the first-path walk keeps its visited marks; the others unmark on return.
  if (level.mode !== 'first') visited[node] = false;
  return {
    ok: true,
    kind: 'pop',
    node,
    state: { ...state, stack, visited, done: stack.length === 0 },
  };
}

export interface CanonicalRun {
  actions: number;
  state: DelveState;
}

/**
 * The textbook walk: record at a target, else take the next open exit in
 * order, else return. Throws when the board cannot be finished.
 */
export function simulateCanonical(level: DelveLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const edges = level.adj.reduce((sum, exits) => sum + exits.length, 0);
  // Every simple path prefix is pushed at most once per distinct prefix; small boards only.
  const limit = 4 * (level.nodes.length + edges) * 2 ** Math.min(level.nodes.length, 12) + 64;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const frame = top(state)!;
    let move: DelveMove;
    if (isTarget(level, frame.node)) {
      move = frame.acted ? { kind: 'pop' } : { kind: 'act' };
    } else {
      const slot = nextOpenSlot(level, state);
      move = slot === null ? { kind: 'pop' } : { kind: 'go', slot: slot + 1 };
    }
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`canonical delve run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical delve run did not finish ${level.id}`);
}

/** Every simple path source→dest, in the order the loop records them — the answer the paths walk must produce. */
export function allSimplePaths(level: DelveLevel): number[][] {
  const out: number[][] = [];
  const onPath = level.nodes.map(() => false);
  const path: number[] = [];
  const walk = (node: number): void => {
    path.push(node);
    onPath[node] = true;
    if (node === level.dest) out.push([...path]);
    else for (const next of level.adj[node]!) if (!onPath[next]) walk(next);
    onPath[node] = false;
    path.pop();
  };
  walk(level.source);
  return out;
}

/** Every root-to-leaf path of a leaves board, left subtree before right. */
export function allLeafPaths(level: DelveLevel): number[][] {
  const out: number[][] = [];
  const path: number[] = [];
  const walk = (node: number): void => {
    path.push(node);
    const kids = level.adj[node]!;
    if (kids.length === 0) out.push([...path]);
    else for (const kid of kids) walk(kid);
    path.pop();
  };
  walk(level.source);
  return out;
}

/** Whether a grid walk can reach dest from source at all. */
export function isReachable(level: DelveLevel): boolean {
  if (level.dest === null) return true;
  const seen = level.nodes.map(() => false);
  const queue = [level.source];
  seen[level.source] = true;
  while (queue.length) {
    const node = queue.shift()!;
    if (node === level.dest) return true;
    for (const next of level.adj[node]!) {
      if (seen[next]) continue;
      seen[next] = true;
      queue.push(next);
    }
  }
  return false;
}

/**
 * Left-to-right layers for a graph board: a node's column is its BFS depth from
 * the source, its row its rank inside that column. Positions are unit cells.
 * A node the source cannot reach has no depth, so it is parked in its own
 * trailing column rather than drawn among the source's neighbours.
 */
export function layerGraph(
  adj: readonly (readonly number[])[],
  source: number,
): [number, number][] {
  const depth = adj.map(() => -1);
  depth[source] = 0;
  const queue = [source];
  while (queue.length) {
    const node = queue.shift()!;
    for (const next of adj[node]!) {
      if (depth[next] !== -1) continue;
      depth[next] = depth[node]! + 1;
      queue.push(next);
    }
  }
  const deepest = Math.max(0, ...depth);
  const columns = new Map<number, number[]>();
  depth.forEach((column, node) => {
    const at = column === -1 ? deepest + 1 : column;
    columns.set(at, [...(columns.get(at) ?? []), node]);
  });
  const tallest = Math.max(...[...columns.values()].map((column) => column.length));
  const out: [number, number][] = adj.map(() => [0, 0]);
  for (const [column, members] of columns) {
    const offset = (tallest - members.length) / 2;
    members.forEach((node, rank) => {
      out[node] = [column, offset + rank];
    });
  }
  return out;
}

/**
 * Top-down layout for a binary tree: depth down, and across only as wide as the
 * tree has leaves — leaves take the next free column, an inner node centres over
 * the children it owns. Giving every node its own column instead would make a
 * twelve-node tree twice as wide as the board can draw legibly.
 */
export function layoutTree(adj: readonly (readonly number[])[], root: number): [number, number][] {
  const out: [number, number][] = adj.map(() => [0, 0]);
  let column = 0;
  const walk = (node: number, depth: number): void => {
    const kids = adj[node]!;
    if (kids.length === 0) {
      out[node] = [column, depth];
      column += 1;
      return;
    }
    for (const kid of kids) walk(kid, depth + 1);
    const spread = kids.map((kid) => out[kid]![0]);
    out[node] = [(Math.min(...spread) + Math.max(...spread)) / 2, depth];
  };
  walk(root, 0);
  return out;
}

/** The exit order the grid walk uses: right, down, left, up — the authored dirs table. */
export const GRID_DIRS: readonly [number, number][] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];

/**
 * A grid board from its rows of '.' (open), '#' (wall), 'S' (source) and 'D'
 * (destination). Open cells become nodes; each cell's exits follow GRID_DIRS.
 */
export function gridBoard(rows: readonly string[]): {
  nodes: DelveNode[];
  adj: number[][];
  source: number;
  dest: number;
  grid: DelveGrid;
} {
  const height = rows.length;
  const width = rows[0]!.length;
  const index = new Map<string, number>();
  const nodes: DelveNode[] = [];
  const walls: [number, number][] = [];
  let source = -1;
  let dest = -1;
  rows.forEach((row, r) => {
    [...row].forEach((cell, c) => {
      if (cell === '#') {
        walls.push([r, c]);
        return;
      }
      index.set(`${r},${c}`, nodes.length);
      if (cell === 'S') source = nodes.length;
      if (cell === 'D') dest = nodes.length;
      nodes.push({ label: `${r},${c}`, x: c, y: r });
    });
  });
  if (source === -1 || dest === -1) throw new Error('grid board needs an S and a D');
  const adj = nodes.map((node) =>
    GRID_DIRS.map(([dr, dc]) => index.get(`${node.y + dr},${node.x + dc}`)).filter(
      (id): id is number => id !== undefined,
    ),
  );
  return { nodes, adj, source, dest, grid: { rows: height, cols: width, walls } };
}

function graphLevel(
  base: Pick<DelveLevel, 'id' | 'title' | 'objective' | 'lesson' | 'par'>,
  adj: number[][],
  dest: number,
): DelveLevel {
  const spots = layerGraph(adj, 0);
  return {
    ...base,
    mode: 'paths',
    shape: 'graph',
    nodes: adj.map((_, node) => ({ label: String(node), x: spots[node]![0], y: spots[node]![1] })),
    adj,
    source: 0,
    dest,
  };
}

function treeLevel(
  base: Pick<DelveLevel, 'id' | 'title' | 'objective' | 'lesson' | 'par'>,
  values: number[],
  adj: number[][],
): DelveLevel {
  const spots = layoutTree(adj, 0);
  return {
    ...base,
    mode: 'leaves',
    shape: 'tree',
    nodes: values.map((value, node) => ({
      label: String(value),
      x: spots[node]![0],
      y: spots[node]![1],
    })),
    adj,
    source: 0,
    dest: null,
  };
}

function gridLevel(
  base: Pick<DelveLevel, 'id' | 'title' | 'objective' | 'lesson' | 'par'>,
  rows: string[],
): DelveLevel {
  return { ...base, mode: 'first', shape: 'grid', ...gridBoard(rows) };
}

export const LEVELS: DelveLevel[] = [
  treeLevel(
    {
      id: 'dv-01',
      title: 'Leaf copies',
      objective:
        'Walk the tree left child first; copy the path at every leaf and pop on every return.',
      lesson:
        'The path buffer is the recursion stack made visible: push on the way down, pop on the way up. It is only ever read at a leaf, and the copy must happen before the pop or the leaf is gone from it.',
      par: 14,
    },
    [5, 3, 8, 1, 4, 9],
    [[1, 2], [3, 4], [5], [], [], []],
  ),
  graphLevel(
    {
      id: 'dv-02',
      title: 'Every road to the gate',
      objective:
        'Record every path from 0 to 4 — snapshot at the gate, then return and keep walking.',
      lesson:
        'Finding one path is not the job: at the destination the walk snapshots the buffer and returns, and the loop above it goes on to the next exit. Nothing on this board repeats, so every push is new ground.',
      par: 18,
    },
    [[1, 2], [3, 4], [3], [4], []],
    4,
  ),
  graphLevel(
    {
      id: 'dv-03',
      title: 'Loop closed',
      objective:
        'Same walk, but two roads lead back — an exit into a node already on the path is skipped.',
      lesson:
        'On-path nodes are the only ones closed: a node you popped is open again from another road. That is what makes this an all-simple-paths walk rather than a visited-set sweep, and why the marks come off on return.',
      par: 24,
    },
    [[1, 2], [2, 3], [0, 3], [1, 4], []],
    4,
  ),
  gridLevel(
    {
      id: 'dv-04',
      title: 'First door found',
      objective:
        'Exits go right, down, left, up. Walk until you stand on D, hand the path back, and stop.',
      lesson:
        'This walk wants one path, not all of them, so visited never clears: a dead end you backed out of stays closed. The moment D is underfoot the buffer is the answer and true climbs the whole stack.',
      par: 19,
    },
    ['S....', '.###.', '.....', '.###.', 'D.#..'],
  ),
  graphLevel(
    {
      id: 'dv-05',
      title: 'The whole delve',
      objective:
        'Six caverns, loops in both directions, every path from 0 to 5 in the order the loop finds them.',
      lesson:
        'Push, look, record or descend, pop: the same four beats on every node. The order the exits are tried is the order the paths come out, which is why the loop never picks a favourite road.',
      par: 29,
    },
    [[1, 2], [3], [4, 1], [5, 2], [5, 0], []],
    5,
  ),
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
