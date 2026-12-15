/**
 * Pure 2-D dynamic-programming engine for the Loom Works dojo game.
 *
 * A 2-D table never lets you choose WHERE to work: row-major order is the only
 * order in which a cell's three dependencies — up-left, up and left — are
 * already finished. So the cursor is forced and the recurrence is the skill:
 * every square is a local choice among three neighbours that are already done.
 */

export type WeaveMode = 'paths' | 'lcs' | 'edit' | 'square' | 'minpath';

/** The neighbour a value can be woven from, plus `m` — combine — and `z` — zero. */
export type WeaveKey = 'd' | 'u' | 'l' | 'm' | 'z';

export type WeaveSource = 'diag' | 'up' | 'left';

export interface WeaveLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  mode: WeaveMode;
  /** Interior rows; the table itself is (rows + 1) × (cols + 1). */
  rows: number;
  cols: number;
  /** Header symbol over interior column j — `top[j - 1]`. */
  top: string[];
  /** Header symbol beside interior row i — `left[i - 1]`. */
  left: string[];
  /**
   * Per-cell data over the WHOLE table, (rows + 1) × (cols + 1): openness for
   * `paths` (absent means every square is open), tiles for `square`, costs for
   * `minpath`. `lcs` and `edit` read their data off the headers instead.
   */
  grid?: number[][];
  par: number;
}

export interface WeaveCell {
  row: number;
  col: number;
}

export interface WeaveState {
  /** The table; base row/column are filled, interior squares are null until woven. */
  table: readonly (readonly (number | null)[])[];
  /** Interior squares already woven, in row-major order. */
  at: number;
  done: boolean;
}

export interface WeaveRule {
  cell: WeaveCell;
  /** Keys that legally weave this square; the first one is the textbook move. */
  keys: readonly WeaveKey[];
  value: number;
  /** Neighbours the recurrence actually reads — what the board highlights. */
  sources: readonly WeaveSource[];
  /** Do the row and column headers carry the same symbol? (lcs and edit only.) */
  match: boolean;
  /** The square's own datum — openness, tile or cost — or null when it has none. */
  datum: number | null;
}

export type WeaveMove = { key: WeaveKey };

export type WeaveMoveError =
  | 'done'
  | 'matchTakesDiagonal'
  | 'diagonalIsNotTheRule'
  | 'smallerNeighbour'
  | 'costlierNeighbour'
  | 'copyIsNotTheRule'
  | 'zeroCellOnly'
  | 'notAZeroCell';

export type WeaveMoveResult =
  | { ok: true; state: WeaveState; key: WeaveKey; rule: WeaveRule }
  | { ok: false; reason: WeaveMoveError; rule?: WeaveRule };

/** Every interior square costs exactly one action, so this is always par. */
export function interiorCount(level: WeaveLevel): number {
  return level.rows * level.cols;
}

function gridAt(level: WeaveLevel, row: number, col: number): number {
  const value = level.grid?.[row]?.[col];
  if (value === undefined) {
    throw new Error(`weave level ${level.id} has no grid value at ${row},${col}`);
  }
  return value;
}

/** `paths` may ship without a grid at all — then nothing on the floor is blocked. */
function openAt(level: WeaveLevel, row: number, col: number): number {
  return level.grid ? gridAt(level, row, col) : 1;
}

/**
 * The value standing in a finished neighbour, or null when there is none.
 *
 * Row-major order guarantees all three neighbours are woven for any state this
 * engine built from the SAME level — so a null here means the state and the
 * level do not belong together, which is exactly what one render looks like
 * while the shell is moving to the next floor. This derivation runs on the
 * render path, so it answers null instead of throwing.
 */
function woven(state: WeaveState, row: number, col: number): number | null {
  return state.table[row]?.[col] ?? null;
}

/**
 * Row 0 and column 0 are the base case: the part of a DP table you are handed,
 * not the part you derive. They are woven before play and stay on the board,
 * because the first interior square has nothing to read without them.
 */
export function createState(level: WeaveLevel): WeaveState {
  if (level.rows < 1 || level.cols < 1) {
    throw new Error(`weave level ${level.id} needs at least one interior square`);
  }
  if (level.top.length !== level.cols || level.left.length !== level.rows) {
    throw new Error(`weave level ${level.id} headers do not match its dimensions`);
  }
  const table: (number | null)[][] = Array.from({ length: level.rows + 1 }, () =>
    Array.from({ length: level.cols + 1 }, () => null),
  );

  if (level.mode === 'lcs') {
    // No letters read yet means no common subsequence yet.
    for (let col = 0; col <= level.cols; col += 1) table[0]![col] = 0;
    for (let row = 0; row <= level.rows; row += 1) table[row]![0] = 0;
  } else if (level.mode === 'edit') {
    // Turning an empty word into a prefix costs one insert per letter.
    for (let col = 0; col <= level.cols; col += 1) table[0]![col] = col;
    for (let row = 0; row <= level.rows; row += 1) table[row]![0] = row;
  } else if (level.mode === 'paths') {
    table[0]![0] = openAt(level, 0, 0);
    for (let col = 1; col <= level.cols; col += 1) {
      table[0]![col] = openAt(level, 0, col) ? table[0]![col - 1]! : 0;
    }
    for (let row = 1; row <= level.rows; row += 1) {
      table[row]![0] = openAt(level, row, 0) ? table[row - 1]![0]! : 0;
    }
  } else if (level.mode === 'square') {
    // A square hugging the top row or the left column is as big as its own tile.
    for (let col = 0; col <= level.cols; col += 1) table[0]![col] = gridAt(level, 0, col);
    for (let row = 0; row <= level.rows; row += 1) table[row]![0] = gridAt(level, row, 0);
  } else {
    // Along an edge there is only one way in, so the base case is a running total.
    table[0]![0] = gridAt(level, 0, 0);
    for (let col = 1; col <= level.cols; col += 1) {
      table[0]![col] = table[0]![col - 1]! + gridAt(level, 0, col);
    }
    for (let row = 1; row <= level.rows; row += 1) {
      table[row]![0] = table[row - 1]![0]! + gridAt(level, row, 0);
    }
  }

  return { table, at: 0, done: interiorCount(level) === 0 };
}

export function isComplete(state: WeaveState): boolean {
  return state.done;
}

/** The square the loom is standing on — row-major, never the player's choice. */
export function cursorAt(level: WeaveLevel, state: WeaveState): WeaveCell | null {
  if (state.at >= interiorCount(level)) return null;
  return { row: Math.floor(state.at / level.cols) + 1, col: (state.at % level.cols) + 1 };
}

/**
 * What the recurrence does at the cursor: which keys are true, and what they
 * write. Null once the tapestry is finished — and null, rather than a throw,
 * for a table that was woven on a different floor than the one passed in.
 */
export function ruleAt(level: WeaveLevel, state: WeaveState): WeaveRule | null {
  const cell = cursorAt(level, state);
  if (!cell) return null;
  const { row, col } = cell;
  const diag = woven(state, row - 1, col - 1);
  const up = woven(state, row - 1, col);
  const left = woven(state, row, col - 1);
  if (diag == null || up == null || left == null) return null;

  if (level.mode === 'lcs' || level.mode === 'edit') {
    const match = level.left[row - 1] === level.top[col - 1];
    if (match) {
      return {
        cell,
        keys: ['d'],
        value: level.mode === 'lcs' ? diag + 1 : diag,
        sources: ['diag'],
        match,
        datum: null,
      };
    }
    if (level.mode === 'edit') {
      return {
        cell,
        keys: ['m'],
        value: 1 + Math.min(diag, up, left),
        sources: ['diag', 'up', 'left'],
        match,
        datum: null,
      };
    }
    // The mismatch cell simply keeps the better of the two — and naming the
    // neighbour it keeps is exactly the pointer LCS backtracking follows, so
    // `u`/`l` are true here too whenever that side is the one that wins.
    const keys: WeaveKey[] = ['m'];
    if (up >= left) keys.push('u');
    if (left >= up) keys.push('l');
    return { cell, keys, value: Math.max(up, left), sources: ['up', 'left'], match, datum: null };
  }

  if (level.mode === 'paths') {
    const open = openAt(level, row, col);
    if (!open) return { cell, keys: ['z'], value: 0, sources: [], match: false, datum: 0 };
    return { cell, keys: ['m'], value: up + left, sources: ['up', 'left'], match: false, datum: 1 };
  }

  if (level.mode === 'square') {
    const tile = gridAt(level, row, col);
    if (!tile) return { cell, keys: ['z'], value: 0, sources: [], match: false, datum: 0 };
    return {
      cell,
      keys: ['m'],
      value: 1 + Math.min(diag, up, left),
      sources: ['diag', 'up', 'left'],
      match: false,
      datum: tile,
    };
  }

  const cost = gridAt(level, row, col);
  // The cost floor has a choice too: naming the cheaper way in is exactly the
  // pointer a route reconstruction walks back along, so `u`/`l` are true here
  // whenever that side is the one the comparison keeps. Either key writes the
  // same number, so a square still costs exactly one action.
  const keys: WeaveKey[] = ['m'];
  if (up <= left) keys.push('u');
  if (left <= up) keys.push('l');
  return {
    cell,
    keys,
    value: cost + Math.min(up, left),
    sources: ['up', 'left'],
    match: false,
    datum: cost,
  };
}

/** Which lesson a wrong key has to be told; every branch is a different mistake. */
function rejectionFor(level: WeaveLevel, rule: WeaveRule, key: WeaveKey): WeaveMoveError {
  if (rule.keys[0] === 'z') return 'zeroCellOnly';
  if (key === 'z') return 'notAZeroCell';
  if (rule.match) return 'matchTakesDiagonal';
  if (key === 'd') return 'diagonalIsNotTheRule';
  if (level.mode === 'lcs') return 'smallerNeighbour';
  if (level.mode === 'minpath') return 'costlierNeighbour';
  return 'copyIsNotTheRule';
}

export function applyMove(level: WeaveLevel, state: WeaveState, move: WeaveMove): WeaveMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const rule = ruleAt(level, state);
  if (!rule) return { ok: false, reason: 'done' };
  if (!rule.keys.includes(move.key)) {
    return { ok: false, reason: rejectionFor(level, rule, move.key), rule };
  }
  // Only a legal key ever builds a new table, so a refused key leaves the
  // weaving exactly as it was — it costs an action, never a thread.
  const table = state.table.map((row) => [...row]);
  table[rule.cell.row]![rule.cell.col] = rule.value;
  const at = state.at + 1;
  return { ok: true, key: move.key, rule, state: { table, at, done: at >= interiorCount(level) } };
}

export interface CanonicalRun {
  actions: number;
  state: WeaveState;
}

/**
 * The textbook run: walk the forced order and answer every square with the
 * recurrence's own key. One action per interior square, which IS par.
 */
export function simulateCanonical(level: WeaveLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  const limit = interiorCount(level) + 4;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    const rule = ruleAt(level, state);
    if (!rule) throw new Error(`canonical weave lost the cursor on ${level.id}`);
    const result = applyMove(level, state, { key: rule.keys[0]! });
    if (!result.ok) throw new Error(`canonical weave blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical weave did not finish ${level.id}`);
}

/**
 * Does any interior square on this floor resolve to zero? Only the counting and
 * tile floors can, and only when their grid actually carries a hole — so the
 * touch pad and the printed recurrence can stop offering `z` where it is a lie.
 */
export function usesZero(level: WeaveLevel): boolean {
  if (level.mode !== 'paths' && level.mode !== 'square') return false;
  if (!level.grid) return false;
  for (let row = 1; row <= level.rows; row += 1) {
    for (let col = 1; col <= level.cols; col += 1) {
      if (level.grid[row]?.[col] === 0) return true;
    }
  }
  return false;
}

/** Every control the loom answers to, in the order the legend prints them. */
export const WEAVE_KEY_ORDER: readonly WeaveKey[] = ['d', 'u', 'l', 'm', 'z'];

/**
 * The keys that are legal on at least one square of THIS floor.
 *
 * Three of the five modes run a single key the whole way down, and a lettered
 * floor only offers `d` where a pair actually matches — so the legend, the
 * controls list and the touch pad all read this rather than the full key set.
 * Advertising a key the floor always refuses costs the player an action and a
 * star for doing what the intro told them to do.
 */
export function legalKeys(level: WeaveLevel): WeaveKey[] {
  const seen = new Set<WeaveKey>();
  let state = createState(level);
  for (let guard = interiorCount(level); guard > 0; guard -= 1) {
    const rule = ruleAt(level, state);
    if (!rule) break;
    for (const key of rule.keys) seen.add(key);
    const result = applyMove(level, state, { key: rule.keys[0]! });
    if (!result.ok) break;
    state = result.state;
  }
  return WEAVE_KEY_ORDER.filter((key) => seen.has(key));
}

export interface WeaveAnswer {
  value: number;
  /**
   * True when the answer is the biggest number anywhere in the table rather than
   * the last square — the maximal-square drill is the one that works that way.
   */
  whole: boolean;
}

/** What the finished tapestry says, read the way this mode's answer is read. */
export function readAnswer(level: WeaveLevel, state: WeaveState): WeaveAnswer {
  if (level.mode === 'square') {
    let best = 0;
    for (const row of state.table) for (const value of row) best = Math.max(best, value ?? 0);
    return { value: best, whole: true };
  }
  return { value: state.table[level.rows]?.[level.cols] ?? 0, whole: false };
}

export const LEVELS: WeaveLevel[] = [
  {
    id: 'gd-01',
    title: 'The forced order',
    objective: 'Weave all nine squares of the 3×3 floor — each one is up plus left.',
    lesson:
      'A 2-D table is filled row by row for exactly one reason: by the time the loom reaches a square, the three behind it — up-left, up and left — are already woven. Here the base row and column are pre-filled with 1, every square is the count above plus the count to its left, and the far corner ends up holding every route across the floor.',
    mode: 'paths',
    rows: 3,
    cols: 3,
    top: ['1', '2', '3'],
    left: ['1', '2', '3'],
    par: 9,
  },
  {
    id: 'gd-02',
    title: 'Threads that agree',
    objective: 'Fill the table for “cart” against “cat” and read the longest shared run.',
    lesson:
      'Now the square has a choice, and the two headers make it. When the row letter and the column letter are the same thread, the cell extends the diagonal by one; when they differ nothing can grow, so the cell keeps the better of up and left. The last square is the length of the longest common subsequence.',
    mode: 'lcs',
    rows: 4,
    cols: 3,
    top: ['c', 'a', 't'],
    left: ['c', 'a', 'r', 't'],
    par: 12,
  },
  {
    id: 'gd-03',
    title: 'The cost of a change',
    objective: 'Fill the table that turns “cat” into “cast”, one edit at a time.',
    lesson:
      'Edit distance runs the same table with a different recurrence. The base row and column count the inserts that build a prefix out of nothing, a matching pair costs nothing and copies the diagonal, and a mismatch pays one edit on top of the cheapest of the three neighbours. The last square is the whole distance.',
    mode: 'edit',
    rows: 3,
    cols: 4,
    top: ['c', 'a', 's', 't'],
    left: ['c', 'a', 't'],
    par: 12,
  },
  {
    id: 'gd-04',
    title: 'The largest solid square',
    objective: 'Weave the 3×4 tile floor and find the biggest solid square on it.',
    lesson:
      'A square here answers a different question — how large a solid block can END on this tile — and the answer is one more than the smallest of the three blocks behind it. An empty tile ends nothing, so it stays 0. Watch where the answer lives this time: it is the biggest number anywhere in the table, not the last square.',
    mode: 'square',
    rows: 3,
    cols: 4,
    top: ['1', '2', '3', '4'],
    left: ['1', '2', '3'],
    grid: [
      [1, 0, 1, 1, 1],
      [1, 1, 1, 1, 0],
      [1, 1, 1, 1, 1],
      [0, 1, 1, 1, 1],
    ],
    par: 12,
  },
  {
    id: 'gd-05',
    title: 'The cheapest run',
    objective: 'Price every square of the 4×4 cost floor and read the cheapest route.',
    lesson:
      'The final floor puts a price on every square. Each one adds its own cost to the cheaper of the two ways in, and because the table is filled in dependency order that little comparison never has to look further back than one row. The last square holds the cheapest whole route across the floor.',
    mode: 'minpath',
    rows: 4,
    cols: 4,
    top: ['1', '2', '3', '4'],
    left: ['1', '2', '3', '4'],
    grid: [
      [1, 3, 1, 2, 4],
      [1, 5, 1, 3, 1],
      [4, 2, 1, 4, 2],
      [1, 1, 3, 2, 1],
      [3, 2, 1, 1, 2],
    ],
    par: 16,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
