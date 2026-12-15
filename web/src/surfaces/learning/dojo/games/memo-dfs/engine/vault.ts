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

export type VaultMode = 'topo' | 'longest' | 'clone' | 'cycle' | 'match';

/** 0 white (never entered), 1 gray (frame on the stack), 2 black (returned). */
type VaultColour = 0 | 1 | 2;

export interface VaultNode {
  label: string;
  /** Small second line under the label (the suffixes a regex state stands for). */
  sub?: string;
  /** Normalised drawing position in [0, 1]. */
  x: number;
  y: number;
  /** Match mode: a leaf that answers yes on its own. */
  accept?: boolean;
}

export type VaultShape = 'ring' | 'grid' | 'lattice' | 'chain';

export interface VaultLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  mode: VaultMode;
  shape: VaultShape;
  nodes: VaultNode[];
  /** Out-edges per node, in the order the recursion tries them. */
  edges: number[][];
  /** Roots, in the order the outer loop opens them. */
  roots: number[];
  par: number;
}

export interface VaultFrame {
  node: number;
  /** Next out-edge slot this frame will look at. */
  cursor: number;
  /** Clone mode: the copy has been written to the vault (pre-order stamp). */
  stamped: boolean;
  /** Longest mode: the best child answer seen so far. */
  best: number;
  /** Match mode: a branch already answered yes, so OR short-circuits. */
  known: boolean;
}

interface VaultCycle {
  from: number;
  to: number;
}

export interface VaultState {
  colour: readonly VaultColour[];
  /** What the vault holds per node; null until stamped. */
  memo: readonly (number | null)[];
  stack: readonly VaultFrame[];
  /** Nodes in the order their frames returned. */
  finish: readonly number[];
  /** Clone mode: copies allocated so far. */
  copies: number;
  cycle: VaultCycle | null;
  /** Edges consumed so far, keyed `from-slot`, with how they were consumed. */
  consumed: Readonly<Record<string, 'tree' | 'memo' | 'cycle'>>;
  done: boolean;
}

export type VaultMove =
  | { kind: 'descend' }
  | { kind: 'emit' }
  | { kind: 'reuse' }
  | { kind: 'cycle' }
  | { kind: 'return' }
  | { kind: 'next' };

type VaultMoveError =
  | 'done'
  | 'stackBusy'
  | 'noRootLeft'
  | 'stackEmpty'
  | 'needEmit'
  | 'emitNotHere'
  | 'alreadyEmitted'
  | 'noEdgeLeft'
  | 'answerKnown'
  | 'targetGray'
  | 'targetBlack'
  | 'targetWhite'
  | 'grayIsCycle'
  | 'grayNotStamped'
  | 'notCycleMode'
  | 'notGray'
  | 'edgesLeft';

export type VaultMoveResult =
  | {
      ok: true;
      state: VaultState;
      kind: VaultMove['kind'];
      /** The node the move acted from. */
      node: number;
      /** The node the move landed on or read, when there is one. */
      target?: number;
      /** The vault value the move wrote or read. */
      value?: number | null;
    }
  | {
      ok: false;
      reason: VaultMoveError;
      node?: number;
      target?: number;
      value?: number | null;
    };

function memoOnEntry(mode: VaultMode): boolean {
  return mode === 'clone';
}

export function createState(level: VaultLevel): VaultState {
  return {
    colour: new Array<VaultColour>(level.nodes.length).fill(0),
    memo: new Array<number | null>(level.nodes.length).fill(null),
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
  const colour = new Array<VaultColour>(level.nodes.length).fill(0);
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

function ring(index: number, total: number): { x: number; y: number } {
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / Math.max(total, 1);
  return { x: 0.5 + 0.42 * Math.cos(angle), y: 0.5 + 0.42 * Math.sin(angle) };
}

export function ringNodes(labels: string[]): VaultNode[] {
  return labels.map((label, index) => ({ label, ...ring(index, labels.length) }));
}

export function gridNodes(values: number[][]): VaultNode[] {
  const rows = values.length;
  const cols = values[0]!.length;
  const nodes: VaultNode[] = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      nodes.push({
        label: String(values[r]![c]),
        x: cols === 1 ? 0.5 : c / (cols - 1),
        y: rows === 1 ? 0.5 : r / (rows - 1),
      });
    }
  }
  return nodes;
}

/** Strictly-larger four-neighbours, up / left / right / down. */
export function gridEdges(values: number[][]): number[][] {
  const rows = values.length;
  const cols = values[0]!.length;
  const edges: number[][] = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const here = values[r]![c]!;
      const list: number[] = [];
      for (const [dr, dc] of [
        [-1, 0],
        [0, -1],
        [0, 1],
        [1, 0],
      ] as const) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nc < 0 || nr >= rows || nc >= cols) continue;
        if (values[nr]![nc]! > here) list.push(nr * cols + nc);
      }
      edges.push(list);
    }
  }
  return edges;
}

/**
 * The (i, j) lattice a regex matcher searches: from state (i, j) the recursion
 * asks whether s[i:] matches p[j:]. A star tries skipping the pair first, then
 * consuming one character while staying on the star, as btIsMatch does.
 */
export function regexLattice(s: string, p: string): Pick<VaultLevel, 'nodes' | 'edges' | 'roots'> {
  const ids = new Map<string, number>();
  const nodes: VaultNode[] = [];
  const edges: number[][] = [];
  const id = (i: number, j: number): number => {
    const key = `${i},${j}`;
    const hit = ids.get(key);
    if (hit !== undefined) return hit;
    const index = nodes.length;
    ids.set(key, index);
    nodes.push({
      label: `${i},${j}`,
      sub: `${s.slice(i) || 'ε'} ~ ${p.slice(j) || 'ε'}`,
      x: p.length === 0 ? 0.5 : j / p.length,
      y: s.length === 0 ? 0.5 : i / s.length,
      accept: i === s.length && j === p.length,
    });
    edges.push([]);
    return index;
  };
  const build = (i: number, j: number): number => {
    const me = id(i, j);
    if (edges[me]!.length > 0 || ids.size > 64) return me;
    if (j >= p.length) return me;
    const first = i < s.length && (p[j] === '.' || p[j] === s[i]);
    const list: number[] = [];
    if (p[j + 1] === '*') {
      list.push(build(i, j + 2));
      if (first) list.push(build(i + 1, j));
    } else if (first) {
      list.push(build(i + 1, j + 1));
    }
    edges[me] = list;
    return me;
  };
  const root = build(0, 0);
  return { nodes, edges, roots: [root] };
}

/**
 * The (i, j, diff) states of the two-encodings check: a digit run on either
 * side opens every prefix value as a branch, and letters are reconciled against
 * the pending difference one at a time. diff > 0 means the second string is
 * ahead by that many undecided characters.
 */
export function runLengthLattice(
  s1: string,
  s2: string,
): Pick<VaultLevel, 'nodes' | 'edges' | 'roots'> {
  const ids = new Map<string, number>();
  const nodes: VaultNode[] = [];
  const edges: number[][] = [];
  const isDigit = (ch: string | undefined): boolean => ch !== undefined && ch >= '0' && ch <= '9';
  const id = (i: number, j: number, diff: number): number => {
    const key = `${i},${j},${diff}`;
    const hit = ids.get(key);
    if (hit !== undefined) return hit;
    const index = nodes.length;
    ids.set(key, index);
    nodes.push({
      label: `${i},${j},${diff > 0 ? '+' : ''}${diff}`,
      sub: `${s1.slice(i) || 'ε'} ~ ${s2.slice(j) || 'ε'}`,
      x: 0,
      y: 0,
      accept: i === s1.length && j === s2.length && diff === 0,
    });
    edges.push([]);
    return index;
  };
  const build = (i: number, j: number, diff: number): number => {
    const me = id(i, j, diff);
    if (edges[me]!.length > 0 || ids.size > 64) return me;
    const list: number[] = [];
    if (i < s1.length && isDigit(s1[i])) {
      let value = 0;
      for (let k = i; k < s1.length && isDigit(s1[k]); k += 1) {
        value = value * 10 + Number(s1[k]);
        list.push(build(k + 1, j, diff - value));
      }
    } else if (j < s2.length && isDigit(s2[j])) {
      let value = 0;
      for (let k = j; k < s2.length && isDigit(s2[k]); k += 1) {
        value = value * 10 + Number(s2[k]);
        list.push(build(i, k + 1, diff + value));
      }
    } else if (diff === 0) {
      if (i < s1.length && j < s2.length && s1[i] === s2[j]) list.push(build(i + 1, j + 1, 0));
    } else if (diff > 0) {
      if (i < s1.length) list.push(build(i + 1, j, diff - 1));
    } else if (j < s2.length) {
      list.push(build(i, j + 1, diff + 1));
    }
    edges[me] = list;
    return me;
  };
  const root = build(0, 0, 0);
  // Layered by how much input is consumed, spread within the layer by discovery.
  const layers = new Map<number, number[]>();
  nodes.forEach((node, index) => {
    const [i, j] = node.label.split(',').map(Number) as [number, number];
    const depth = i + j;
    layers.set(depth, [...(layers.get(depth) ?? []), index]);
  });
  const depths = [...layers.keys()].sort((a, b) => a - b);
  depths.forEach((depth, column) => {
    const members = layers.get(depth)!;
    members.forEach((index, row) => {
      nodes[index]!.x = depths.length === 1 ? 0.5 : column / (depths.length - 1);
      nodes[index]!.y = members.length === 1 ? 0.5 : row / (members.length - 1);
    });
  });
  return { nodes, edges, roots: [root] };
}

/** Undirected edges become one out-edge each way, neighbours in id order. */
export function undirectedEdges(
  count: number,
  pairs: readonly (readonly [number, number])[],
): number[][] {
  const lists: number[][] = Array.from({ length: count }, () => []);
  for (const [a, b] of pairs) {
    lists[a]!.push(b);
    lists[b]!.push(a);
  }
  for (const list of lists) list.sort((x, y) => x - y);
  return lists;
}

const LONGEST_GRID = [
  [3, 4, 5],
  [2, 9, 6],
];

const REGEX = regexLattice('ab', 'a*.*a*');

export const LEVELS: VaultLevel[] = [
  {
    id: 'mv-01',
    title: 'Stamp on return',
    objective: 'Walk the whole DAG depth-first and stamp every node as its frame returns.',
    lesson:
      'A recursive DFS is a stack of open frames. The top frame looks at one out-edge at a time: a white target is entered and pushed, a black one was finished earlier and is only read, and a frame with nothing left to ask returns — which is the moment its node is stamped black.',
    mode: 'topo',
    shape: 'ring',
    nodes: ringNodes(['A', 'B', 'C', 'D', 'E']),
    edges: [[1, 2], [3], [3], [], [0]],
    roots: [0, 1, 2, 3, 4],
    par: 12,
  },
  {
    id: 'mv-02',
    title: 'Vault the answer',
    objective: 'Memoize the longest increasing path from every cell: 1 + the best child.',
    lesson:
      'Every cell asks its strictly-larger neighbours for their answer. A neighbour still white is entered; one already stamped is read from the vault for one key instead of being walked again. That single read is the whole difference between exponential and O(m·n).',
    mode: 'longest',
    shape: 'grid',
    nodes: gridNodes(LONGEST_GRID),
    edges: gridEdges(LONGEST_GRID),
    roots: [0, 1, 2, 3, 4, 5],
    par: 15,
  },
  {
    id: 'mv-03',
    title: 'Copy before you recurse',
    objective:
      'Clone the graph: allocate the copy on entry, then link every neighbour to its copy.',
    lesson:
      'Clone graph memoizes on ENTRY, not on return: the copy goes into the map before any neighbour is touched, so a neighbour that points back finds it there and links to it. Recursing first would chase the cycle forever.',
    mode: 'clone',
    shape: 'ring',
    nodes: ringNodes(['1', '2', '3', '4']),
    edges: undirectedEdges(4, [
      [0, 1],
      [0, 3],
      [1, 2],
      [2, 3],
    ]),
    roots: [0],
    par: 17,
  },
  {
    id: 'mv-04',
    title: 'Gray means loop',
    objective:
      'Find the cycle: an edge into a node whose frame is still open, or prove there is none.',
    lesson:
      'Three colours settle directed cycle detection. Black is safe — every path out of it was exhausted without a loop. Gray is a frame still on the stack, so an edge into gray closes a loop through the current path. Only that edge is a cycle.',
    mode: 'cycle',
    shape: 'ring',
    nodes: ringNodes(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']),
    edges: [[1, 2], [3], [3], [4], [], [6], [3, 7], [5]],
    roots: [0, 1, 2, 3, 4, 5, 6, 7],
    par: 16,
  },
  {
    id: 'mv-05',
    title: 'Short circuit',
    objective: 'Match "ab" against "a*.*a*": OR the branches, stop as soon as one says yes.',
    lesson:
      'btIsMatch(i, j) asks whether s[i:] matches p[j:]. A star opens two branches — skip the pair, or consume one character and stay — and the frame ORs them, returning the moment a branch says yes. States reached twice are read from the vault, never re-searched.',
    mode: 'match',
    shape: 'lattice',
    nodes: REGEX.nodes,
    edges: REGEX.edges,
    roots: REGEX.roots,
    par: 21,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
