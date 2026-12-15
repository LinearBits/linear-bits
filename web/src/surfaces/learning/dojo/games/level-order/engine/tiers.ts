/**
 * Pure queue level-order engine for the Tier Queue dojo game.
 * The player runs breadth-first search over a real tree by hand: pop the FIFO
 * head, push its children in order, and close the level only once exactly the
 * `sz = len(q)` nodes snapshotted at its start have been popped. Each mode adds
 * the one move its problem adds — zigzag toggles the fill direction between
 * levels, side view appends the pop whose index is sz-1 — so the keys ARE the
 * loop the recipe writes.
 */

export type TiersMode = 'levels' | 'zigzag' | 'sideview';

export type TiersArity = 'binary' | 'nary';

export interface TiersNode {
  value: number;
  /**
   * Binary: exactly two slots, left then right, null where a child is missing.
   * N-ary: every entry is a child, in the order they are pushed.
   */
  children: readonly (number | null)[];
}

export interface TiersLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  mode: TiersMode;
  arity: TiersArity;
  /** Index 0 is the root. */
  nodes: TiersNode[];
  par: number;
}

export interface TiersState {
  /** The FIFO, head first. */
  queue: readonly number[];
  /** `sz = len(q)` as snapshotted when the open level began. */
  sz: number;
  /** Pops made on the open level so far. */
  popped: number;
  /** The node just popped whose children are still owed, or null. */
  current: number | null;
  /** Position in `current`'s child list of the next child to push. */
  nextChild: number;
  /** Zero-based index of the open level. */
  level: number;
  /** The open level's row: sz slots, filled by index (zigzag: from the far end on right-to-left levels). */
  row: readonly (number | null)[];
  /** Closed rows in level order. Side view rows hold the one appended value. */
  rows: readonly (readonly number[])[];
  /** Zigzag: the direction the open level fills in. */
  leftToRight: boolean;
  /** Zigzag: the flag has been toggled since the last close (level 0 needs none). */
  toggled: boolean;
  /** Side view: the open level's rightmost pop has been appended. */
  recorded: boolean;
  done: boolean;
}

export type TiersMove =
  | { kind: 'pop' }
  | { kind: 'push'; slot: 'left' | 'right' }
  | { kind: 'pushChild' }
  | { kind: 'record' }
  | { kind: 'toggle' }
  | { kind: 'close' };

type TiersMoveError =
  | 'done'
  | 'childrenOwed'
  | 'snapshotSpent'
  | 'queueEmpty'
  | 'nothingPopped'
  | 'notBinary'
  | 'notNary'
  | 'noLeftChild'
  | 'noRightChild'
  | 'leftPushed'
  | 'leftFirst'
  | 'noChildLeft'
  | 'notSideview'
  | 'alreadyRecorded'
  | 'notLast'
  | 'notZigzag'
  | 'alreadyToggled'
  | 'levelOpen'
  | 'levelShort'
  | 'notRecorded'
  | 'notToggled';

export type TiersMoveResult =
  | {
      ok: true;
      state: TiersState;
      kind: TiersMove['kind'];
      /** Pop: the node index that left the queue. */
      node?: number;
      /** Pop / push: the value involved. */
      value?: number;
      /** Close: the row just committed. */
      closed?: readonly number[];
    }
  | {
      ok: false;
      reason: TiersMoveError;
      /** How many children the popped node still owes. */
      owed?: number;
      /** Pops still needed on this level, or the pop index the move landed on. */
      index?: number;
      sz?: number;
      value?: number;
    };

function existingChildren(node: TiersNode): number[] {
  return node.children.filter((child): child is number => child !== null);
}

function nextChildFrom(node: TiersNode, from: number): number {
  let at = from;
  while (at < node.children.length && node.children[at] === null) at += 1;
  return at;
}

/** Parent of `index`, or null for the root. */
export function parentIndex(nodes: readonly TiersNode[], index: number): number | null {
  for (let i = 0; i < nodes.length; i += 1) {
    if (nodes[i]!.children.includes(index)) return i;
  }
  return null;
}

export function depthOf(nodes: readonly TiersNode[], index: number): number {
  let depth = 0;
  let cursor = parentIndex(nodes, index);
  while (cursor !== null && depth < nodes.length) {
    depth += 1;
    cursor = parentIndex(nodes, cursor);
  }
  return depth;
}

/** Node indices grouped by level, each level in left-to-right pop order. */
export function levelsOf(nodes: readonly TiersNode[]): number[][] {
  if (nodes.length === 0) return [];
  const out: number[][] = [];
  let frontier = [0];
  while (frontier.length > 0) {
    out.push(frontier);
    const next: number[] = [];
    for (const index of frontier) next.push(...existingChildren(nodes[index]!));
    frontier = next;
  }
  return out;
}

/** The answer the mode's loop produces on this tree. */
export function expectedRows(level: Pick<TiersLevel, 'mode' | 'nodes'>): number[][] {
  return levelsOf(level.nodes).map((tier, depth) => {
    const values = tier.map((index) => level.nodes[index]!.value);
    if (level.mode === 'sideview') return [values[values.length - 1]!];
    if (level.mode === 'zigzag' && depth % 2 === 1) return [...values].reverse();
    return values;
  });
}

export function createState(level: TiersLevel): TiersState {
  const sz = level.nodes.length > 0 ? 1 : 0;
  return {
    queue: sz ? [0] : [],
    sz,
    popped: 0,
    current: null,
    nextChild: 0,
    level: 0,
    row: Array.from({ length: sz }, () => null),
    rows: [],
    leftToRight: true,
    toggled: true,
    recorded: false,
    done: level.nodes.length === 0,
  };
}

export function isComplete(state: TiersState): boolean {
  return state.done;
}

/** Children of `current` not yet pushed, in push order. */
export function owedChildren(level: TiersLevel, state: TiersState): number[] {
  if (state.current === null) return [];
  const node = level.nodes[state.current]!;
  return node.children.slice(state.nextChild).filter((child): child is number => child !== null);
}

function afterPush(level: TiersLevel, state: TiersState, child: number, at: number): TiersState {
  const node = level.nodes[state.current!]!;
  const nextChild = nextChildFrom(node, at + 1);
  const exhausted = nextChild >= node.children.length;
  return {
    ...state,
    queue: [...state.queue, child],
    current: exhausted ? null : state.current,
    nextChild: exhausted ? 0 : nextChild,
  };
}

export function applyMove(level: TiersLevel, state: TiersState, move: TiersMove): TiersMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const owed = owedChildren(level, state);

  if (move.kind === 'pop') {
    if (state.current !== null) return { ok: false, reason: 'childrenOwed', owed: owed.length };
    if (state.popped >= state.sz) return { ok: false, reason: 'snapshotSpent', sz: state.sz };
    if (level.mode === 'zigzag' && !state.toggled) return { ok: false, reason: 'notToggled' };
    const node = state.queue[0];
    if (node === undefined) return { ok: false, reason: 'queueEmpty' };
    const index = state.popped;
    const slot = level.mode === 'zigzag' && !state.leftToRight ? state.sz - 1 - index : index;
    const row = [...state.row];
    row[slot] = level.nodes[node]!.value;
    const tree = level.nodes[node]!;
    const nextChild = nextChildFrom(tree, 0);
    const hasChildren = nextChild < tree.children.length;
    return {
      ok: true,
      kind: 'pop',
      node,
      value: tree.value,
      state: {
        ...state,
        queue: state.queue.slice(1),
        popped: index + 1,
        current: hasChildren ? node : null,
        nextChild: hasChildren ? nextChild : 0,
        row,
      },
    };
  }

  if (move.kind === 'push') {
    if (level.arity !== 'binary') return { ok: false, reason: 'notBinary' };
    if (state.current === null) return { ok: false, reason: 'nothingPopped' };
    const node = level.nodes[state.current]!;
    const [left, right] = node.children;
    if (move.slot === 'left') {
      if (left === null || left === undefined) return { ok: false, reason: 'noLeftChild' };
      if (state.nextChild > 0)
        return { ok: false, reason: 'leftPushed', value: level.nodes[left]!.value };
      return {
        ok: true,
        kind: 'push',
        value: level.nodes[left]!.value,
        state: afterPush(level, state, left, 0),
      };
    }
    if (right === null || right === undefined) return { ok: false, reason: 'noRightChild' };
    if (state.nextChild === 0 && left !== null && left !== undefined) {
      return { ok: false, reason: 'leftFirst', value: level.nodes[left]!.value };
    }
    return {
      ok: true,
      kind: 'push',
      value: level.nodes[right]!.value,
      state: afterPush(level, state, right, 1),
    };
  }

  if (move.kind === 'pushChild') {
    if (level.arity !== 'nary') return { ok: false, reason: 'notNary' };
    if (state.current === null) return { ok: false, reason: 'nothingPopped' };
    const child = level.nodes[state.current]!.children[state.nextChild];
    if (child === null || child === undefined) return { ok: false, reason: 'noChildLeft' };
    return {
      ok: true,
      kind: 'pushChild',
      value: level.nodes[child]!.value,
      state: afterPush(level, state, child, state.nextChild),
    };
  }

  if (move.kind === 'record') {
    if (level.mode !== 'sideview') return { ok: false, reason: 'notSideview' };
    if (state.popped === 0) return { ok: false, reason: 'nothingPopped' };
    if (state.recorded) return { ok: false, reason: 'alreadyRecorded' };
    if (state.popped !== state.sz) {
      return { ok: false, reason: 'notLast', index: state.popped - 1, sz: state.sz };
    }
    return {
      ok: true,
      kind: 'record',
      value: state.row[state.sz - 1]!,
      state: { ...state, recorded: true },
    };
  }

  if (move.kind === 'toggle') {
    if (level.mode !== 'zigzag') return { ok: false, reason: 'notZigzag' };
    if (state.popped > 0) return { ok: false, reason: 'levelOpen' };
    if (state.toggled) return { ok: false, reason: 'alreadyToggled' };
    return {
      ok: true,
      kind: 'toggle',
      state: { ...state, leftToRight: !state.leftToRight, toggled: true },
    };
  }

  // close
  if (state.current !== null) return { ok: false, reason: 'childrenOwed', owed: owed.length };
  if (state.popped < state.sz) {
    return { ok: false, reason: 'levelShort', index: state.sz - state.popped, sz: state.sz };
  }
  if (level.mode === 'sideview' && !state.recorded) return { ok: false, reason: 'notRecorded' };
  const values = state.row.filter((value): value is number => value !== null);
  const closed = level.mode === 'sideview' ? [values[values.length - 1]!] : values;
  const sz = state.queue.length;
  return {
    ok: true,
    kind: 'close',
    closed,
    state: {
      ...state,
      sz,
      popped: 0,
      current: null,
      nextChild: 0,
      level: state.level + 1,
      row: Array.from({ length: sz }, () => null),
      rows: [...state.rows, closed],
      toggled: level.mode !== 'zigzag',
      recorded: false,
      done: sz === 0,
    },
  };
}

export interface CanonicalRun {
  actions: number;
  state: TiersState;
}

/** The next move the recipe's loop would make from this state. */
export function canonicalMove(level: TiersLevel, state: TiersState): TiersMove {
  if (state.current !== null) {
    if (level.arity === 'nary') return { kind: 'pushChild' };
    return { kind: 'push', slot: state.nextChild === 0 ? 'left' : 'right' };
  }
  if (level.mode === 'sideview' && state.popped === state.sz && !state.recorded) {
    return { kind: 'record' };
  }
  if (state.popped >= state.sz) return { kind: 'close' };
  if (level.mode === 'zigzag' && !state.toggled) return { kind: 'toggle' };
  return { kind: 'pop' };
}

/**
 * The textbook run: pop sz nodes, push each one's children in order, apply the
 * mode's per-level rule, close, repeat until the queue is empty.
 */
export function simulateCanonical(level: TiersLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = level.nodes.length * 4 + 8;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const result = applyMove(level, state, canonicalMove(level, state));
    if (!result.ok) throw new Error(`canonical tiers run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical tiers run did not finish ${level.id}`);
}

function binary(value: number, left: number | null = null, right: number | null = null): TiersNode {
  return { value, children: [left, right] };
}

function nary(value: number, ...children: number[]): TiersNode {
  return { value, children };
}

export const LEVELS: TiersLevel[] = [
  {
    id: 'lt-01',
    title: 'Snapshot the queue',
    objective: 'Pop the head, push its children, and close each level after exactly sz pops.',
    lesson:
      'A queue on its own has no idea where one level ends and the next begins. Reading its length before you start popping — sz = len(q) — is the whole trick: those sz nodes are this level, and everything you push while draining them is the next one.',
    mode: 'levels',
    arity: 'binary',
    nodes: [binary(8, 1, 2), binary(3, 3, null), binary(12, null, 4), binary(1), binary(15)],
    par: 12,
  },
  {
    id: 'lt-02',
    title: 'Every child in turn',
    objective: 'Drain the frontier of an n-ary tree, pushing each child in order.',
    lesson:
      'With any number of children the loop does not change: the row is the frontier you snapshotted, and the next frontier is all of their children, pushed in the order they sit. One c per child keeps that order honest.',
    mode: 'levels',
    arity: 'nary',
    nodes: [nary(5, 1, 2, 3), nary(9, 4, 5), nary(2), nary(7, 6), nary(4), nary(6), nary(1)],
    par: 16,
  },
  {
    id: 'lt-03',
    title: 'Toggle each level',
    objective: 'Run the same BFS, flipping the fill direction before every new level.',
    lesson:
      'Zigzag is level order plus one flag. The queue still pops left to right; only where each value lands changes — index i on one level, sz-1-i on the next. Toggle the flag once at every level boundary after the first and never touch the queue.',
    mode: 'zigzag',
    arity: 'binary',
    nodes: [
      binary(4, 1, 2),
      binary(9, 3, 4),
      binary(6, 5, 6),
      binary(2),
      binary(11),
      binary(5),
      binary(8),
    ],
    par: 18,
  },
  {
    id: 'lt-04',
    title: 'Last of the level',
    objective: 'Append the value of the pop whose index is sz-1, and only that one.',
    lesson:
      'The right side view is not the right spine. It is the last node popped on each level — i == sz-1 — which the snapshot hands you for free. No extra pass, no second queue.',
    mode: 'sideview',
    arity: 'binary',
    nodes: [binary(7, 1, 2), binary(3, 3, 4), binary(10, 5, null), binary(1), binary(5), binary(9)],
    par: 17,
  },
  {
    id: 'lt-05',
    title: 'The hidden side',
    objective: 'Take the last pop of each level on a tree whose right spine runs out early.',
    lesson:
      'When the right subtree is shallow, the rightmost node of a deeper level lives under the left one. Following right pointers would miss it; counting to sz-1 cannot.',
    mode: 'sideview',
    arity: 'binary',
    nodes: [
      binary(6, 1, 2),
      binary(2, 3, 4),
      binary(14, null, 5),
      binary(1, 6, null),
      binary(4, null, 7),
      binary(17),
      binary(0),
      binary(5),
    ],
    par: 23,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
