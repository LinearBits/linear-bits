export type PulseMove = 'extend' | 'reset';

export interface PulseLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  par: number;
  nums: readonly number[];
  hint: string;
}

interface PulseDecision {
  index: number;
  move: PulseMove;
  value: number;
  currentSum: number;
  bestSum: number;
}

export interface PulseState {
  index: number;
  currentSum: number;
  currentRange: [number, number];
  bestSum: number;
  bestRange: [number, number];
  done: boolean;
  decisions: PulseDecision[];
}

export const LEVEL_IDS = ['pw-01', 'pw-02', 'pw-03', 'pw-04', 'pw-05'] as const;

export const LEVELS: readonly PulseLevel[] = [
  {
    id: 'pw-01',
    title: 'Rising Surge',
    objective: 'Ride positive momentum across the array',
    lesson: 'A positive running sum always boosts the subsequent element.',
    par: 3,
    nums: [2, 3, -1, 4],
    hint: 'Extend when previous sum is positive; a positive prefix always boosts the next value.',
  },
  {
    id: 'pw-02',
    title: 'Negative Trench',
    objective: 'Drop negative baggage before starting fresh',
    lesson: 'A negative prefix degrades whatever comes after it; discard it immediately.',
    par: 4,
    nums: [-3, 4, -2, 5, -1],
    hint: 'Reset when the prior sum is negative — dragging dead weight only lowers future totals.',
  },
  {
    id: 'pw-03',
    title: 'The Classic Pulse',
    objective: 'Find the peak contiguous subarray in Maximum Subarray',
    lesson: 'The maximum contiguous sum may span positive and negative dips if the net gain holds.',
    par: 8,
    nums: [-2, 1, -3, 4, -1, 2, 1, -5, 4],
    hint: 'The iconic maximum subarray sequence. Watch the surge peak at [4, -1, 2, 1] for a sum of 6.',
  },
  {
    id: 'pw-04',
    title: 'Volatile Spikes',
    objective: 'Survive deep drops and reclaim peak sums',
    lesson: 'Reset whenever the running sum dips below zero, re-anchoring on positive peaks.',
    par: 7,
    nums: [5, -6, 3, 4, -2, 6, -8, 7],
    hint: 'Drop negative sinks immediately. Re-anchor whenever the running sum dips below zero.',
  },
  {
    id: 'pw-05',
    title: 'Sub-Zero Drift',
    objective: 'Identify the least negative individual element',
    lesson: 'When all numbers are negative, the optimum is the largest single element.',
    par: 3,
    nums: [-4, -2, -1, -5],
    hint: 'When all numbers are negative, reset at every step to find the single least negative peak.',
  },
];

export function createState(level: PulseLevel): PulseState {
  const first = level.nums[0] ?? 0;
  return {
    index: 0,
    currentSum: first,
    currentRange: [0, 0],
    bestSum: first,
    bestRange: [0, 0],
    done: level.nums.length <= 1,
    decisions: [],
  };
}

export function isDone(state: PulseState, level: PulseLevel): boolean {
  return state.index >= level.nums.length - 1;
}

export interface PulseMoveResult {
  ok: boolean;
  reason?: string;
  nextState: PulseState;
  isNewBest?: boolean;
}

export function applyMove(state: PulseState, level: PulseLevel, move: PulseMove): PulseMoveResult {
  if (state.done || state.index >= level.nums.length - 1) {
    return { ok: false, reason: 'Already reached the end of the pulse array.', nextState: state };
  }

  const nextIndex = state.index + 1;
  const nextVal = level.nums[nextIndex]!;
  const prevSum = state.currentSum;

  // Kadane invariant check:
  // If prevSum >= 0, extend is optimal: prevSum + nextVal >= nextVal
  // If prevSum < 0, reset is optimal: nextVal > prevSum + nextVal
  const extendVal = prevSum + nextVal;
  const resetVal = nextVal;

  if (move === 'extend' && prevSum < 0) {
    return {
      ok: false,
      reason: `Prior sum is negative (${prevSum}). Extending drags down ${nextVal} to ${extendVal}. Press [R] to reset!`,
      nextState: state,
    };
  }

  if (move === 'reset' && prevSum > 0) {
    return {
      ok: false,
      reason: `Prior sum is positive (+${prevSum}). Extending yields ${extendVal}, strictly better than resetting to ${resetVal}. Press [E] to extend!`,
      nextState: state,
    };
  }

  const newCurrentSum = move === 'extend' ? extendVal : resetVal;
  const newCurrentRange: [number, number] =
    move === 'extend' ? [state.currentRange[0], nextIndex] : [nextIndex, nextIndex];

  const isNewBest = newCurrentSum > state.bestSum;
  const newBestSum = isNewBest ? newCurrentSum : state.bestSum;
  const newBestRange: [number, number] = isNewBest ? newCurrentRange : state.bestRange;

  const nextState: PulseState = {
    index: nextIndex,
    currentSum: newCurrentSum,
    currentRange: newCurrentRange,
    bestSum: newBestSum,
    bestRange: newBestRange,
    done: nextIndex >= level.nums.length - 1,
    decisions: [
      ...state.decisions,
      {
        index: nextIndex,
        move,
        value: nextVal,
        currentSum: newCurrentSum,
        bestSum: newBestSum,
      },
    ],
  };

  return {
    ok: true,
    nextState,
    isNewBest,
  };
}
