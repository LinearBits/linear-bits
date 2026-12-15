/**
 * Pure cooldown-frame engine for the Cooldown Frames dojo game (Task Scheduler).
 * The count pass is already done: one bar per distinct letter, in the order the
 * letters first appear. The player scans those bars once with two registers —
 * maxF, the highest count so far, and countMax, how many letters reach it — and
 * then compares the frame (maxF − 1)·(n + 1) + countMax against len(tasks).
 * The larger one is the answer: the frame when the busiest letter forces idles,
 * len when the other tasks overflow the frame and fill every gap.
 */

export type FramesPhase = 'scan' | 'verdict' | 'done';

/** What a scanned letter does to the registers. */
export type FramesMark = 'max' | 'tie' | 'skip';

/** Which lower bound the answer is. */
type FramesVerdict = 'frame' | 'length';

export interface FramesLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** Task letters, A–Z, in the order the CPU was handed them. */
  tasks: string[];
  /** The cooldown: two runs of one letter need at least n intervals between them. */
  n: number;
  par: number;
}

/** One letter of the finished count pass. */
export interface FramesBar {
  letter: string;
  count: number;
}

export interface FramesState {
  /** Index into countBars(level.tasks) of the bar under the cursor; bars.length once scanned. */
  cursor: number;
  maxF: number;
  countMax: number;
  /** What each scanned bar was called, in scan order. */
  marks: FramesMark[];
  verdict: FramesVerdict | null;
  answer: number | null;
}

export type FramesMove = { kind: FramesMark } | { kind: FramesVerdict };

type FramesMoveError =
  | 'done'
  | 'scanOver'
  | 'scanOpen'
  | 'aboveMax'
  | 'tiesMax'
  | 'belowMax'
  | 'frameShort'
  | 'lengthShort';

export type FramesMoveResult =
  | {
      ok: true;
      state: FramesState;
      kind: FramesMove['kind'];
      /** Scan moves: the bar just read. */
      bar?: FramesBar;
    }
  | {
      ok: false;
      reason: FramesMoveError;
      /** The bar under the cursor at the moment of refusal. */
      bar?: FramesBar;
      maxF?: number;
      /** Verdict refusals: the two lower bounds being compared. */
      frame?: number;
      len?: number;
    };

/** The count pass: one bar per distinct letter, in first-appearance order. */
export function countBars(tasks: readonly string[]): FramesBar[] {
  const counts = new Map<string, number>();
  for (const task of tasks) counts.set(task, (counts.get(task) ?? 0) + 1);
  return [...counts].map(([letter, count]) => ({ letter, count }));
}

/**
 * The cooldown frame: maxF − 1 full rows of n + 1 intervals, then a last row
 * holding only the letters that run maxF times. No frame before a letter is read.
 */
export function frameSize(maxF: number, countMax: number, n: number): number {
  if (maxF <= 0) return 0;
  return (maxF - 1) * (n + 1) + countMax;
}

/** The scan call a bar asks for against the running maxF. */
export function markFor(count: number, maxF: number): FramesMark {
  if (count > maxF) return 'max';
  return count === maxF ? 'tie' : 'skip';
}

export function phaseOf(level: FramesLevel, state: FramesState): FramesPhase {
  if (state.answer !== null) return 'done';
  return state.cursor < countBars(level.tasks).length ? 'scan' : 'verdict';
}

export function createState(_level: FramesLevel): FramesState {
  return { cursor: 0, maxF: 0, countMax: 0, marks: [], verdict: null, answer: null };
}

export function isComplete(state: FramesState): boolean {
  return state.answer !== null;
}

export interface FrameLayout {
  /** maxF rows; a cell holds a letter or null for an idle interval. */
  rows: Array<Array<string | null>>;
  /** Units that found no cell: the frame is too short for them. */
  overflow: string[];
  /** Cells in the frame — the frame formula on the registers as they stand. */
  size: number;
  idle: number;
}

/**
 * The frame the registers draw, filled with every scanned letter. The
 * max-frequency letters take the leading columns of every row; the others
 * fill the open cells column by column, busiest first — that order is what
 * keeps two units of one letter in different rows, so reading the rows left to
 * right is a real schedule. Whatever does not fit spills into the overflow.
 */
export function frameLayout(level: FramesLevel, state: FramesState): FrameLayout {
  const { maxF, countMax } = state;
  if (maxF <= 0) return { rows: [], overflow: [], size: 0, idle: 0 };
  const scanned = countBars(level.tasks).slice(0, state.cursor);
  const top = scanned.filter((bar) => bar.count === maxF).map((bar) => bar.letter);
  // Stable sort: equal counts keep their first-appearance order.
  const rest = scanned
    .filter((bar) => bar.count < maxF)
    .sort((a, b) => b.count - a.count)
    .flatMap((bar) => Array<string>(bar.count).fill(bar.letter));
  const width = level.n + 1;
  const rows = Array.from({ length: maxF }, (_, row) =>
    Array<string | null>(row < maxF - 1 ? width : countMax).fill(null),
  );
  const overflow: string[] = [];
  rows.forEach((cells, row) => {
    top.forEach((letter, column) => {
      if (column < cells.length) cells[column] = letter;
      else if (row < maxF - 1) overflow.push(letter);
    });
  });
  let next = 0;
  for (let column = top.length; column < width; column += 1) {
    for (let row = 0; row < maxF - 1 && next < rest.length; row += 1) {
      rows[row]![column] = rest[next]!;
      next += 1;
    }
  }
  overflow.push(...rest.slice(next));
  const idle = rows.reduce(
    (total, cells) => total + cells.filter((cell) => cell === null).length,
    0,
  );
  return { rows, overflow, size: frameSize(maxF, countMax, level.n), idle };
}

export function applyMove(
  level: FramesLevel,
  state: FramesState,
  move: FramesMove,
): FramesMoveResult {
  if (state.answer !== null) return { ok: false, reason: 'done' };
  const bars = countBars(level.tasks);
  const bar = bars[state.cursor];
  const isVerdict = move.kind === 'frame' || move.kind === 'length';

  if (!isVerdict) {
    if (!bar) return { ok: false, reason: 'scanOver', maxF: state.maxF };
    // The relation between this count and maxF decides the call; any other
    // call leaves the registers describing a frame the tasks do not have.
    const want = markFor(bar.count, state.maxF);
    if (move.kind !== want) {
      const reason = want === 'max' ? 'aboveMax' : want === 'tie' ? 'tiesMax' : 'belowMax';
      return { ok: false, reason, bar, maxF: state.maxF };
    }
    const maxF = want === 'max' ? bar.count : state.maxF;
    const countMax = want === 'max' ? 1 : want === 'tie' ? state.countMax + 1 : state.countMax;
    return {
      ok: true,
      kind: want,
      bar,
      state: {
        ...state,
        cursor: state.cursor + 1,
        maxF,
        countMax,
        marks: [...state.marks, want],
      },
    };
  }

  // A verdict read off half-scanned registers could name a frame that a later,
  // busier letter is about to stretch.
  if (bar) return { ok: false, reason: 'scanOpen', bar, maxF: state.maxF };
  const frame = frameSize(state.maxF, state.countMax, level.n);
  const len = level.tasks.length;
  if (move.kind === 'frame' && frame < len) return { ok: false, reason: 'frameShort', frame, len };
  if (move.kind === 'length' && len < frame)
    return { ok: false, reason: 'lengthShort', frame, len };
  return {
    ok: true,
    kind: move.kind,
    state: { ...state, verdict: move.kind, answer: move.kind === 'frame' ? frame : len },
  };
}

export interface CanonicalRun {
  actions: number;
  state: FramesState;
}

/**
 * The textbook run: one call per bar — new max, tie or skip — then the larger
 * of the frame and len (the frame on a draw). Every bar has exactly one legal
 * call, so this is the par run.
 */
export function simulateCanonical(level: FramesLevel): CanonicalRun {
  const bars = countBars(level.tasks);
  let state = createState(level);
  let actions = 0;
  for (let guard = 0; guard <= bars.length + 1; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const bar = bars[state.cursor];
    const frame = frameSize(state.maxF, state.countMax, level.n);
    const move: FramesMove = bar
      ? { kind: markFor(bar.count, state.maxF) }
      : { kind: frame >= level.tasks.length ? 'frame' : 'length' };
    const result = applyMove(level, state, move);
    if (!result.ok)
      throw new Error(`canonical frames run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical frames run did not finish ${level.id}`);
}

/**
 * Run the CPU interval by interval with no formula at all: each interval takes
 * the cooled-down letter with the most units left (an idle when none has
 * cooled), which is the classic optimal greedy. null marks an idle interval.
 */
export function greedySchedule(tasks: readonly string[], n: number): Array<string | null> {
  const left = new Map<string, number>();
  for (const task of tasks) left.set(task, (left.get(task) ?? 0) + 1);
  const readyAt = new Map<string, number>();
  const schedule: Array<string | null> = [];
  let remaining = tasks.length;
  while (remaining > 0) {
    const time = schedule.length;
    let pick: string | null = null;
    for (const [letter, units] of left) {
      if (units === 0 || (readyAt.get(letter) ?? 0) > time) continue;
      if (pick === null || units > left.get(pick)!) pick = letter;
    }
    schedule.push(pick);
    if (pick !== null) {
      left.set(pick, left.get(pick)! - 1);
      readyAt.set(pick, time + n + 1);
      remaining -= 1;
    }
  }
  return schedule;
}

/** The answer the problem asks for, from the simulation — never from the frame formula. */
export function minimumIntervals(level: FramesLevel): number {
  return greedySchedule(level.tasks, level.n).length;
}

const letters = (text: string): string[] => text.split('');

export const LEVELS: FramesLevel[] = [
  {
    id: 'cf-01',
    title: 'One letter sets the frame',
    objective:
      'Scan 3 counts for maxF and countMax, then answer with the larger of the frame and len = 6 (cooldown n = 2).',
    lesson:
      'A runs 3 times and needs n = 2 intervals between runs, so it alone stretches the schedule to (3 − 1)·3 + 1 = 7. Only 6 tasks exist: one interval has to idle.',
    tasks: letters('ABACAB'),
    n: 2,
    par: 4,
  },
  {
    id: 'cf-02',
    title: 'A tie widens the last row',
    objective:
      'A and B both run 3 times — count the tie in countMax and take max(len, frame) with n = 2.',
    lesson:
      'Every letter at the top count runs once in each row, the last row included, so the last row is countMax wide. Two tied letters make it two cells: frame = 2·3 + 2 = 8.',
    tasks: letters('ABABCAB'),
    n: 2,
    par: 4,
  },
  {
    id: 'cf-03',
    title: 'A later letter takes over',
    objective:
      'B and C tie at 2, then A runs 3 times — reset countMax when the max moves, then compare with len = 8 (n = 3).',
    lesson:
      'A count above maxF is a new maximum: maxF jumps to it and countMax restarts at 1, because the letters that tied the old maximum now sit below it.',
    tasks: letters('BCBDCAAA'),
    n: 3,
    par: 5,
  },
  {
    id: 'cf-04',
    title: 'Too busy to idle',
    objective:
      'Six letters and a cooldown of 1: scan the counts, then decide whether the frame or len = 10 wins.',
    lesson:
      'With many distinct letters and a short cooldown the other tasks overflow the frame. Every gap is already filled, no idle is needed, and the answer is simply len.',
    tasks: letters('DBAECAFBAC'),
    n: 1,
    par: 7,
  },
  {
    id: 'cf-05',
    title: 'The full scan',
    objective:
      'Seven letters, cooldown n = 3: new max, tie and skip all appear — then take max(len, frame) for 17 tasks.',
    lesson:
      'The scan is one pass over the count table: a bigger count resets the registers, an equal one bumps countMax, a smaller one is skipped. The two lower bounds then settle the answer.',
    tasks: letters('EAFABGABCEBADBGAB'),
    n: 3,
    par: 8,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
