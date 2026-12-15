/**
 * Pure matrix-walk engine for the Spiral Patrol dojo game.
 * Every level is a floor of tiles and one route law — snake, spiral, or
 * diagonal. The drill is proving which tile is NEXT: the law leaves exactly one
 * choice, and the turn condition (a wall ahead, or a tile already stamped) is
 * the entire algorithm behind spiral-matrix and diagonal-traverse.
 */

export type PatrolLaw = 'snake' | 'spiral' | 'diagonal';

export type PatrolDir = 'up' | 'down' | 'left' | 'right';

export interface PatrolLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  rows: number;
  cols: number;
  law: PatrolLaw;
  /** Floor markings on the unstamped tiles, for flavor — the law never reads them. */
  cells: string[][];
  par: number;
}

export interface PatrolCell {
  row: number;
  col: number;
}

export interface PatrolState {
  /** Visit number stamped on each tile (row-major), or null while unstamped. */
  stamps: readonly (number | null)[];
  /** Tile the watch is standing on. */
  row: number;
  col: number;
  /** Tiles stamped so far — the starting tile counts. */
  visited: number;
  done: boolean;
}

export type PatrolMove = { kind: 'step'; dir: PatrolDir };

/** Why the law picks its next tile at this spot — the teachable part. */
export type PatrolWhy =
  | 'run' // snake: the row is not finished yet
  | 'drop' // snake: row done — drop one row and reverse
  | 'straight' // spiral: nothing blocks the heading, so it does not turn
  | 'turnWall' // spiral: the floor ends ahead — turn clockwise
  | 'turnStamped' // spiral: the trail ahead is stamped — turn clockwise
  | 'climb' // diagonal: continue the up-right run
  | 'slide' // diagonal: continue the down-left run
  | 'bounce'; // diagonal: the run hit an edge — bounce straight

type PatrolMoveError = 'done' | 'offBoard' | 'stamped' | 'notNext';

export type PatrolMoveResult =
  | { ok: true; state: PatrolState; dir: PatrolDir; why: PatrolWhy }
  | { ok: false; reason: 'done' }
  | {
      ok: false;
      reason: Exclude<PatrolMoveError, 'done'>;
      expected: PatrolDir;
      why: PatrolWhy;
    };

/**
 * What each arrow means on a floor. Snake and spiral steps are cardinal. The
 * diagonal law moves in runs, so ↑ climbs one up-right step and ← slides one
 * down-left step, while → and ↓ are the straight bounces off an edge — exactly
 * the four motions the diagonal-traverse order is made of.
 */
const DELTAS: Record<PatrolLaw, Record<PatrolDir, readonly [number, number]>> = {
  snake: { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] },
  spiral: { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] },
  diagonal: { up: [-1, 1], down: [1, 0], left: [1, -1], right: [0, 1] },
};

function stepDelta(law: PatrolLaw, dir: PatrolDir): readonly [number, number] {
  return DELTAS[law][dir];
}

/**
 * The reference visiting order for a floor — the canonical sequence each law
 * (and each traversal problem) is defined by. Derived by simulating the law,
 * never by hand, so the game and the textbook can never drift apart.
 */
export function canonicalPath(level: Pick<PatrolLevel, 'rows' | 'cols' | 'law'>): PatrolCell[] {
  const { rows, cols, law } = level;
  const path: PatrolCell[] = [];

  if (law === 'snake') {
    for (let row = 0; row < rows; row += 1) {
      for (let step = 0; step < cols; step += 1) {
        path.push({ row, col: row % 2 === 0 ? step : cols - 1 - step });
      }
    }
    return path;
  }

  if (law === 'spiral') {
    // Clockwise from the top-left: straight until the next tile is off the
    // floor or already visited, then turn clockwise.
    const headings: readonly (readonly [number, number])[] = [
      [0, 1],
      [1, 0],
      [0, -1],
      [-1, 0],
    ];
    const seen = new Set<number>();
    let heading = 0;
    let row = 0;
    let col = 0;
    for (let count = 0; count < rows * cols; count += 1) {
      path.push({ row, col });
      seen.add(row * cols + col);
      if (count === rows * cols - 1) break;
      const aheadRow = row + headings[heading]![0];
      const aheadCol = col + headings[heading]![1];
      const blocked =
        aheadRow < 0 ||
        aheadRow >= rows ||
        aheadCol < 0 ||
        aheadCol >= cols ||
        seen.has(aheadRow * cols + aheadCol);
      if (blocked) heading = (heading + 1) % 4;
      row += headings[heading]![0];
      col += headings[heading]![1];
    }
    return path;
  }

  // diagonal: the classic zigzag order of the diagonal-traverse problem —
  // up-right runs and down-left runs with the standard edge bounces.
  let row = 0;
  let col = 0;
  let up = true;
  for (let count = 0; count < rows * cols; count += 1) {
    path.push({ row, col });
    if (count === rows * cols - 1) break;
    if (up) {
      if (col === cols - 1) {
        row += 1;
        up = false;
      } else if (row === 0) {
        col += 1;
        up = false;
      } else {
        row -= 1;
        col += 1;
      }
    } else if (row === rows - 1) {
      col += 1;
      up = true;
    } else if (col === 0) {
      row += 1;
      up = true;
    } else {
      row += 1;
      col -= 1;
    }
  }
  return path;
}

export function createState(level: PatrolLevel): PatrolState {
  const stamps: (number | null)[] = Array.from({ length: level.rows * level.cols }, () => null);
  // The watch starts at the top-left corner, already stamped as visit 1.
  stamps[0] = 1;
  return { stamps, row: 0, col: 0, visited: 1, done: level.rows * level.cols <= 1 };
}

export function isComplete(state: PatrolState): boolean {
  return state.done;
}

export interface PatrolHint {
  /** The one tile the law allows next. */
  target: PatrolCell;
  /** The arrow that reaches it. */
  dir: PatrolDir;
  why: PatrolWhy;
}

/** The law's verdict at the current tile: which tile is next, and why. */
export function nextHint(level: PatrolLevel, state: PatrolState): PatrolHint | null {
  if (state.done) return null;
  const path = canonicalPath(level);
  const target = path[state.visited]!;
  const dRow = target.row - state.row;
  const dCol = target.col - state.col;
  const entries = Object.entries(DELTAS[level.law]) as [PatrolDir, readonly [number, number]][];
  const dir = entries.find(([, [r, c]]) => r === dRow && c === dCol)![0];

  if (level.law === 'snake') {
    return { target, dir, why: dRow === 1 ? 'drop' : 'run' };
  }
  if (level.law === 'diagonal') {
    const why: PatrolWhy =
      dRow === -1 && dCol === 1 ? 'climb' : dRow === 1 && dCol === -1 ? 'slide' : 'bounce';
    return { target, dir, why };
  }
  // spiral: a turn is caused by whatever blocked the previous heading.
  const prev = state.visited >= 2 ? path[state.visited - 2]! : null;
  const prevRow = prev ? state.row - prev.row : 0;
  const prevCol = prev ? state.col - prev.col : 1;
  if (dRow === prevRow && dCol === prevCol) return { target, dir, why: 'straight' };
  const aheadRow = state.row + prevRow;
  const aheadCol = state.col + prevCol;
  const offFloor = aheadRow < 0 || aheadRow >= level.rows || aheadCol < 0 || aheadCol >= level.cols;
  return { target, dir, why: offFloor ? 'turnWall' : 'turnStamped' };
}

export function applyMove(
  level: PatrolLevel,
  state: PatrolState,
  move: PatrolMove,
): PatrolMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const hint = nextHint(level, state)!;
  const [dRow, dCol] = stepDelta(level.law, move.dir);
  const row = state.row + dRow;
  const col = state.col + dCol;

  if (row === hint.target.row && col === hint.target.col) {
    const stamps = [...state.stamps];
    const visited = state.visited + 1;
    stamps[row * level.cols + col] = visited;
    return {
      ok: true,
      dir: move.dir,
      why: hint.why,
      state: { stamps, row, col, visited, done: visited === level.rows * level.cols },
    };
  }
  if (row < 0 || row >= level.rows || col < 0 || col >= level.cols) {
    return { ok: false, reason: 'offBoard', expected: hint.dir, why: hint.why };
  }
  if (state.stamps[row * level.cols + col] !== null) {
    return { ok: false, reason: 'stamped', expected: hint.dir, why: hint.why };
  }
  return { ok: false, reason: 'notNext', expected: hint.dir, why: hint.why };
}

export interface CanonicalRun {
  actions: number;
  state: PatrolState;
}

/** The textbook run: follow the law tile by tile — its action count IS par. */
export function simulateCanonical(level: PatrolLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = level.rows * level.cols + 1;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const hint = nextHint(level, state)!;
    const result = applyMove(level, state, { kind: 'step', dir: hint.dir });
    if (!result.ok) throw new Error(`canonical patrol blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical patrol did not finish ${level.id}`);
}

/** Floor markings shared by the authored levels and the arcade generator. */
export const PATROL_GLYPHS = ['·', '✦', '▫', '◦', '×', '≡', '∙', '─'] as const;

/** Authored floors cycle the mark set so every unstamped tile reads as floor. */
function glyphGrid(rows: number, cols: number, offset: number): string[][] {
  return Array.from({ length: rows }, (_, row) =>
    Array.from(
      { length: cols },
      (_, col) => PATROL_GLYPHS[(offset + row * cols + col) % PATROL_GLYPHS.length]!,
    ),
  );
}

export const LEVELS: PatrolLevel[] = [
  {
    id: 'mx-01',
    title: 'The snake rounds',
    objective: 'Walk the 3×4 floor in snake order — every row, alternating direction.',
    lesson:
      'A traversal problem is not about visiting tiles — it is about proving which tile is NEXT. The snake makes the proof easy: run the whole row, and only the wall makes you drop down and reverse.',
    rows: 3,
    cols: 4,
    law: 'snake',
    cells: glyphGrid(3, 4, 0),
    par: 11,
  },
  {
    id: 'mx-02',
    title: 'First ring',
    objective: 'Walk the 3×4 floor in spiral order, clockwise from the top-left.',
    lesson:
      'The spiral has one rule: go straight until you cannot. The turn condition — the next tile is off the floor, or already stamped — is the whole algorithm behind printing a matrix in spiral order.',
    rows: 3,
    cols: 4,
    law: 'spiral',
    cells: glyphGrid(3, 4, 2),
    par: 11,
  },
  {
    id: 'mx-03',
    title: 'Rings within rings',
    objective: 'Spiral the 4×5 floor — two full rings, outer then inner.',
    lesson:
      'The second ring is where the visited check earns its keep: no wall ends the inner straightaways — your own stamped trail does. That is why the algorithm tests visited, not just bounds.',
    rows: 4,
    cols: 5,
    law: 'spiral',
    cells: glyphGrid(4, 5, 4),
    par: 19,
  },
  {
    id: 'mx-04',
    title: 'Climb and slide',
    objective: 'Walk the 3×4 floor in diagonal zigzag order.',
    lesson:
      'Diagonal order moves in runs: ↑ climbs up-right, ← slides down-left, and → or ↓ bounce a finished run off the edge. Which edge you hit decides the bounce — that is all of diagonal-traverse.',
    rows: 3,
    cols: 4,
    law: 'diagonal',
    cells: glyphGrid(3, 4, 6),
    par: 11,
  },
  {
    id: 'mx-05',
    title: 'Night shift',
    objective: 'Walk the 4×5 floor in diagonal order — every run, every bounce.',
    lesson:
      'On a big floor the law is all you have: mid-run keep climbing or sliding, and at an edge the bounce is forced. Prove the next tile before you step, and the route writes itself — that is the whole drill.',
    rows: 4,
    cols: 5,
    law: 'diagonal',
    cells: glyphGrid(4, 5, 1),
    par: 19,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
