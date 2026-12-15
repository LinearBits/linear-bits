/**
 * Pure postorder-fold engine for the Return Post dojo game.
 * Every tree problem in this family runs the same loop: call into each child,
 * wait for what it returns, and resolve this node from those returns before
 * returning to the parent. The player performs exactly that — a call is a
 * descent, a return is a resolve that pops the cursor to the parent — and the
 * decision at each node is the one the recipe actually makes: name the tallest
 * child (height), pull each child's total into the ledger (sum), raise the −1
 * flag (balance), or bump the global best with L + R (diameter).
 */

export type FoldMode = 'height' | 'sum' | 'balanced' | 'diameter' | 'leaves';

export type FoldArity = 'binary' | 'nary';

/** N-ary boards number their children 1..4 on the keyboard. */
export const MAX_CHILDREN = 4;

export interface FoldNode {
  value: number;
  /**
   * Binary trees hold exactly two slots, null where a child is missing (nil).
   * N-ary trees hold 0..MAX_CHILDREN real children and no nulls.
   */
  children: (number | null)[];
}

export interface FoldLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  mode: FoldMode;
  arity: FoldArity;
  /** Index 0 is the root. */
  nodes: FoldNode[];
  par: number;
}

/** Sum mode: a child's return pulled into its parent's ledger. */
interface FoldTerm {
  node: number;
  slot: number;
}

export interface FoldState {
  /** The node whose call is live — always an unresolved node. */
  cursor: number;
  /** What each node returned, or null while its call is still open. */
  returned: readonly (number | null)[];
  /** Sum mode: the terms already added to each node's ledger. */
  added: readonly FoldTerm[];
  /** Diameter mode: the longest through-node path seen so far, in edges. */
  best: number;
  done: boolean;
}

export type FoldMove =
  | { kind: 'descend' }
  | { kind: 'child'; slot: number }
  | { kind: 'sentinel' }
  | { kind: 'bump' }
  | { kind: 'return' };

type FoldMoveError =
  | 'done'
  | 'allReturned'
  | 'childPending'
  | 'noSuchChild'
  | 'nilChild'
  | 'notTallest'
  | 'sentinelOwed'
  | 'balancedHere'
  | 'noSentinel'
  | 'bumpOwed'
  | 'noGain'
  | 'noGlobal'
  | 'alreadyAdded'
  | 'termMissing'
  | 'hasChildren';

export type FoldMoveResult =
  | {
      ok: true;
      state: FoldState;
      kind: FoldMove['kind'];
      /** The value this key returned to the parent, if it resolved the node. */
      returned?: number;
      /** Sum mode: the child's return this key pulled into the ledger. */
      added?: number;
      /** Diameter mode: the new global best this key set. */
      bumped?: number;
    }
  | {
      ok: false;
      reason: FoldMoveError;
      /** The child slot the refusal is about. */
      slot?: number;
      /** A number the refusal names: a child's return, L + R, or the left side. */
      value?: number;
      /** Its counterpart: the tallest return, best, or the right side. */
      other?: number;
      /** Balance: the slot whose −1 already settles this node. */
      flagged?: number;
    };

export interface FoldChild {
  slot: number;
  child: number;
}

/** The real children of a node, with the slot each sits in. */
export function realChildren(node: FoldNode): FoldChild[] {
  const out: FoldChild[] = [];
  node.children.forEach((child, slot) => {
    if (child !== null) out.push({ slot, child });
  });
  return out;
}

export function parentOf(nodes: readonly FoldNode[], index: number): number | null {
  for (let i = 0; i < nodes.length; i += 1) {
    if (nodes[i]!.children.includes(index)) return i;
  }
  return null;
}

export function depthOf(nodes: readonly FoldNode[], index: number): number {
  let depth = 0;
  let cursor = parentOf(nodes, index);
  while (cursor !== null && depth < nodes.length) {
    depth += 1;
    cursor = parentOf(nodes, cursor);
  }
  return depth;
}

/** What a node with no real children returns: the base case of each recipe. */
function baseValue(mode: FoldMode, node: FoldNode): number {
  if (mode === 'sum') return node.value;
  if (mode === 'leaves') return 0;
  return 1;
}

/**
 * The height-shaped folds read a missing child as nil, and nil returns 0.
 * Sum mode never asks for a nil side, and leaves mode refuses to name one.
 */
function sideValue(state: FoldState, child: number | null): number {
  if (child === null) return 0;
  return state.returned[child] ?? 0;
}

/** Binary sides [L, R] of the cursor's node, nil read as 0. */
export function sidesOf(level: FoldLevel, state: FoldState, index: number): [number, number] {
  const node = level.nodes[index]!;
  return [sideValue(state, node.children[0] ?? null), sideValue(state, node.children[1] ?? null)];
}

export function isAdded(state: FoldState, node: number, slot: number): boolean {
  return state.added.some((term) => term.node === node && term.slot === slot);
}

/** Sum mode: what the cursor's ledger currently totals — its value plus the added terms. */
export function ledgerTotal(level: FoldLevel, state: FoldState, index: number): number {
  const node = level.nodes[index]!;
  return realChildren(node).reduce(
    (total, { slot, child }) =>
      isAdded(state, index, slot) ? total + (state.returned[child] ?? 0) : total,
    node.value,
  );
}

/**
 * What every node returns under the recipe, computed straight from the tree.
 * Balance short-circuits in play, but the full table is what the board and the
 * tests compare against, so it is computed for every node here.
 */
export function expectedReturns(level: FoldLevel): number[] {
  const out = new Array<number>(level.nodes.length).fill(0);
  const fold = (index: number): number => {
    const node = level.nodes[index]!;
    const real = realChildren(node);
    const returns = real.map(({ child }) => fold(child));
    let value: number;
    if (real.length === 0) {
      value = baseValue(level.mode, node);
    } else if (level.mode === 'sum') {
      value = node.value + returns.reduce((a, b) => a + b, 0);
    } else if (level.mode === 'balanced') {
      const bySlot = new Map(real.map(({ slot }, at) => [slot, returns[at]!]));
      const l = bySlot.get(0) ?? 0;
      const r = bySlot.get(1) ?? 0;
      value = returns.includes(-1) || Math.abs(l - r) > 1 ? -1 : 1 + Math.max(l, r);
    } else {
      value = 1 + Math.max(...returns);
    }
    out[index] = value;
    return value;
  };
  if (level.nodes.length) fold(0);
  return out;
}

/** Diameter mode: the longest path in the tree, in edges — max over nodes of L + R. */
export function trueDiameter(level: FoldLevel): number {
  const heights = expectedReturns({ ...level, mode: 'height' });
  let best = 0;
  level.nodes.forEach((node) => {
    const [l, r] = [node.children[0] ?? null, node.children[1] ?? null].map((child) =>
      child === null ? 0 : heights[child]!,
    ) as [number, number];
    best = Math.max(best, l + r);
  });
  return best;
}

/** Leaves mode: the rounds of leaf removal, round k holding every node of height k. */
export function leafRounds(returned: readonly (number | null)[]): number[][] {
  const rounds: number[][] = [];
  returned.forEach((value, index) => {
    if (value === null) return;
    while (rounds.length <= value) rounds.push([]);
    rounds[value]!.push(index);
  });
  return rounds;
}

export function createState(level: FoldLevel): FoldState {
  return {
    cursor: 0,
    returned: level.nodes.map(() => null),
    added: [],
    best: 0,
    done: false,
  };
}

export function isComplete(state: FoldState): boolean {
  return state.done;
}

/** The first child of the cursor whose call has not returned yet. */
export function pendingChild(level: FoldLevel, state: FoldState): FoldChild | null {
  const node = level.nodes[state.cursor]!;
  return realChildren(node).find(({ child }) => state.returned[child] === null) ?? null;
}

/** Balance: the slot whose −1 already settles the cursor's node, if any. */
export function flaggedChild(level: FoldLevel, state: FoldState): FoldChild | null {
  const node = level.nodes[state.cursor]!;
  return realChildren(node).find(({ child }) => state.returned[child] === -1) ?? null;
}

function settle(state: FoldState, level: FoldLevel, value: number, kind: FoldMove['kind']) {
  const returned = [...state.returned];
  returned[state.cursor] = value;
  const parent = parentOf(level.nodes, state.cursor);
  const next: FoldState =
    parent === null ? { ...state, returned, done: true } : { ...state, returned, cursor: parent };
  return { ok: true as const, kind, returned: value, state: next };
}

export function applyMove(level: FoldLevel, state: FoldState, move: FoldMove): FoldMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const node = level.nodes[state.cursor]!;
  const real = realChildren(node);
  const pending = pendingChild(level, state);
  const flagged = level.mode === 'balanced' ? flaggedChild(level, state) : null;
  const [l, r] = sidesOf(level, state, state.cursor);

  if (move.kind === 'descend') {
    // Once a child has reported −1, the recipe returns −1 without calling the
    // rest: a descent here is the work the short-circuit exists to skip.
    if (flagged) return { ok: false, reason: 'sentinelOwed', flagged: flagged.slot };
    if (!pending) return { ok: false, reason: 'allReturned' };
    return { ok: true, kind: 'descend', state: { ...state, cursor: pending.child } };
  }

  if (move.kind === 'sentinel') {
    if (level.mode !== 'balanced') return { ok: false, reason: 'noSentinel' };
    if (flagged) return settle(state, level, -1, 'sentinel');
    if (pending) return { ok: false, reason: 'childPending', slot: pending.slot };
    if (Math.abs(l - r) > 1) return settle(state, level, -1, 'sentinel');
    return { ok: false, reason: 'balancedHere', value: l, other: r };
  }

  if (move.kind === 'bump') {
    if (level.mode !== 'diameter') return { ok: false, reason: 'noGlobal' };
    if (pending) return { ok: false, reason: 'childPending', slot: pending.slot };
    const through = l + r;
    if (through <= state.best)
      return { ok: false, reason: 'noGain', value: through, other: state.best };
    return { ok: true, kind: 'bump', bumped: through, state: { ...state, best: through } };
  }

  if (move.kind === 'child') {
    const { slot } = move;
    if (slot < 0 || slot >= node.children.length) return { ok: false, reason: 'noSuchChild', slot };
    // A −1 already home settles this node before any sibling is even asked —
    // and before nil is worth talking about, since beside a −1 nil's 0 is the
    // larger number and the usual "nil is never the taller side" is false here.
    if (flagged) return { ok: false, reason: 'sentinelOwed', flagged: flagged.slot };
    const child = node.children[slot];
    if (child === null || child === undefined) return { ok: false, reason: 'nilChild', slot };
    const value = state.returned[child];
    // The refusal names the child `d` will call into, which is the first one
    // still open — not necessarily the slot the player just pressed.
    if (value === null || value === undefined)
      return { ok: false, reason: 'childPending', slot: pending?.slot ?? slot };

    if (level.mode === 'sum') {
      if (isAdded(state, state.cursor, slot))
        return { ok: false, reason: 'alreadyAdded', slot, value };
      return {
        ok: true,
        kind: 'child',
        added: value,
        state: { ...state, added: [...state.added, { node: state.cursor, slot }] },
      };
    }

    // Naming the tallest child IS the height return: 1 + that child's height.
    if (pending) return { ok: false, reason: 'childPending', slot: pending.slot };
    if (level.mode === 'balanced' && Math.abs(l - r) > 1) {
      return { ok: false, reason: 'sentinelOwed', value: l, other: r };
    }
    if (level.mode === 'diameter' && l + r > state.best) {
      return { ok: false, reason: 'bumpOwed', value: l + r, other: state.best };
    }
    const tallest = Math.max(...real.map(({ child: c }) => state.returned[c] ?? 0));
    if (value < tallest) return { ok: false, reason: 'notTallest', slot, value, other: tallest };
    return settle(state, level, 1 + value, 'child');
  }

  // return
  if (level.mode === 'sum') {
    if (pending) return { ok: false, reason: 'childPending', slot: pending.slot };
    const missing = real.find(({ slot }) => !isAdded(state, state.cursor, slot));
    if (missing) return { ok: false, reason: 'termMissing', slot: missing.slot };
    return settle(state, level, ledgerTotal(level, state, state.cursor), 'return');
  }
  if (flagged) return { ok: false, reason: 'sentinelOwed', flagged: flagged.slot };
  if (real.length > 0) return { ok: false, reason: 'hasChildren' };
  return settle(state, level, baseValue(level.mode, node), 'return');
}

/** The move the recipe makes next from this state — the textbook postorder fold. */
export function canonicalMove(level: FoldLevel, state: FoldState): FoldMove {
  const node = level.nodes[state.cursor]!;
  const real = realChildren(node);
  if (level.mode === 'balanced' && flaggedChild(level, state)) return { kind: 'sentinel' };
  if (pendingChild(level, state)) return { kind: 'descend' };
  const [l, r] = sidesOf(level, state, state.cursor);
  if (level.mode === 'balanced' && Math.abs(l - r) > 1) return { kind: 'sentinel' };
  if (level.mode === 'sum') {
    const next = real.find(({ slot }) => !isAdded(state, state.cursor, slot));
    return next ? { kind: 'child', slot: next.slot } : { kind: 'return' };
  }
  if (level.mode === 'diameter' && l + r > state.best) return { kind: 'bump' };
  if (real.length === 0) return { kind: 'return' };
  let tallest = real[0]!;
  for (const entry of real) {
    if ((state.returned[entry.child] ?? 0) > (state.returned[tallest.child] ?? 0)) tallest = entry;
  }
  return { kind: 'child', slot: tallest.slot };
}

export interface CanonicalRun {
  actions: number;
  state: FoldState;
}

/**
 * The textbook run: call into each child in order, resolve every node the
 * moment its children have returned, and let the −1 flag cut the balance walk
 * short. Every keypress counts, so par is the exact keystroke cost.
 */
export function simulateCanonical(level: FoldLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = level.nodes.length * 8 + 8;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const result = applyMove(level, state, canonicalMove(level, state));
    if (!result.ok) throw new Error(`canonical fold blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical fold did not finish ${level.id}`);
}

const bin = (value: number, left: number | null = null, right: number | null = null): FoldNode => ({
  value,
  children: [left, right],
});

const nary = (value: number, ...children: number[]): FoldNode => ({ value, children });

export const LEVELS: FoldLevel[] = [
  {
    id: 'pf-01',
    title: 'One plus the taller child',
    objective: 'Return the height of every subtree, leaves first, root last.',
    lesson:
      'Height is a postorder fold: a node cannot know how tall it is until both children have said how tall they are. A leaf returns 1 — its nil children count 0 — and every parent returns 1 plus the taller of the two returns. The decision at each node is only ever which child that is.',
    mode: 'height',
    arity: 'binary',
    nodes: [bin(8, 1, 2), bin(3, 3, 4), bin(10, 5, 6), bin(1), bin(6), bin(9), bin(14)],
    par: 13,
  },
  {
    id: 'pf-02',
    title: 'The ledger of returns',
    objective: 'Return val + sum(L) + sum(R) at every node.',
    lesson:
      'A subtree sum is assembled, not looked up: each child hands back the total of everything under it, the parent pulls those totals into its ledger, adds its own value, and returns the lot. Skip a term and a whole subtree goes missing from the answer.',
    mode: 'sum',
    arity: 'binary',
    nodes: [bin(4, 1, 2), bin(7, 3, null), bin(2, null, 4), bin(5), bin(9)],
    par: 13,
  },
  {
    id: 'pf-03',
    title: 'Any number of children',
    objective: 'Return 1 + the tallest child on an N-ary tree, naming children by number.',
    lesson:
      'Nothing about the fold cares that a node has two children rather than four: call into every child, wait for every return, then take the tallest and add one. The base case is the same leaf returning 1, and the order is the same postorder.',
    mode: 'height',
    arity: 'nary',
    nodes: [
      nary(5, 1, 2, 3),
      nary(2, 4, 5),
      nary(7),
      nary(3, 6),
      nary(1),
      nary(8),
      nary(6, 7),
      nary(4),
    ],
    par: 15,
  },
  {
    id: 'pf-04',
    title: 'The −1 flag',
    objective: 'Return each height, or −1 the moment a subtree is lopsided.',
    lesson:
      'The height return doubles as a flag. With both children back, |L − R| > 1 means this node is unbalanced and it returns −1 instead of a height; and once any child has returned −1, the parent returns −1 at once, without calling the other side. One pass answers both questions.',
    mode: 'balanced',
    arity: 'binary',
    nodes: [
      bin(12, 1, 2),
      bin(5, 3, 4),
      bin(20, 5, 6),
      bin(2),
      bin(8),
      bin(15, 7, null),
      bin(25),
      bin(14, 8, null),
      bin(13),
    ],
    par: 15,
  },
  {
    id: 'pf-05',
    title: 'The bend kept aside',
    objective: 'Return each height, and bump the global best whenever L + R beats it.',
    lesson:
      'The longest path in a tree bends through some node, and at that node it spans L + R edges — the two child heights. The fold still returns 1 + max(L, R) upward, but before it does it compares L + R with a best kept outside the recursion. Two numbers, one pass.',
    mode: 'diameter',
    arity: 'binary',
    nodes: [
      bin(9, 1, 2),
      bin(4, 3, 4),
      bin(16, 5, 6),
      bin(2, 7, null),
      bin(6, null, 8),
      bin(11),
      bin(20, 9, null),
      bin(1),
      bin(7),
      bin(18),
    ],
    par: 22,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
