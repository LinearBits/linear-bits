/**
 * Pure engine for the Threshold Gate dojo game — binary search on the ANSWER.
 * The list is never sorted and never scanned for a target: what gets halved is
 * the range of possible answers, and the loop body is a feasibility check. The
 * check is monotone, so one yes/no verdict rules out a whole half of the dial.
 */

import { countLabel } from '@/lib/utils/plural';

/** Which way the feasibility check slides as the dial is turned up. */
export type ThresholdMode = 'capacity' | 'pieces';

export type ThresholdHalf = 'lower' | 'upper';

export interface ThresholdLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  mode: ThresholdMode;
  /** Package weights (capacity) or ribbon lengths (pieces). */
  values: number[];
  /** Day budget (capacity) or piece target (pieces). */
  budget: number;
  /** Lowest value the dial can hold. */
  lo: number;
  /** Highest value the dial can hold. */
  hi: number;
  par: number;
}

export interface ThresholdProbe {
  /** The value the dial was set to. */
  mid: number;
  /** What the check produced there: days needed, or pieces cut. */
  produced: number;
  /** Whether that number satisfies the level's requirement. */
  feasible: boolean;
}

export interface ThresholdState {
  /** Live window — every value the checks have not ruled out. */
  lo: number;
  hi: number;
  /** The verdict waiting for a decision, or null while the dial is idle. */
  probe: ThresholdProbe | null;
  /** Every probe so far, oldest first. */
  history: readonly ThresholdProbe[];
  answer: number | null;
  done: boolean;
}

export type ThresholdMove = { kind: 'dial' } | { kind: 'keep'; half: ThresholdHalf };

type ThresholdMoveError = 'done' | 'alreadyDialled' | 'noProbe' | 'wrongHalf';

export type ThresholdMoveResult =
  | {
      ok: true;
      state: ThresholdState;
      kind: ThresholdMove['kind'];
      probe: ThresholdProbe;
      settled: boolean;
    }
  | { ok: false; reason: ThresholdMoveError; probe?: ThresholdProbe };

/**
 * Greedy day count for one capacity: fill today until the next package would
 * overflow, then start tomorrow. A package heavier than the whole truck can
 * never ship, which is why every level keeps its dial at or above the heaviest
 * package — the natural floor of the answer range.
 */
export function shipDays(values: readonly number[], capacity: number): number {
  let days = 1;
  let load = 0;
  for (const value of values) {
    if (value > capacity) return Number.POSITIVE_INFINITY;
    if (load + value <= capacity) load += value;
    else {
      days += 1;
      load = value;
    }
  }
  return days;
}

/** How many whole pieces of the given length the ribbons yield. */
export function piecesAt(values: readonly number[], length: number): number {
  if (length <= 0) return Number.POSITIVE_INFINITY;
  return values.reduce((total, value) => total + Math.floor(value / length), 0);
}

/** Run the level's feasibility check on one dial value. */
export function probeAt(level: ThresholdLevel, mid: number): ThresholdProbe {
  if (level.mode === 'capacity') {
    const produced = shipDays(level.values, mid);
    return { mid, produced, feasible: produced <= level.budget };
  }
  const produced = piecesAt(level.values, mid);
  return { mid, produced, feasible: produced >= level.budget };
}

/**
 * Which half of the window can still hold the answer.
 *
 * Capacity slides one way and pieces the other: a bigger truck never needs more
 * days, so the yes-answers sit at the TOP of the dial and the answer is the
 * smallest of them; a longer cut never yields more pieces, so the yes-answers
 * sit at the BOTTOM and the answer is the largest of them. Both checks are only
 * monotone, not strict — neighbouring dial values often produce the very same
 * number — and non-strict is already all the halving needs.
 */
export function survivingHalf(mode: ThresholdMode, feasible: boolean): ThresholdHalf {
  if (mode === 'capacity') return feasible ? 'lower' : 'upper';
  return feasible ? 'upper' : 'lower';
}

/**
 * Where the dial lands: the middle of the live window, rounded toward the half
 * that would keep it. A value the check accepts is still a candidate and must
 * survive; rounding the other way would either throw it out or leave the window
 * the same size forever.
 */
export function dialMid(mode: ThresholdMode, lo: number, hi: number): number {
  return mode === 'capacity' ? Math.floor((lo + hi) / 2) : Math.ceil((lo + hi) / 2);
}

/** The boundary the level is hunting, or null if no value in range works. */
export function answerOf(level: ThresholdLevel): number | null {
  if (level.mode === 'capacity') {
    for (let value = level.lo; value <= level.hi; value += 1) {
      if (probeAt(level, value).feasible) return value;
    }
    return null;
  }
  for (let value = level.hi; value >= level.lo; value -= 1) {
    if (probeAt(level, value).feasible) return value;
  }
  return null;
}

/** What the level asks for, as one line of copy the board and cards share. */
export function requirementLabel(level: ThresholdLevel): string {
  return level.mode === 'capacity'
    ? `ship everything in ${countLabel(level.budget, 'day')} or fewer`
    : `cut ${countLabel(level.budget, 'piece')} or more`;
}

/** The verdict chip: the number the check produced, against the requirement. */
export function checkSummary(level: ThresholdLevel, probe: ThresholdProbe): string {
  if (level.mode === 'capacity') {
    if (!Number.isFinite(probe.produced)) return `a package will not fit at ${probe.mid}`;
    return `${countLabel(probe.produced, 'day')} ${probe.feasible ? '≤' : '>'} ${level.budget} allowed`;
  }
  return `${countLabel(probe.produced, 'piece')} ${probe.feasible ? '≥' : '<'} ${level.budget} needed`;
}

/** The unit the dial is measured in, for labels. */
export function dialUnit(mode: ThresholdMode): string {
  return mode === 'capacity' ? 'capacity' : 'cut length';
}

export function createState(level: ThresholdLevel): ThresholdState {
  const settled = level.lo === level.hi;
  return {
    lo: level.lo,
    hi: level.hi,
    probe: null,
    history: [],
    answer: settled ? level.lo : null,
    done: settled,
  };
}

export function isComplete(state: ThresholdState): boolean {
  return state.done;
}

/** How many values the live window still holds. */
export function windowWidth(state: ThresholdState): number {
  return state.hi - state.lo + 1;
}

export function applyMove(
  level: ThresholdLevel,
  state: ThresholdState,
  move: ThresholdMove,
): ThresholdMoveResult {
  if (state.done) return { ok: false, reason: 'done' };

  if (move.kind === 'dial') {
    if (state.probe) return { ok: false, reason: 'alreadyDialled', probe: state.probe };
    const probe = probeAt(level, dialMid(level.mode, state.lo, state.hi));
    return {
      ok: true,
      kind: move.kind,
      probe,
      settled: false,
      state: { ...state, probe, history: [...state.history, probe] },
    };
  }

  const probe = state.probe;
  if (!probe) return { ok: false, reason: 'noProbe' };
  const survivor = survivingHalf(level.mode, probe.feasible);
  if (move.half !== survivor) return { ok: false, reason: 'wrongHalf', probe };

  // The dialled value stays in the window exactly when the check accepted it —
  // an accepted value is still a candidate for the boundary.
  let { lo, hi } = state;
  if (survivor === 'lower') hi = probe.feasible ? probe.mid : probe.mid - 1;
  else lo = probe.feasible ? probe.mid : probe.mid + 1;

  const done = lo === hi;
  return {
    ok: true,
    kind: move.kind,
    probe,
    settled: done,
    state: { ...state, lo, hi, probe: null, answer: done ? lo : null, done },
  };
}

export interface CanonicalRun {
  actions: number;
  state: ThresholdState;
}

/**
 * The textbook run: dial the midpoint, then keep the half the verdict leaves
 * alive. Two actions per halving, so a window of 2^p costs exactly 2p — the
 * generated ladders keep every window a power of two so the count never depends
 * on which way the verdicts happened to fall.
 */
export function simulateCanonical(level: ThresholdLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = 2 * (Math.ceil(Math.log2(Math.max(level.hi - level.lo + 1, 2))) + 2);
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const move: ThresholdMove = state.probe
      ? { kind: 'keep', half: survivingHalf(level.mode, state.probe.feasible) }
      : { kind: 'dial' };
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`canonical dial blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical dial did not settle ${level.id}`);
}

export const LEVELS: ThresholdLevel[] = [
  {
    id: 'sa-01',
    title: 'Turn the dial',
    objective:
      'Find the SMALLEST truck capacity that ships all five packages within three days. The dial spans 5 to 8.',
    lesson:
      'The package list is not sorted and never will be — the thing being searched is the ANSWER: every capacity from 5 to 8. You cannot read the right one off the packages, but for any one of them you can ask a yes/no question, and that is enough to throw half the dial away.',
    mode: 'capacity',
    values: [3, 2, 4, 5, 1],
    budget: 3,
    lo: 5,
    hi: 8,
    par: 4,
  },
  {
    id: 'sa-02',
    title: 'The one-way slide',
    objective:
      'Find the LONGEST cut that still yields six pieces from three ribbons. The dial spans 1 to 8.',
    lesson:
      'Cutting longer never yields more pieces — sometimes it yields exactly as many, as 5 and 6 both do here — so every yes sits below every no on this dial. That one-way slide is the whole licence for halving: without it a failed probe would say nothing about its neighbours, and cutting the range would be guesswork.',
    mode: 'pieces',
    values: [9, 7, 12],
    budget: 6,
    lo: 1,
    hi: 8,
    par: 6,
  },
  {
    id: 'sa-03',
    title: 'A costly question',
    objective:
      'Find the SMALLEST capacity that clears eight packages in four days. The dial spans 9 to 24.',
    lesson:
      'The loop body here is a whole greedy pass over the packages, not a comparison. A feasibility check is allowed to be expensive, because only about log₂ of them ever run — cost per probe times number of probes is the real budget.',
    mode: 'capacity',
    values: [4, 8, 5, 9, 3, 6, 7, 2],
    budget: 4,
    lo: 9,
    hi: 24,
    par: 8,
  },
  {
    id: 'sa-04',
    title: 'Do not cut the answer away',
    objective:
      'Find the LONGEST cut that still yields four pieces from three ribbons. The dial spans 6 to 21, and the answer sits right at the top.',
    lesson:
      'A value the check accepts is still a candidate. When a probe says yes it has to stay inside the window — throw it out and the boundary can leave with it. That is also why the dial rounds toward the half that keeps it.',
    mode: 'pieces',
    values: [42, 30, 25],
    budget: 4,
    lo: 6,
    hi: 21,
    par: 8,
  },
  {
    id: 'sa-05',
    title: 'The wide river',
    objective:
      'Find the SMALLEST capacity that clears ten packages in five days. The dial spans 14 to 45.',
    lesson:
      'The window never holds a value some check has ruled out, so the moment it narrows to one value that value is the answer — no confirming probe needed. That is why the loop runs while lo < hi and returns lo.',
    mode: 'capacity',
    values: [7, 12, 5, 9, 14, 3, 8, 11, 6, 10],
    budget: 5,
    lo: 14,
    hi: 45,
    par: 10,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
