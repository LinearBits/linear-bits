/**
 * Pure bridge-finding engine for the Fault Line dojo game.
 * A survey crew walks a cave system depth-first: every cavern is stamped with
 * the moment it was FIRST entered (its discovery number) and with the earliest
 * arrival anything beneath it can still reach (its low-link). The whole point of
 * Tarjan's rule falls out of those two numbers — a tunnel from u down to v is
 * the only way in exactly when low[v] > disc[u], because then nothing under v
 * has any route back to u or above it.
 *
 * The walk order is the engine's, not the player's: it always takes the
 * lowest-numbered neighbour it has not looked at yet, and it never looks back
 * along the tunnel it arrived through. So the player is never guessing which
 * cavern comes next — they supply the three decisions the algorithm actually
 * makes, plus the verdict on every tunnel they climb back out of.
 */

type FaultLineEdge = readonly [number, number];

export interface FaultLineLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** Caverns, numbered 0..nodes-1; the survey always starts at cavern 0. */
  nodes: number;
  /** Undirected tunnels — connected, no self-loops, no repeated pairs. */
  edges: readonly FaultLineEdge[];
  par: number;
}

/** The tunnel just climbed, waiting for the player's verdict. */
export interface FaultLinePending {
  child: number;
  parent: number;
}

export interface FaultLineState {
  /** Arrival number per cavern, 1-based; 0 means never entered. */
  disc: readonly number[];
  /** Earliest arrival each cavern can still reach from below. */
  low: readonly number[];
  /** Cavern each one was entered from; -1 for the root and for unentered ones. */
  parent: readonly number[];
  /** Next adjacency slot each cavern will look at. */
  cursor: readonly number[];
  /** The chain of caverns the crew is standing in, mouth of the cave first. */
  stack: readonly number[];
  backEdges: readonly FaultLineEdge[];
  bridges: readonly FaultLineEdge[];
  pending: FaultLinePending | null;
  timer: number;
  done: boolean;
}

export type FaultLineMove =
  | { kind: 'descend' }
  | { kind: 'back' }
  | { kind: 'unwind' }
  | { kind: 'verdict'; bridge: boolean };

type FaultLineMoveError =
  | 'done'
  | 'awaitingVerdict'
  | 'noVerdictPending'
  | 'noNeighbourLeft'
  | 'neighbourVisited'
  | 'neighbourUnvisited'
  | 'hasNeighbourLeft'
  | 'atRoot'
  | 'notBridge'
  | 'isBridge';

export type FaultLineMoveResult =
  | {
      ok: true;
      state: FaultLineState;
      kind: FaultLineMove['kind'];
      /** Cavern the move started from — the child for an unwind or a verdict. */
      from: number;
      /** Cavern the move landed on — the parent for an unwind or a verdict. */
      to: number;
      /** Arrival or low-link the move settled on, for the feedback line. */
      mark: number;
      bridge?: boolean;
    }
  | {
      ok: false;
      reason: FaultLineMoveError;
      node?: number;
      neighbour?: number;
      /** Low-link of the cavern under judgment, on a verdict rejection. */
      low?: number;
      /** Arrival of the cavern above it, on a verdict rejection. */
      disc?: number;
    };

export function edgeKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

/** Sorted neighbour lists — the walk order the player can always predict. */
export function adjacency(level: FaultLineLevel): number[][] {
  const lists: number[][] = Array.from({ length: level.nodes }, () => []);
  for (const [a, b] of level.edges) {
    lists[a]!.push(b);
    lists[b]!.push(a);
  }
  for (const list of lists) list.sort((x, y) => x - y);
  return lists;
}

/**
 * Where a cavern's scan currently stands. The tunnel back to the parent is not
 * a decision — a DFS never treats it as a back edge — so it is skipped for free
 * rather than charged as a move. Levels carry no parallel tunnels, so exactly
 * one slot per cavern is ever skipped this way.
 */
function scan(
  level: FaultLineLevel,
  state: FaultLineState,
  node: number,
): { index: number; neighbour: number | null } {
  const list = adjacency(level)[node]!;
  let index = state.cursor[node]!;
  while (index < list.length && list[index] === state.parent[node]) index += 1;
  return { index, neighbour: index < list.length ? list[index]! : null };
}

export function currentNode(state: FaultLineState): number {
  return state.stack[state.stack.length - 1]!;
}

/** The tunnel the crew is about to decide on, or null once the cavern is done. */
export function nextNeighbour(level: FaultLineLevel, state: FaultLineState): number | null {
  return scan(level, state, currentNode(state)).neighbour;
}

/** Tarjan's rule itself: is the pending tunnel the only way into the child? */
export function isCut(state: FaultLineState, pending: FaultLinePending): boolean {
  return state.low[pending.child]! > state.disc[pending.parent]!;
}

export function createState(level: FaultLineLevel): FaultLineState {
  const disc = new Array<number>(level.nodes).fill(0);
  const low = new Array<number>(level.nodes).fill(0);
  disc[0] = 1;
  low[0] = 1;
  return {
    disc,
    low,
    parent: new Array<number>(level.nodes).fill(-1),
    cursor: new Array<number>(level.nodes).fill(0),
    stack: [0],
    backEdges: [],
    bridges: [],
    pending: null,
    timer: 1,
    done: level.nodes <= 1,
  };
}

export function isComplete(state: FaultLineState): boolean {
  return state.done;
}

/**
 * The survey is over when the crew is back at the mouth with nothing left to
 * check — and every cavern numbered. A level whose tunnels do not connect can
 * never satisfy the second half, which is what keeps a malformed generated
 * board from being handed to a player as a level.
 */
function settle(level: FaultLineLevel, state: FaultLineState): FaultLineState {
  if (state.pending || state.stack.length !== 1) return state;
  if (scan(level, state, state.stack[0]!).neighbour !== null) return state;
  if (state.disc.some((arrival) => arrival === 0)) return state;
  return { ...state, done: true };
}

export function applyMove(
  level: FaultLineLevel,
  state: FaultLineState,
  move: FaultLineMove,
): FaultLineMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const node = currentNode(state);

  if (move.kind === 'verdict') {
    const pending = state.pending;
    if (!pending) return { ok: false, reason: 'noVerdictPending', node };
    const cut = isCut(state, pending);
    const low = state.low[pending.child]!;
    const disc = state.disc[pending.parent]!;
    if (move.bridge !== cut) {
      return {
        ok: false,
        reason: cut ? 'isBridge' : 'notBridge',
        node: pending.child,
        neighbour: pending.parent,
        low,
        disc,
      };
    }
    const bridges = cut
      ? [...state.bridges, [pending.parent, pending.child] as FaultLineEdge]
      : state.bridges;
    return {
      ok: true,
      kind: 'verdict',
      from: pending.child,
      to: pending.parent,
      mark: low,
      bridge: cut,
      state: settle(level, { ...state, bridges, pending: null }),
    };
  }

  // Nothing else moves while a climbed tunnel is still unjudged.
  if (state.pending) {
    return {
      ok: false,
      reason: 'awaitingVerdict',
      node: state.pending.child,
      neighbour: state.pending.parent,
    };
  }

  if (move.kind === 'unwind') {
    if (state.stack.length === 1) return { ok: false, reason: 'atRoot', node };
    const { neighbour } = scan(level, state, node);
    if (neighbour !== null) return { ok: false, reason: 'hasNeighbourLeft', node, neighbour };
    const parent = state.parent[node]!;
    const low = [...state.low];
    // Whatever the child could reach, the parent can reach through the child.
    low[parent] = Math.min(low[parent]!, state.low[node]!);
    return {
      ok: true,
      kind: 'unwind',
      from: node,
      to: parent,
      mark: state.low[node]!,
      state: { ...state, low, stack: state.stack.slice(0, -1), pending: { child: node, parent } },
    };
  }

  const { index, neighbour } = scan(level, state, node);
  if (neighbour === null) return { ok: false, reason: 'noNeighbourLeft', node };
  const cursor = [...state.cursor];
  cursor[node] = index + 1;

  if (move.kind === 'descend') {
    if (state.disc[neighbour] !== 0) {
      return { ok: false, reason: 'neighbourVisited', node, neighbour };
    }
    const timer = state.timer + 1;
    const disc = [...state.disc];
    const low = [...state.low];
    const parent = [...state.parent];
    disc[neighbour] = timer;
    low[neighbour] = timer;
    parent[neighbour] = node;
    return {
      ok: true,
      kind: 'descend',
      from: node,
      to: neighbour,
      mark: timer,
      state: settle(level, {
        ...state,
        disc,
        low,
        parent,
        cursor,
        timer,
        stack: [...state.stack, neighbour],
      }),
    };
  }

  if (state.disc[neighbour] === 0) {
    return { ok: false, reason: 'neighbourUnvisited', node, neighbour };
  }
  const low = [...state.low];
  // A back edge never touches the neighbour's low-link, only this cavern's.
  low[node] = Math.min(low[node]!, state.disc[neighbour]!);
  return {
    ok: true,
    kind: 'back',
    from: node,
    to: neighbour,
    mark: low[node]!,
    state: settle(level, {
      ...state,
      low,
      cursor,
      backEdges: [...state.backEdges, [node, neighbour] as FaultLineEdge],
    }),
  };
}

export type FaultLineEdgeKind = 'idle' | 'tree' | 'back' | 'bridge';

/** What the board should draw for each tunnel, in the level's own edge order. */
export function classifyEdges(level: FaultLineLevel, state: FaultLineState): FaultLineEdgeKind[] {
  const back = new Set(state.backEdges.map(([a, b]) => edgeKey(a, b)));
  const cut = new Set(state.bridges.map(([a, b]) => edgeKey(a, b)));
  return level.edges.map(([a, b]) => {
    if (cut.has(edgeKey(a, b))) return 'bridge';
    if (state.parent[b] === a || state.parent[a] === b) return 'tree';
    if (back.has(edgeKey(a, b))) return 'back';
    return 'idle';
  });
}

/** The tunnels the crew is currently standing inside, for the highlighted path. */
export function stackEdges(state: FaultLineState): Set<string> {
  const keys = new Set<string>();
  for (let index = 1; index < state.stack.length; index += 1) {
    keys.add(edgeKey(state.stack[index - 1]!, state.stack[index]!));
  }
  return keys;
}

export interface CanonicalRun {
  actions: number;
  state: FaultLineState;
}

/** The move the textbook DFS would make from here. */
function canonicalMove(level: FaultLineLevel, state: FaultLineState): FaultLineMove {
  if (state.pending) return { kind: 'verdict', bridge: isCut(state, state.pending) };
  const neighbour = nextNeighbour(level, state);
  if (neighbour === null) return { kind: 'unwind' };
  return state.disc[neighbour] === 0 ? { kind: 'descend' } : { kind: 'back' };
}

/**
 * The textbook run: descend into every fresh cavern, record every tunnel that
 * lands on a cavern already numbered, and judge each climb the moment it
 * happens. Its action count is the level's par — and for any connected simple
 * graph it works out to exactly nodes + 2 · tunnels - 1, because every tunnel is
 * looked at from both ends. That doubling is also why a `b` press comes in two
 * flavours: from the deeper cavern it is a genuine climb back up and the
 * low-link drops, and from the shallower one it points down at a cavern the
 * survey has already finished, where min(low, disc) cannot move anything.
 */
export function simulateCanonical(level: FaultLineLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = level.nodes * 3 + level.edges.length * 2 + 8;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const result = applyMove(level, state, canonicalMove(level, state));
    if (!result.ok) {
      throw new Error(`canonical fault-line survey blocked on ${level.id}: ${result.reason}`);
    }
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical fault-line survey did not finish ${level.id}`);
}

export const LEVELS: FaultLineLevel[] = [
  {
    id: 'fl-01',
    title: 'Everything is the only way in',
    objective: 'Survey five caverns in a line — nothing loops back.',
    lesson:
      'The discovery number is when you FIRST walked into a cavern, and it never changes again. In a line of caverns nothing below can reach back past the cavern above it, so every single tunnel is the only way in.',
    nodes: 5,
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ],
    par: 12,
  },
  {
    id: 'fl-02',
    title: 'The loop protects itself',
    objective: 'A loop of three with a tail of two: only the tail is fragile.',
    lesson:
      'The low-link is the earliest arrival anything beneath you can still reach. Inside a loop the deepest cavern reaches back to where the loop began, so the loop keeps its own tunnels — the tail hanging off it has no such rescue.',
    nodes: 5,
    edges: [
      [0, 1],
      [0, 2],
      [1, 2],
      [2, 3],
      [3, 4],
    ],
    par: 14,
  },
  {
    id: 'fl-03',
    title: 'One tunnel between two loops',
    objective: 'Two loops joined by a single tunnel — find the one that matters.',
    lesson:
      'If nothing beneath a cavern can reach past the one you climbed from, the tunnel between them is the only way in. Two loops joined by one tunnel put that rule on display: six caverns, seven tunnels, exactly one fault line.',
    nodes: 6,
    edges: [
      [0, 1],
      [0, 2],
      [1, 2],
      [2, 3],
      [3, 4],
      [3, 5],
      [4, 5],
    ],
    par: 19,
  },
  {
    id: 'fl-04',
    title: 'The tunnel that reaches back',
    objective: 'One tunnel climbing back from the deep saves the four it spans.',
    lesson:
      'Record a back edge and the low-link travels: the deepest cavern reaches an early arrival, and every cavern it unwinds through inherits that reach. Four tunnels you would otherwise have called fault lines are saved by a single tunnel climbing back up.',
    nodes: 7,
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [2, 6],
    ],
    par: 20,
  },
  {
    id: 'fl-05',
    title: 'The whole survey',
    objective: 'Eight caverns: two loops, two links, one dead end.',
    lesson:
      'Nothing in the rule ever looks at the whole map — each cavern reports one number up to its parent and the verdict falls out of a comparison. That is why the survey costs one pass over the tunnels no matter how tangled the cave is.',
    nodes: 8,
    edges: [
      [0, 1],
      [0, 2],
      [1, 2],
      [2, 3],
      [3, 4],
      [3, 5],
      [4, 5],
      [5, 6],
      [6, 7],
    ],
    par: 25,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
