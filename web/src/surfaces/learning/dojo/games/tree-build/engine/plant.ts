/**
 * Pure engine for the Root Nursery dojo game: rebuilding a binary tree from a
 * sequence in a fixed recursion order.
 *
 * Three sources, one recursion. A sorted array plants the middle of the live
 * range and recurses on both halves (preorder). A sorted linked list has no
 * middle to index, so it builds the left half by count first, then takes the
 * list head as the root, then builds the right half (inorder). A preorder
 * serialization hands out tokens one at a time through a shared index, and a
 * null token seals the hole it lands in.
 *
 * The recursion returns on its own: once a subtree is finished the cursor
 * climbs back to the nearest ancestor that still has work, exactly the way the
 * call stack unwinds.
 */

export type PlantMode = 'array' | 'list' | 'stream';

export interface PlantLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  mode: PlantMode;
  /**
   * array / list: the sorted values, first to last.
   * stream: the preorder serialization, `null` where a child is missing.
   */
  tokens: readonly (number | null)[];
  par: number;
}

export type PlantSlot =
  | { kind: 'hole' }
  | { kind: 'null' }
  | {
      kind: 'node';
      /** null while the inorder build still owes this node its value. */
      value: number | null;
      left: PlantSlot;
      right: PlantSlot;
    };

export type PlantSide = 'L' | 'R';

/** Inclusive index range of the source this hole is responsible for. */
export interface PlantRange {
  lo: number;
  hi: number;
}

export interface PlantState {
  root: PlantSlot;
  /** The slot the cursor stands on, as the turns taken from the root. */
  path: readonly PlantSide[];
  /** array: the source index the picker stands on. */
  picker: number;
  /** list / stream: the next token the source will hand out. */
  next: number;
  planted: number;
  sealed: number;
  done: boolean;
}

export type PlantMove =
  | { kind: 'plant' }
  | { kind: 'seal' }
  | { kind: 'left' }
  | { kind: 'right' }
  | { kind: 'pickPrev' }
  | { kind: 'pickNext' };

type PlantMoveError =
  | 'done'
  | 'notHole'
  | 'emptyRange'
  | 'rangeNotEmpty'
  | 'notMid'
  | 'leftFirst'
  | 'leftOpen'
  | 'nullToken'
  | 'tokenNotNull'
  | 'streamEmpty'
  | 'rootFirst'
  | 'leftDone'
  | 'leftBeforeRight'
  | 'rootBeforeRight'
  | 'noPicker'
  | 'pickerIdle'
  | 'pickerEdge';

export type PlantMoveResult =
  | {
      ok: true;
      state: PlantState;
      kind: PlantMove['kind'];
      /** The value this key planted, if it planted one. */
      planted?: number;
      /** How many slots the cursor climbed back through once the subtree settled. */
      climbed: number;
    }
  | {
      ok: false;
      reason: PlantMoveError;
      /** The index or value the rule wanted. */
      wanted?: number;
      /** What the key actually offered. */
      value?: number;
      range?: PlantRange;
    };

const HOLE: PlantSlot = { kind: 'hole' };
const NULL_SLOT: PlantSlot = { kind: 'null' };

export function slotAt(root: PlantSlot, path: readonly PlantSide[]): PlantSlot {
  let slot = root;
  for (const side of path) {
    if (slot.kind !== 'node') throw new Error(`no slot under ${path.join('')}`);
    slot = side === 'L' ? slot.left : slot.right;
  }
  return slot;
}

function replaceAt(root: PlantSlot, path: readonly PlantSide[], fresh: PlantSlot): PlantSlot {
  if (path.length === 0) return fresh;
  if (root.kind !== 'node') throw new Error(`no slot under ${path.join('')}`);
  const [side, ...rest] = path as [PlantSide, ...PlantSide[]];
  return side === 'L'
    ? { ...root, left: replaceAt(root.left, rest, fresh) }
    : { ...root, right: replaceAt(root.right, rest, fresh) };
}

/** A slot is settled once nothing under it is still owed: sealed, or planted with settled children. */
export function isSettled(slot: PlantSlot): boolean {
  if (slot.kind === 'hole') return false;
  if (slot.kind === 'null') return true;
  return slot.value !== null && isSettled(slot.left) && isSettled(slot.right);
}

export function midOf(range: PlantRange): number {
  return (range.lo + range.hi) >> 1;
}

export function isEmptyRange(range: PlantRange): boolean {
  return range.lo > range.hi;
}

/**
 * The index range the slot at `path` owns. Both the array and the list build
 * split by count — `m = (lo + hi) / 2` — so the range is a function of the
 * path alone, whichever source hands out the values.
 */
export function rangeAt(level: PlantLevel, path: readonly PlantSide[]): PlantRange {
  let range: PlantRange = { lo: 0, hi: level.tokens.length - 1 };
  for (const side of path) {
    const m = midOf(range);
    range = side === 'L' ? { lo: range.lo, hi: m - 1 } : { lo: m + 1, hi: range.hi };
  }
  return range;
}

export function nodeCount(level: PlantLevel): number {
  return level.tokens.filter((token) => token !== null).length;
}

/** The tree the level's source describes — what a finished build must equal. */
export function referenceTree(level: PlantLevel): PlantSlot {
  if (level.mode === 'stream') {
    let index = 0;
    const read = (): PlantSlot => {
      if (index >= level.tokens.length) throw new Error(`stream on ${level.id} ends mid-tree`);
      const token = level.tokens[index]!;
      index += 1;
      if (token === null) return NULL_SLOT;
      const left = read();
      const right = read();
      return { kind: 'node', value: token, left, right };
    };
    const root = read();
    if (index !== level.tokens.length) throw new Error(`stream on ${level.id} has leftover tokens`);
    return root;
  }
  const build = (range: PlantRange): PlantSlot => {
    if (isEmptyRange(range)) return NULL_SLOT;
    const m = midOf(range);
    const value = level.tokens[m];
    if (value === null || value === undefined) throw new Error(`no value at ${m} on ${level.id}`);
    return {
      kind: 'node',
      value,
      left: build({ lo: range.lo, hi: m - 1 }),
      right: build({ lo: m + 1, hi: range.hi }),
    };
  };
  return build({ lo: 0, hi: level.tokens.length - 1 });
}

export function inorderValues(slot: PlantSlot): number[] {
  if (slot.kind !== 'node') return [];
  return [
    ...inorderValues(slot.left),
    ...(slot.value === null ? [] : [slot.value]),
    ...inorderValues(slot.right),
  ];
}

export function heightOf(slot: PlantSlot): number {
  if (slot.kind !== 'node') return 0;
  return 1 + Math.max(heightOf(slot.left), heightOf(slot.right));
}

export function isHeightBalanced(slot: PlantSlot): boolean {
  if (slot.kind !== 'node') return true;
  return (
    Math.abs(heightOf(slot.left) - heightOf(slot.right)) <= 1 &&
    isHeightBalanced(slot.left) &&
    isHeightBalanced(slot.right)
  );
}

export function createState(_level: PlantLevel): PlantState {
  return {
    root: HOLE,
    path: [],
    picker: 0,
    next: 0,
    planted: 0,
    sealed: 0,
    done: false,
  };
}

export function isComplete(state: PlantState): boolean {
  return state.done;
}

/** The recursion returning: climb out of every settled subtree. */
function unwind(state: PlantState): { state: PlantState; climbed: number } {
  let path = state.path;
  let climbed = 0;
  while (path.length > 0 && isSettled(slotAt(state.root, path))) {
    path = path.slice(0, -1);
    climbed += 1;
  }
  const done = path.length === 0 && isSettled(state.root);
  return { state: { ...state, path, done }, climbed };
}

function descend(
  level: PlantLevel,
  state: PlantState,
  root: PlantSlot,
  side: PlantSide,
): PlantState {
  const path = [...state.path, side];
  // The picker parks on the first index of the range it just entered.
  const picker = level.mode === 'array' ? rangeAt(level, path).lo : state.picker;
  return { ...state, root, path, picker };
}

export function applyMove(level: PlantLevel, state: PlantState, move: PlantMove): PlantMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const slot = slotAt(state.root, state.path);
  const range = rangeAt(level, state.path);
  const token = level.tokens[state.next];
  const settle = (
    root: PlantSlot,
    extra: Partial<PlantState>,
    planted?: number,
  ): PlantMoveResult => {
    const { state: next, climbed } = unwind({ ...state, ...extra, root });
    return planted === undefined
      ? { ok: true, kind: move.kind, state: next, climbed }
      : { ok: true, kind: move.kind, state: next, climbed, planted };
  };

  switch (move.kind) {
    case 'plant': {
      if (level.mode === 'stream') {
        if (slot.kind !== 'hole') return { ok: false, reason: 'notHole' };
        if (token === undefined) return { ok: false, reason: 'streamEmpty' };
        if (token === null) return { ok: false, reason: 'nullToken' };
        const node: PlantSlot = { kind: 'node', value: token, left: HOLE, right: HOLE };
        return settle(
          replaceAt(state.root, state.path, node),
          { next: state.next + 1, planted: state.planted + 1 },
          token,
        );
      }
      if (level.mode === 'array') {
        if (slot.kind !== 'hole') return { ok: false, reason: 'notHole' };
        if (isEmptyRange(range)) return { ok: false, reason: 'emptyRange', range };
        const m = midOf(range);
        if (state.picker !== m)
          return { ok: false, reason: 'notMid', wanted: m, value: state.picker, range };
        const value = level.tokens[m] as number;
        const node: PlantSlot = { kind: 'node', value, left: HOLE, right: HOLE };
        return settle(
          replaceAt(state.root, state.path, node),
          { planted: state.planted + 1 },
          value,
        );
      }
      // list: the value is whatever the head holds, and it may only be taken
      // once the left half of this range is built.
      if (slot.kind === 'hole') {
        if (isEmptyRange(range)) return { ok: false, reason: 'emptyRange', range };
        return { ok: false, reason: 'leftFirst', range };
      }
      if (slot.kind !== 'node' || slot.value !== null) return { ok: false, reason: 'notHole' };
      if (!isSettled(slot.left)) return { ok: false, reason: 'leftOpen', range };
      const value = token as number;
      const node: PlantSlot = { ...slot, value };
      return settle(
        replaceAt(state.root, state.path, node),
        { next: state.next + 1, planted: state.planted + 1 },
        value,
      );
    }

    case 'seal': {
      if (slot.kind !== 'hole') return { ok: false, reason: 'notHole' };
      if (level.mode === 'stream') {
        if (token === undefined) return { ok: false, reason: 'streamEmpty' };
        if (token !== null) return { ok: false, reason: 'tokenNotNull', value: token };
        return settle(replaceAt(state.root, state.path, NULL_SLOT), {
          next: state.next + 1,
          sealed: state.sealed + 1,
        });
      }
      if (!isEmptyRange(range)) return { ok: false, reason: 'rangeNotEmpty', range };
      return settle(replaceAt(state.root, state.path, NULL_SLOT), { sealed: state.sealed + 1 });
    }

    case 'left': {
      if (slot.kind === 'hole') {
        // The base case outranks the recursion order: an empty range has no
        // root to plant, so it must refuse with the reason that names the key
        // that works (n) rather than sending the player to t, which `plant`
        // refuses too. The stream has no range — its holes are decided by the
        // next token alone.
        if (level.mode !== 'stream' && isEmptyRange(range))
          return { ok: false, reason: 'emptyRange', range };
        if (level.mode !== 'list') return { ok: false, reason: 'rootFirst' };
        // Inorder: the node exists before its value does — open it and go left.
        const pending: PlantSlot = { kind: 'node', value: null, left: HOLE, right: HOLE };
        return {
          ok: true,
          kind: move.kind,
          climbed: 0,
          state: descend(level, state, replaceAt(state.root, state.path, pending), 'L'),
        };
      }
      if (slot.kind !== 'node') return { ok: false, reason: 'notHole' };
      if (isSettled(slot.left)) return { ok: false, reason: 'leftDone' };
      return {
        ok: true,
        kind: move.kind,
        climbed: 0,
        state: descend(level, state, state.root, 'L'),
      };
    }

    case 'right': {
      if (slot.kind === 'hole') {
        if (level.mode !== 'stream' && isEmptyRange(range))
          return { ok: false, reason: 'emptyRange', range };
        if (level.mode !== 'list') return { ok: false, reason: 'rootFirst' };
        return { ok: false, reason: 'leftFirst', range };
      }
      if (slot.kind !== 'node') return { ok: false, reason: 'notHole' };
      if (!isSettled(slot.left)) return { ok: false, reason: 'leftBeforeRight' };
      if (slot.value === null) return { ok: false, reason: 'rootBeforeRight' };
      return {
        ok: true,
        kind: move.kind,
        climbed: 0,
        state: descend(level, state, state.root, 'R'),
      };
    }

    case 'pickPrev':
    case 'pickNext': {
      if (level.mode !== 'array') return { ok: false, reason: 'noPicker' };
      if (slot.kind !== 'hole' || isEmptyRange(range)) return { ok: false, reason: 'pickerIdle' };
      const picker = state.picker + (move.kind === 'pickNext' ? 1 : -1);
      if (picker < range.lo || picker > range.hi)
        return { ok: false, reason: 'pickerEdge', value: state.picker, range };
      return { ok: true, kind: move.kind, climbed: 0, state: { ...state, picker } };
    }
  }
}

export interface CanonicalRun {
  actions: number;
  state: PlantState;
}

/** The move the recipe makes from this state, or null once the build is settled. */
function canonicalMove(level: PlantLevel, state: PlantState): PlantMove | null {
  if (state.done) return null;
  const slot = slotAt(state.root, state.path);
  if (level.mode === 'stream') {
    if (slot.kind === 'hole') {
      const token = level.tokens[state.next];
      if (token === undefined) throw new Error(`stream on ${level.id} ran dry`);
      return token === null ? { kind: 'seal' } : { kind: 'plant' };
    }
    if (slot.kind !== 'node') throw new Error(`cursor on a sealed slot in ${level.id}`);
    return isSettled(slot.left) ? { kind: 'right' } : { kind: 'left' };
  }
  const range = rangeAt(level, state.path);
  if (slot.kind === 'hole') {
    if (isEmptyRange(range)) return { kind: 'seal' };
    if (level.mode === 'list') return { kind: 'left' };
    const m = midOf(range);
    if (state.picker < m) return { kind: 'pickNext' };
    if (state.picker > m) return { kind: 'pickPrev' };
    return { kind: 'plant' };
  }
  if (slot.kind !== 'node') throw new Error(`cursor on a sealed slot in ${level.id}`);
  if (!isSettled(slot.left)) return { kind: 'left' };
  if (slot.value === null) return { kind: 'plant' };
  return { kind: 'right' };
}

/**
 * The textbook build: `build(lo, hi)` for the array and the list, the shared
 * index walk for the stream. Throws when the level cannot be built, so a
 * generator can discard the draft.
 */
export function simulateCanonical(level: PlantLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = level.tokens.length * 8 + 16;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) {
      if (level.mode === 'stream' && state.next !== level.tokens.length)
        throw new Error(`stream on ${level.id} has leftover tokens`);
      return { actions, state };
    }
    const move = canonicalMove(level, state);
    if (!move) throw new Error(`canonical plant run stalled on ${level.id}`);
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`canonical plant run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical plant run did not finish ${level.id}`);
}

export const LEVELS: PlantLevel[] = [
  {
    id: 'pl-01',
    title: 'Middle first',
    objective: 'Plant the middle of the sorted array, then build each half the same way.',
    lesson:
      'A sorted array becomes a balanced BST by planting the middle of the live range as the root: everything to its left is smaller, everything to its right is larger, and each half is a smaller copy of the same job. An empty range is a sealed null child.',
    mode: 'array',
    tokens: [2, 5, 8],
    par: 14,
  },
  {
    id: 'pl-02',
    title: 'Halves of halves',
    objective: 'Build the five-value array: plant, go left, plant, seal, back up, go right.',
    lesson:
      'The recursion returns on its own. Once both children of a node are settled the cursor climbs back to the nearest ancestor still owing a right side — that climb is the call stack unwinding, and pressing l there is build(m+1, r).',
    mode: 'array',
    tokens: [1, 4, 6, 9, 12],
    par: 23,
  },
  {
    id: 'pl-03',
    title: 'Head of the list',
    objective:
      'Build the sorted list in inorder: left half by count, then the head, then the right half.',
    lesson:
      'A linked list has no middle to index, so the build flips to inorder: split the range by count, build the left half first, and only then take the list head as this root — the head advances exactly one node per plant, so it is always the next value in sorted order.',
    mode: 'list',
    tokens: [3, 7, 10, 15],
    par: 17,
  },
  {
    id: 'pl-04',
    title: 'Read the stream',
    objective: 'Deserialize the preorder stream: a value plants the hole, a null seals it.',
    lesson:
      'Preorder with explicit nulls is a complete recipe for one tree. The shared index hands out the next token wherever the recursion stands: a value becomes the node you are on, its whole left subtree follows, then its right — so a null is a real answer, not padding.',
    mode: 'stream',
    tokens: [6, 3, null, null, 9, 8, null, null, null],
    par: 17,
  },
  {
    id: 'pl-05',
    title: 'The long stream',
    objective: 'Rebuild a lopsided seven-node tree from its preorder stream without a wasted key.',
    lesson:
      'Whatever the shape, the walk is the same: plant, build left to the bottom, seal, climb, build right. Every token is consumed exactly once in stream order, which is why deserialize is O(n) and why the index has to be shared across every recursive call.',
    mode: 'stream',
    tokens: [4, 2, 1, null, null, null, 7, 5, null, 6, null, null, 9, null, null],
    par: 29,
  },
];
