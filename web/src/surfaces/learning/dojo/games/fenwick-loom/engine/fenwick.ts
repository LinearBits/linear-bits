interface FenwickQueryOp {
  type: 'query';
  index: number;
}

interface FenwickUpdateOp {
  type: 'update';
  index: number;
  delta: number;
}

type FenwickOp = FenwickQueryOp | FenwickUpdateOp;

export interface FenwickLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  par: number;
  size: number;
  initial: readonly number[];
  ops: readonly FenwickOp[];
  hint: string;
}

export interface FenwickState {
  tree: number[];
  values: number[];
  opIndex: number;
  cursor: number;
  currentAcc: number;
  hopCount: number;
  done: boolean;
  lastLsb: number;
}

export const LEVEL_IDS = ['flm-01', 'flm-02', 'flm-03', 'flm-04', 'flm-05'] as const;

export function lsb(i: number): number {
  return i & -i;
}

function buildFenwickTree(values: readonly number[]): number[] {
  const n = values.length;
  const tree = new Array(n + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    tree[i] += values[i - 1] ?? 0;
    const parent = i + lsb(i);
    if (parent <= n) {
      tree[parent] = (tree[parent] ?? 0) + (tree[i] ?? 0);
    }
  }
  return tree;
}

export const LEVELS: readonly FenwickLevel[] = [
  {
    id: 'flm-01',
    title: 'Prefix Thread',
    objective: 'Query prefix sum up to index 6 with LSB jumps',
    lesson:
      'Prefix queries remove the lowest set bit (i -= i & -i), collecting disjoint range sums.',
    par: 2,
    size: 8,
    initial: [1, 2, 3, 4, 5, 6, 7, 8],
    ops: [{ type: 'query', index: 6 }],
    hint: 'Query prefix sum up to 6: 6 = 110_2, LSB is 2, jumps 6 → 4 → 0.',
  },
  {
    id: 'flm-02',
    title: 'Point Injection',
    objective: 'Propagate point update +5 at index 3 up the tree',
    lesson: 'Point updates climb the tree by adding the lowest set bit (i += i & -i).',
    par: 3,
    size: 8,
    initial: [2, 1, 4, 3, 5, 2, 6, 1],
    ops: [{ type: 'update', index: 3, delta: 5 }],
    hint: 'Update index 3: 3 = 011_2, LSB is 1 (+1 → 4), LSB is 4 (+4 → 8).',
  },
  {
    id: 'flm-03',
    title: 'Triple Jump Query',
    objective: 'Query prefix sum up to odd index 7',
    lesson: 'Any odd number index has LSB=1, stepping to the immediate preceding even index.',
    par: 3,
    size: 8,
    initial: [3, 2, -1, 6, 5, 4, -3, 2],
    ops: [{ type: 'query', index: 7 }],
    hint: 'Query 7: 7 (111_2) → 6 (110_2) → 4 (100_2) → 0 in 3 hops.',
  },
  {
    id: 'flm-04',
    title: 'Subtractive Wave',
    objective: 'Propagate a negative delta -2 up the tree',
    lesson:
      'Point updates seamlessly handle negative deltas by subtracting from covering intervals.',
    par: 3,
    size: 8,
    initial: [5, 4, 3, 2, 1, 0, 9, 8],
    ops: [{ type: 'update', index: 5, delta: -2 }],
    hint: 'Point update at 5 with -2: Jumps 5 (+1) → 6 (+2) → 8.',
  },
  {
    id: 'flm-05',
    title: 'Full Loom Harmonic',
    objective: 'Execute point update followed by full prefix query',
    lesson:
      'Dynamic prefix sums and point updates operate together in O(log N) without pointer overhead.',
    par: 5,
    size: 8,
    initial: [1, 1, 1, 1, 1, 1, 1, 1],
    ops: [
      { type: 'update', index: 1, delta: 4 }, // 1 -> 2 -> 4 -> 8 (4 hops)
      { type: 'query', index: 8 }, // 8 -> 0 (1 hop)
    ],
    hint: 'First update index 1 through the tree powers of 2, then query total sum at index 8.',
  },
];

export function createState(level: FenwickLevel): FenwickState {
  const tree = buildFenwickTree(level.initial);
  const values = [...level.initial];
  const firstOp = level.ops[0]!;
  return {
    tree,
    values,
    opIndex: 0,
    cursor: firstOp.index,
    currentAcc: 0,
    hopCount: 0,
    done: false,
    lastLsb: lsb(firstOp.index),
  };
}

export function isDone(state: FenwickState): boolean {
  return state.done;
}

export interface FenwickMoveResult {
  ok: boolean;
  reason?: string;
  nextState: FenwickState;
  opCompleted?: boolean;
}

export function stepLsb(state: FenwickState, level: FenwickLevel): FenwickMoveResult {
  if (state.done) {
    return { ok: false, reason: 'Level already completed.', nextState: state };
  }

  const op = level.ops[state.opIndex];
  if (!op) {
    return { ok: false, reason: 'No active operation.', nextState: state };
  }

  const currentBit = state.cursor;
  const currentLsb = lsb(currentBit);
  const nextHopCount = state.hopCount + 1;

  if (op.type === 'query') {
    // Add current tree value to accumulator
    const newAcc = state.currentAcc + (state.tree[currentBit] ?? 0);
    // Query drops LSB
    const nextBit = currentBit - currentLsb;

    if (nextBit === 0) {
      // Query completed!
      const nextOpIndex = state.opIndex + 1;
      const isLevelDone = nextOpIndex >= level.ops.length;
      const nextOp = isLevelDone ? null : level.ops[nextOpIndex];

      const nextState: FenwickState = {
        ...state,
        cursor: nextOp ? nextOp.index : 0,
        currentAcc: newAcc,
        opIndex: nextOpIndex,
        hopCount: nextHopCount,
        done: isLevelDone,
        lastLsb: nextOp ? lsb(nextOp.index) : 0,
      };
      return { ok: true, nextState, opCompleted: true };
    }

    const nextState: FenwickState = {
      ...state,
      cursor: nextBit,
      currentAcc: newAcc,
      hopCount: nextHopCount,
      lastLsb: lsb(nextBit),
    };
    return { ok: true, nextState, opCompleted: false };
  }

  if (op.type === 'update') {
    // Apply delta to tree[currentBit]
    const newTree = [...state.tree];
    newTree[currentBit] = (newTree[currentBit] ?? 0) + op.delta;

    // Also update base values on first hop
    const newValues = [...state.values];
    if (currentBit === op.index) {
      newValues[op.index - 1] = (newValues[op.index - 1] ?? 0) + op.delta;
    }

    // Update climbs by adding LSB
    const nextBit = currentBit + currentLsb;

    if (nextBit > level.size) {
      // Update completed!
      const nextOpIndex = state.opIndex + 1;
      const isLevelDone = nextOpIndex >= level.ops.length;
      const nextOp = isLevelDone ? null : level.ops[nextOpIndex];

      const nextState: FenwickState = {
        tree: newTree,
        values: newValues,
        cursor: nextOp ? nextOp.index : 0,
        currentAcc: 0,
        opIndex: nextOpIndex,
        hopCount: nextHopCount,
        done: isLevelDone,
        lastLsb: nextOp ? lsb(nextOp.index) : 0,
      };
      return { ok: true, nextState, opCompleted: true };
    }

    const nextState: FenwickState = {
      ...state,
      tree: newTree,
      values: newValues,
      cursor: nextBit,
      hopCount: nextHopCount,
      lastLsb: lsb(nextBit),
    };
    return { ok: true, nextState, opCompleted: false };
  }

  return { ok: false, reason: 'Invalid op type', nextState: state };
}
