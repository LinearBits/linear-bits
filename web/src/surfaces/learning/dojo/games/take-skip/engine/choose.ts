/**
 * Pure start-index take/skip engine for the Choice Ledger dojo game.
 *
 * One recursion, three emit rules. A node is a prefix (the path) plus a start
 * pointer; the loop tries every item from the pointer on, takes it, recurses
 * from the next index, and pops it when that branch is exhausted. What differs
 * per problem is only WHEN the path is recorded and WHICH items the loop must
 * skip:
 *   - subsets: record the path at every call, skip nothing;
 *   - choose:  record when the path is k long, break when too few items remain;
 *   - budget:  sorted items, record when the remaining target is 0, skip a
 *              duplicate of the item just tried at this node, break when the
 *              item is over the remaining budget (sorted, so its tail is too).
 */

export type ChooseMode = 'subsets' | 'choose' | 'budget';

export interface ChooseLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  mode: ChooseMode;
  /** The items the loop walks; sorted ascending in budget mode. */
  items: number[];
  /** Choose mode: how long a recorded path must be. */
  k?: number;
  /** Budget mode: the sum a recorded path must reach exactly. */
  target?: number;
  par: number;
}

export interface ChooseState {
  /** The start index of the current node: the item the loop is standing on. */
  pointer: number;
  /** Indices of the taken items, root first. */
  path: readonly number[];
  /** Whether the current node's path has been written to the ledger. */
  emitted: boolean;
  /** Every recorded answer, as item values, in the order the walk emitted them. */
  ledger: readonly (readonly number[])[];
  done: boolean;
}

export type ChooseMove = { kind: 'take' } | { kind: 'skip' } | { kind: 'emit' } | { kind: 'pop' };

type ChooseMoveError =
  | 'done'
  | 'recordFirst'
  | 'alreadyRecorded'
  | 'nothingToRecord'
  | 'closed'
  | 'noItemsLeft'
  | 'overBudget'
  | 'duplicate'
  | 'tooFewLeft'
  | 'skipLegalItem'
  | 'itemsUntried'
  | 'atRoot';

/** Why the item under the pointer must be skipped, or null when it may be taken. */
export type ChooseBan = 'overBudget' | 'duplicate' | 'tooFewLeft';

export type ChooseMoveResult =
  | {
      ok: true;
      state: ChooseState;
      kind: ChooseMove['kind'];
      /** Skip: the ban that made the skip legal, and whether it cut the whole tail. */
      ban?: ChooseBan | undefined;
      broke?: boolean | undefined;
      /** Emit: the answer just recorded. */
      recorded?: readonly number[] | undefined;
      /** Take/pop: the item value moved. */
      item?: number | undefined;
    }
  | {
      ok: false;
      reason: ChooseMoveError;
      /** The item value the refused move was aimed at. */
      item?: number | undefined;
      /** Budget mode: what is left of the target. */
      remaining?: number | undefined;
      /** Choose mode: how long the path is right now. */
      length?: number | undefined;
    };

export function pathValues(level: ChooseLevel, path: readonly number[]): number[] {
  return path.map((index) => level.items[index]!);
}

function pathSum(level: ChooseLevel, path: readonly number[]): number {
  return path.reduce((total, index) => total + level.items[index]!, 0);
}

/** Budget mode: target minus the path so far. Null in other modes. */
export function remainingFor(level: ChooseLevel, state: ChooseState): number | null {
  if (level.mode !== 'budget') return null;
  return (level.target ?? 0) - pathSum(level, state.path);
}

/** Does the recipe record the path at THIS node? */
export function mustEmit(level: ChooseLevel, state: ChooseState): boolean {
  if (level.mode === 'subsets') return true;
  if (level.mode === 'choose') return state.path.length === (level.k ?? 0);
  return remainingFor(level, state) === 0;
}

/** A closed node has no branches left by rule, whatever the pointer says. */
export function isClosed(level: ChooseLevel, state: ChooseState): boolean {
  if (level.mode === 'choose') return state.path.length >= (level.k ?? 0);
  if (level.mode === 'budget') return (remainingFor(level, state) ?? 1) <= 0;
  return false;
}

/** The rule that forbids taking item `index` at this node, if any. */
export function banFor(level: ChooseLevel, state: ChooseState, index: number): ChooseBan | null {
  if (index < 0 || index >= level.items.length) return null;
  const value = level.items[index]!;
  if (level.mode === 'budget') {
    const remaining = remainingFor(level, state) ?? 0;
    if (value > remaining) return 'overBudget';
    const start = state.path.length === 0 ? 0 : state.path[state.path.length - 1]! + 1;
    if (index > start && value === level.items[index - 1]) return 'duplicate';
    return null;
  }
  if (level.mode === 'choose') {
    const need = (level.k ?? 0) - state.path.length;
    if (level.items.length - index < need) return 'tooFewLeft';
    return null;
  }
  return null;
}

/** Every answer the recipe records, in walk order — computed without the engine. */
export function expectedAnswers(level: ChooseLevel): number[][] {
  const out: number[][] = [];
  const items = level.items;
  const walk = (start: number, path: number[]): void => {
    const sum = path.reduce((total, index) => total + items[index]!, 0);
    if (level.mode === 'subsets') out.push(path.map((index) => items[index]!));
    if (level.mode === 'choose') {
      if (path.length === (level.k ?? 0)) {
        out.push(path.map((index) => items[index]!));
        return;
      }
    }
    if (level.mode === 'budget') {
      const remaining = (level.target ?? 0) - sum;
      if (remaining === 0) {
        out.push(path.map((index) => items[index]!));
        return;
      }
    }
    for (let index = start; index < items.length; index += 1) {
      const value = items[index]!;
      if (level.mode === 'budget') {
        if (value > (level.target ?? 0) - sum) break;
        if (index > start && value === items[index - 1]) continue;
      }
      if (level.mode === 'choose' && items.length - index < (level.k ?? 0) - path.length) break;
      walk(index + 1, [...path, index]);
    }
  };
  walk(0, []);
  return out;
}

function settle(level: ChooseLevel, state: ChooseState): ChooseState {
  const exhausted = state.pointer >= level.items.length || isClosed(level, state);
  const done = state.path.length === 0 && exhausted && (!mustEmit(level, state) || state.emitted);
  return done ? { ...state, done: true } : state;
}

export function createState(level: ChooseLevel): ChooseState {
  return settle(level, { pointer: 0, path: [], emitted: false, ledger: [], done: false });
}

export function isComplete(state: ChooseState): boolean {
  return state.done;
}

export function applyMove(
  level: ChooseLevel,
  state: ChooseState,
  move: ChooseMove,
): ChooseMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const n = level.items.length;
  const remaining = remainingFor(level, state) ?? undefined;
  const length = state.path.length;
  const owed = mustEmit(level, state) && !state.emitted;
  const closed = isClosed(level, state);
  const item = state.pointer < n ? level.items[state.pointer] : undefined;

  if (move.kind === 'emit') {
    if (!mustEmit(level, state)) return { ok: false, reason: 'nothingToRecord', remaining, length };
    if (state.emitted) return { ok: false, reason: 'alreadyRecorded', remaining, length };
    const recorded = pathValues(level, state.path);
    return {
      ok: true,
      kind: 'emit',
      recorded,
      state: settle(level, { ...state, emitted: true, ledger: [...state.ledger, recorded] }),
    };
  }

  if (move.kind === 'take') {
    if (owed) return { ok: false, reason: 'recordFirst', remaining, length };
    if (closed) return { ok: false, reason: 'closed', remaining, length };
    if (state.pointer >= n) return { ok: false, reason: 'noItemsLeft', remaining, length };
    const ban = banFor(level, state, state.pointer);
    if (ban) return { ok: false, reason: ban, item, remaining, length };
    return {
      ok: true,
      kind: 'take',
      item,
      state: settle(level, {
        ...state,
        path: [...state.path, state.pointer],
        pointer: state.pointer + 1,
        emitted: false,
      }),
    };
  }

  if (move.kind === 'skip') {
    if (owed) return { ok: false, reason: 'recordFirst', remaining, length };
    if (closed) return { ok: false, reason: 'closed', remaining, length };
    if (state.pointer >= n) return { ok: false, reason: 'noItemsLeft', remaining, length };
    const ban = banFor(level, state, state.pointer);
    if (!ban) return { ok: false, reason: 'skipLegalItem', item, remaining, length };
    // A duplicate only costs this one slot; the other two bans hold for every
    // later item as well (sorted values only grow, later starts leave fewer),
    // so the loop breaks instead of testing each in turn.
    const broke = ban !== 'duplicate';
    return {
      ok: true,
      kind: 'skip',
      ban,
      broke,
      item,
      state: settle(level, { ...state, pointer: broke ? n : state.pointer + 1 }),
    };
  }

  if (owed) return { ok: false, reason: 'recordFirst', remaining, length };
  if (length === 0) return { ok: false, reason: 'atRoot', item, remaining, length };
  if (!closed && state.pointer < n) {
    return { ok: false, reason: 'itemsUntried', item, remaining, length };
  }
  const last = state.path[length - 1]!;
  return {
    ok: true,
    kind: 'pop',
    item: level.items[last],
    state: settle(level, {
      ...state,
      path: state.path.slice(0, -1),
      pointer: last + 1,
      emitted: true,
    }),
  };
}

export interface CanonicalRun {
  actions: number;
  state: ChooseState;
}

/** The move the recipe makes next at this node. */
export function canonicalMove(level: ChooseLevel, state: ChooseState): ChooseMove {
  if (mustEmit(level, state) && !state.emitted) return { kind: 'emit' };
  if (isClosed(level, state) || state.pointer >= level.items.length) return { kind: 'pop' };
  return banFor(level, state, state.pointer) ? { kind: 'skip' } : { kind: 'take' };
}

/**
 * The textbook run: depth-first in index order, take first, record on entry
 * where the rule says so, skip only what the rule forbids, pop when exhausted.
 */
export function simulateCanonical(level: ChooseLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = 3 * 2 ** level.items.length + 4 * level.items.length + 8;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const result = applyMove(level, state, canonicalMove(level, state));
    if (!result.ok)
      throw new Error(`canonical choose run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical choose run did not finish ${level.id}`);
}

export const LEVELS: ChooseLevel[] = [
  {
    id: 'tk-01',
    title: 'Two coins, four subsets',
    objective: 'Walk every subset of two items: record on entry, take, record, pop.',
    lesson:
      'Start-index recursion builds every subset once: each call records its path, then tries taking each item from the start index on. Nothing is skipped by hand — popping an item is what moves the loop past it.',
    mode: 'subsets',
    items: [3, 5],
    par: 10,
  },
  {
    id: 'tk-02',
    title: 'Eight subsets',
    objective: 'Three items, eight subsets, one depth-first walk with no prune at all.',
    lesson:
      'Every node is a subset, so the walk has 2^n nodes and records at each. The pointer never moves backwards: after a pop it stands one past the item it just released, which is exactly where the loop would resume.',
    mode: 'subsets',
    items: [2, 4, 7],
    par: 22,
  },
  {
    id: 'tk-03',
    title: 'Four choose two',
    objective: 'Collect only the paths that are exactly two long; break when too few items remain.',
    lesson:
      'Combinations are the same walk with a different record rule: record when the path hits k, and stop trying starts that leave fewer than k items behind. The increasing order falls out of the start index for free.',
    mode: 'choose',
    items: [1, 2, 3, 4],
    k: 2,
    par: 25,
  },
  {
    id: 'tk-04',
    title: 'Spend it exactly',
    objective:
      'Sorted coins, a target of 6: record when the remaining hits zero, break when a coin is too big.',
    lesson:
      'Combination sum walks sorted items with a budget. An item over the remaining target ends the loop — everything after it is bigger still — and a path is recorded the moment its remainder reaches zero.',
    mode: 'budget',
    items: [1, 2, 3, 5],
    target: 6,
    par: 25,
  },
  {
    id: 'tk-05',
    title: 'Twins in the till',
    objective:
      'Duplicated coins, a target of 4: skip an item equal to the one this node just tried.',
    lesson:
      'With duplicates the loop must not start the same value twice from one node, or it records the same combination twice. The skip is one slot, not a break: a bigger value after the twin may still fit.',
    mode: 'budget',
    items: [1, 1, 2, 2, 3],
    target: 4,
    par: 26,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
