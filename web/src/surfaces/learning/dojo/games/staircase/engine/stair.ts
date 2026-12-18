/**
 * Pure staircase-search engine for the Stair Descent dojo game.
 * The cursor starts on the top-right cell of a grid whose rows rise left to
 * right and whose columns rise top to bottom. Every compare retires a whole
 * line: a cell above the key rules out its entire column (everything below it
 * is bigger still), a cell below the key rules out its entire row (everything
 * left of it is smaller still). The walk therefore costs at most rows + cols
 * steps, and the one legal key at each cell IS the algorithm's next move.
 *
 * The same staircase reads a row-sorted 0/1 grid: a 1 means "a 1 lives in this
 * column, try further left", a 0 means "this row has nothing further left,
 * drop a row". Walking off the grid ends the search either way.
 */

export type StairMode = 'key' | 'ones';

type StairPhase = 'walk' | 'settle' | 'done';

export interface StairLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** `key` hunts a value in a doubly sorted grid; `ones` hunts the leftmost 1 in a row-sorted 0/1 grid. */
  mode: StairMode;
  rows: number;
  cols: number;
  /** Row-major cell values: sorted both ways in `key` mode, 0/1 with each row sorted in `ones` mode. */
  cells: number[][];
  /** The value being hunted; 1 in `ones` mode. */
  key: number;
  par: number;
}

export type StairOutcome =
  | { kind: 'found'; row: number; col: number }
  | { kind: 'column'; col: number }
  | { kind: 'absent' };

export interface StairState {
  phase: StairPhase;
  /** The cursor; `row === rows` or `col === -1` once it has walked off the grid. */
  row: number;
  col: number;
  /** `ones` mode: the leftmost column a 1 was seen in so far, or null. */
  best: number | null;
  /** How many cells each compare ruled out, in walk order. */
  retired: readonly number[];
  outcome: StairOutcome | null;
  done: boolean;
}

export type StairMove =
  | { kind: 'left' }
  | { kind: 'down' }
  | { kind: 'claim' }
  | { kind: 'absent' };

type StairMoveError =
  | 'done'
  | 'offGrid'
  | 'cellBelowKey'
  | 'cellAboveKey'
  | 'cellIsKey'
  | 'cellIsZero'
  | 'cellIsOne'
  | 'notOnKey'
  | 'stillWalking'
  | 'oneSeen'
  | 'noOneSeen';

export type StairMoveResult =
  | {
      ok: true;
      state: StairState;
      kind: StairMove['kind'];
      /** How many cells this compare ruled out at once. */
      retired?: number;
    }
  | {
      ok: false;
      reason: StairMoveError;
      /** The value under the cursor, when it is on the grid. */
      cell?: number;
      /** The move the algorithm actually makes here. */
      expected: StairMove['kind'];
      /** `ones` mode: the column already recorded as holding a 1. */
      best?: number | null;
    };

export function onGrid(level: StairLevel, state: StairState): boolean {
  return state.row < level.rows && state.col >= 0;
}

export function cellAt(level: StairLevel, state: StairState): number | null {
  return onGrid(level, state) ? level.cells[state.row]![state.col]! : null;
}

/** Cells the walk has not yet ruled out: rows from the cursor down, columns from the cursor left. */
export function liveCells(level: StairLevel, state: StairState): number {
  if (!onGrid(level, state)) return 0;
  return (level.rows - state.row) * (state.col + 1);
}

export function isLive(state: StairState, row: number, col: number): boolean {
  return row >= state.row && col <= state.col;
}

export function createState(level: StairLevel): StairState {
  return {
    phase: 'walk',
    row: 0,
    col: level.cols - 1,
    best: null,
    retired: [],
    outcome: null,
    done: false,
  };
}

export function isComplete(state: StairState): boolean {
  return state.done;
}

/** The one move the staircase makes from this state — the only key that is not refused. */
export function legalMove(level: StairLevel, state: StairState): StairMove['kind'] | null {
  if (state.done) return null;
  const cell = cellAt(level, state);
  if (cell === null) {
    if (level.mode === 'ones') return state.best === null ? 'absent' : 'claim';
    return 'absent';
  }
  if (level.mode === 'ones') return cell === 1 ? 'left' : 'down';
  if (cell === level.key) return 'claim';
  return cell > level.key ? 'left' : 'down';
}

function settle(level: StairLevel, state: StairState): StairState {
  return onGrid(level, state) ? state : { ...state, phase: 'settle' };
}

export function applyMove(level: StairLevel, state: StairState, move: StairMove): StairMoveResult {
  if (state.done) return { ok: false, reason: 'done', expected: 'claim' };
  const expected = legalMove(level, state)!;
  const cell = cellAt(level, state);

  if (move.kind === 'left' || move.kind === 'down') {
    if (cell === null) return { ok: false, reason: 'offGrid', expected, best: state.best };
    if (move.kind !== expected) {
      let reason: StairMoveError;
      if (level.mode === 'ones') reason = cell === 1 ? 'cellIsOne' : 'cellIsZero';
      else if (cell === level.key) reason = 'cellIsKey';
      else reason = cell > level.key ? 'cellAboveKey' : 'cellBelowKey';
      return { ok: false, reason, cell, expected };
    }
    if (move.kind === 'left') {
      // Everything below this cell in its column is at least as big (or is
      // another 1 further from the left edge), so the whole column retires.
      const retired = level.rows - state.row;
      const next = settle(level, {
        ...state,
        col: state.col - 1,
        best: level.mode === 'ones' ? state.col : state.best,
        retired: [...state.retired, retired],
      });
      return { ok: true, kind: move.kind, retired, state: next };
    }
    // Everything left of this cell in its row is at most as big (or is a 0),
    // so the whole remaining row retires.
    const retired = state.col + 1;
    const next = settle(level, {
      ...state,
      row: state.row + 1,
      retired: [...state.retired, retired],
    });
    return { ok: true, kind: move.kind, retired, state: next };
  }

  if (move.kind === 'claim') {
    if (level.mode === 'ones') {
      if (cell !== null)
        return { ok: false, reason: 'stillWalking', cell, expected, best: state.best };
      if (state.best === null) return { ok: false, reason: 'noOneSeen', expected, best: null };
      return {
        ok: true,
        kind: move.kind,
        state: {
          ...state,
          phase: 'done',
          done: true,
          outcome: { kind: 'column', col: state.best },
        },
      };
    }
    if (cell === null) return { ok: false, reason: 'notOnKey', expected };
    if (cell !== level.key) return { ok: false, reason: 'notOnKey', cell, expected };
    return {
      ok: true,
      kind: move.kind,
      state: {
        ...state,
        phase: 'done',
        done: true,
        outcome: { kind: 'found', row: state.row, col: state.col },
      },
    };
  }

  // absent
  if (cell !== null) return { ok: false, reason: 'stillWalking', cell, expected, best: state.best };
  if (level.mode === 'ones' && state.best !== null) {
    return { ok: false, reason: 'oneSeen', expected, best: state.best };
  }
  return {
    ok: true,
    kind: move.kind,
    state: { ...state, phase: 'done', done: true, outcome: { kind: 'absent' } },
  };
}

export interface CanonicalRun {
  actions: number;
  state: StairState;
}

/**
 * The textbook run: from the top-right, step left on a cell above the key (or
 * a 1), down on a cell below it (or a 0), claim on a hit, and declare or commit
 * once the cursor leaves the grid. Every state has exactly one legal key, so
 * the run is the level's only refusal-free path and its length is par.
 */
export function simulateCanonical(level: StairLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = level.rows + level.cols + 2;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const kind = legalMove(level, state);
    if (kind === null) throw new Error(`canonical stair run stalled on ${level.id}`);
    const result = applyMove(level, state, { kind });
    if (!result.ok) throw new Error(`canonical stair run blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical stair run did not finish ${level.id}`);
}

/** The answer a brute-force scan gives, for checking the staircase against. */
export function bruteAnswer(level: StairLevel): StairOutcome {
  if (level.mode === 'ones') {
    let best: number | null = null;
    for (const row of level.cells) {
      const first = row.indexOf(1);
      if (first !== -1 && (best === null || first < best)) best = first;
    }
    return best === null ? { kind: 'absent' } : { kind: 'column', col: best };
  }
  for (let row = 0; row < level.rows; row += 1) {
    for (let col = 0; col < level.cols; col += 1) {
      if (level.cells[row]![col] === level.key) return { kind: 'found', row, col };
    }
  }
  return { kind: 'absent' };
}

/** Whether the grid keeps the ordering the staircase relies on. */
export function isStaircaseSorted(level: StairLevel): boolean {
  const { rows, cols, cells } = level;
  if (cells.length !== rows || cells.some((row) => row.length !== cols)) return false;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const value = cells[row]![col]!;
      if (level.mode === 'ones' && value !== 0 && value !== 1) return false;
      if (col > 0 && cells[row]![col - 1]! > value) return false;
      if (level.mode === 'key' && row > 0 && cells[row - 1]![col]! > value) return false;
    }
  }
  return true;
}

export const LEVELS: StairLevel[] = [
  {
    id: 'st-01',
    title: 'Top-right corner',
    objective:
      'Start at the top-right cell and step to 8: left on a bigger cell, down on a smaller one.',
    lesson:
      'The top-right corner is the one cell whose row is all smaller and whose column is all bigger. Read it against the key and one whole line is ruled out — that is the entire trick.',
    mode: 'key',
    rows: 3,
    cols: 3,
    cells: [
      [2, 5, 9],
      [4, 8, 14],
      [7, 12, 19],
    ],
    key: 8,
    par: 3,
  },
  {
    id: 'st-02',
    title: 'Down the stairs',
    objective: 'Hunt 16 across a wider grid — every compare retires a full row or column.',
    lesson:
      'A cell bigger than the key drags its whole column with it: everything below is bigger still. A cell smaller than the key drags its row: everything to the left is smaller still. Never both at once.',
    mode: 'key',
    rows: 3,
    cols: 5,
    cells: [
      [1, 4, 7, 11, 15],
      [3, 6, 10, 13, 20],
      [5, 9, 16, 18, 24],
    ],
    key: 16,
    par: 5,
  },
  {
    id: 'st-03',
    title: 'Proof of absence',
    objective:
      'Hunt 11, which is not on the grid, until the cursor walks off — then say so with x.',
    lesson:
      'Absence is proved, not guessed: the cursor only leaves the grid once every cell that could still hold the key has been retired by a real compare — this walk runs out of columns, not rows. Until it steps off, a missing key is still unproven.',
    mode: 'key',
    rows: 4,
    cols: 4,
    cells: [
      [2, 3, 6, 9],
      [4, 7, 10, 13],
      [8, 12, 15, 17],
      [14, 16, 20, 23],
    ],
    key: 11,
    par: 8,
  },
  {
    id: 'st-04',
    title: 'Leftmost one',
    objective:
      'On a row-sorted 0/1 grid, step left on a 1 and down on a 0; commit the leftmost column seen.',
    lesson:
      'The same staircase reads a binary grid: a 1 says this column has a 1, so try further left; a 0 says this row has none further left, so drop a row. The last column stepped away from is the answer.',
    mode: 'ones',
    rows: 4,
    cols: 5,
    cells: [
      [0, 0, 0, 1, 1],
      [0, 0, 0, 0, 0],
      [0, 1, 1, 1, 1],
      [0, 0, 0, 1, 1],
    ],
    key: 1,
    par: 9,
  },
  {
    id: 'st-05',
    title: 'The long descent',
    objective:
      'Hunt 22 on a 5-by-6 grid: the staircase costs at most rows + cols steps, never rows × cols.',
    lesson:
      'Every step costs one compare and retires one line, so the walk is over in rows + cols moves at most. A binary search over the grid cannot do this: nothing here is halved, a whole row or column goes each time.',
    mode: 'key',
    rows: 5,
    cols: 6,
    cells: [
      [1, 3, 6, 10, 13, 17],
      [2, 5, 9, 12, 16, 21],
      [4, 8, 11, 15, 20, 25],
      [7, 14, 18, 19, 24, 28],
      [22, 23, 26, 27, 30, 33],
    ],
    key: 22,
    par: 10,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
