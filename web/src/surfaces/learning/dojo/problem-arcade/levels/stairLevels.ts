import {
  simulateCanonical,
  type StairLevel,
  type StairMode,
} from '@/surfaces/learning/dojo/games/staircase/engine/stair';
import {
  arcadeLesson,
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  pickArcadeLevel,
  type ArcadeRng,
  type ParWindow,
  type ProblemArcadeSpec,
} from './arcadeSpec';

/**
 * Which grid a problem's staircase walks. The leftmost-column problem reads a
 * row-sorted 0/1 grid; every other staircase problem hunts a key in a grid
 * sorted along both axes. Keyed on the problem id, never on a loose word.
 */
const MODE_BY_PLUGIN: Record<string, StairMode> = {
  'imp-55-leftmost-column-with-at-least-a-one': 'ones',
  'prep-matrices-search-a-2d-matrix-ii': 'key',
  'prep-matrices-search-in-sorted-matrix': 'key',
};

/** How each rung ends; MECHANICS below is written against this, rung for rung. */
type KeyRung = 'hit' | 'miss';
type OnesRung = 'found' | 'none' | 'edge';

const KEY_RUNGS: readonly KeyRung[] = ['hit', 'hit', 'miss', 'hit', 'miss'];
const ONES_RUNGS: readonly OnesRung[] = ['found', 'found', 'none', 'edge', 'found'];

const KEY_TITLES = [
  'Top-right corner',
  'Down the stairs',
  'Proof of absence',
  'The long descent',
  'Walked clean off',
];

const ONES_TITLES = [
  'Leftmost one',
  'Record and go left',
  'Not a single one',
  'Off the left edge',
  'The long descent',
];

const KEY_MECHANICS = [
  'From the top-right corner, a cell bigger than the key retires its whole column and a smaller one retires its whole row.',
  'Every compare on the staircase throws away a full line, so the walk costs at most rows plus columns steps.',
  'The key is proved absent only when the cursor walks off the grid: until then some row or column is still unread.',
  'Left on bigger, down on smaller, claim on equal — the one legal key at each cell is the algorithm itself.',
  'Nothing here is halved: a staircase is not a binary search, it is one line retired per compare.',
];

const ONES_MECHANICS = [
  'From the top-right corner, a 1 says this column holds a 1 so try further left, and a 0 says this row has none so drop a row.',
  'Every left step records the column it leaves, so the last column stepped away from is the leftmost 1 found.',
  'Walking off the bottom without ever stepping left proves no row holds a 1 — that is the only honest none.',
  'A row of all ones drives the cursor off the left edge, and the recorded column is then 0.',
  'One compare per step, one line retired per compare: rows plus columns steps at most, never a scan of the grid.',
];

/** Calibrated against the authored Stair Descent key ladder (3, 5, 8, 10 actions). */
const KEY_PAR_WINDOWS: readonly ParWindow[] = [
  { min: 3, max: 5 },
  { min: 5, max: 7 },
  { min: 7, max: 10 },
  { min: 8, max: 12 },
  { min: 10, max: 14 },
];

/**
 * The binary ladder runs longer than the key ladder at the same grid size, so it
 * carries its own windows: a `ones` walk drops a row for every 0 it meets and
 * only ends off the grid, where the key walk can stop the moment it lands on the
 * key. Calibrated against the authored st-04 (9 actions) and against what each
 * rung shape can actually produce.
 */
const ONES_PAR_WINDOWS: readonly ParWindow[] = [
  { min: 5, max: 7 },
  { min: 6, max: 9 },
  { min: 8, max: 11 },
  { min: 9, max: 13 },
  { min: 11, max: 15 },
];

/** Grid sizes per rung, before the problem's difficulty widens them. */
const SIZES: readonly [rows: number, cols: number][] = [
  [3, 3],
  [3, 5],
  [4, 4],
  [4, 5],
  [5, 6],
];

/**
 * A grid rising along both axes: each cell tops both the one above and the one
 * to its left by a small random step, so rows and columns are strictly sorted
 * while the values still look like a real matrix rather than a times table.
 *
 * Values are also kept distinct across the whole grid. That is what lets a
 * chosen target cell be the cell the staircase actually lands on: with a
 * duplicate elsewhere the walk could claim the twin instead, and a rung that
 * promises a descent could end without ever stepping down.
 */
function sortedGrid(rows: number, cols: number, rng: ArcadeRng): number[][] {
  const cells: number[][] = [];
  const used = new Set<number>();
  for (let row = 0; row < rows; row += 1) {
    const line: number[] = [];
    for (let col = 0; col < cols; col += 1) {
      const up = row > 0 ? cells[row - 1]![col]! : 0;
      const left = col > 0 ? line[col - 1]! : 0;
      // Bumping past a value already on the grid only raises the cell, so it
      // stays above its neighbour up and its neighbour left: still sorted.
      let value = Math.max(up, left) + rng.int(1, 3);
      while (used.has(value)) value += 1;
      used.add(value);
      line.push(value);
    }
    cells.push(line);
  }
  return cells;
}

/** A row-sorted 0/1 grid: each row is its zeros first, then `ones` ones. */
function binaryGrid(cols: number, onesPerRow: readonly number[]): number[][] {
  return onesPerRow.map((ones) =>
    Array.from({ length: cols }, (_, col) => (col >= cols - ones ? 1 : 0)),
  );
}

function keyDraft(
  rung: KeyRung,
  rows: number,
  cols: number,
  rng: ArcadeRng,
  window: ParWindow,
): [number[][], number] {
  const cells = sortedGrid(rows, cols, rng);
  if (rung === 'hit') {
    // A hit rung's walk is `down steps + left steps + the claim`, and the target
    // cell fixes both counts: row r costs r downs, column c costs cols-1-c
    // lefts. So the target is drawn from the cells whose walk lands in the par
    // window, below the top row and left of the start column — a hit rung is a
    // staircase, never a run of identical presses. Grid values are distinct, so
    // the walk lands on this cell and never on a twin of it.
    const longest = rows + cols - 1;
    const target = Math.max(3, Math.min(longest, rng.int(window.min, window.max)));
    const lowRow = Math.max(1, target - cols);
    const highRow = Math.max(lowRow, Math.min(rows - 1, target - 2));
    const row = rng.int(lowRow, highRow);
    const col = Math.max(0, Math.min(cols - 2, cols - 1 - (target - 1 - row)));
    return [cells, cells[row]![col]!];
  }
  const present = new Set(cells.flat());
  const top = cells[rows - 1]![cols - 1]!;
  const candidates: number[] = [];
  for (let value = 1; value <= top + 1; value += 1) if (!present.has(value)) candidates.push(value);
  return [cells, rng.pick(candidates)];
}

function onesDraft(rung: OnesRung, rows: number, cols: number, rng: ArcadeRng): number[][] {
  if (rung === 'none')
    return binaryGrid(
      cols,
      Array.from({ length: rows }, () => 0),
    );
  const counts = Array.from({ length: rows }, () => rng.int(0, cols - 1));
  if (rung === 'edge') {
    // One row is all ones, so the walk leaves the grid on the left and the
    // recorded column is 0 — but only after a few compares above it.
    counts[rng.int(Math.min(1, rows - 1), rows - 1)] = cols;
  } else {
    // One row carries at least two ones, so the answer column is never the
    // start column: the record-and-go-left loop has somewhere to go.
    const deep = rng.int(0, rows - 1);
    counts[deep] = Math.max(counts[deep]!, rng.int(2, cols - 1));
  }
  return binaryGrid(cols, counts);
}

/**
 * One staircase ladder — this problem's own grids.
 *
 * The rung shapes are the drill: two hits, a proof of absence, a deep hit and
 * one last absence for a key hunt; two found columns, a grid with no 1, a row
 * of all ones and one last found column for the leftmost-1 hunt.
 */
export function buildStaircaseArcadeLevels(spec: ProblemArcadeSpec): StairLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|stair`);
  const step = difficultyStep(spec.difficulty);
  const mode = MODE_BY_PLUGIN[spec.pluginId] ?? 'key';
  const titles = mode === 'ones' ? ONES_TITLES : KEY_TITLES;
  const mechanics = mode === 'ones' ? ONES_MECHANICS : KEY_MECHANICS;
  const windows = mode === 'ones' ? ONES_PAR_WINDOWS : KEY_PAR_WINDOWS;
  const levels: StairLevel[] = [];
  // A ladder that steps backwards reads wrong, and the authored windows overlap,
  // so each rung's floor is also one past the rung below it.
  let floor = 0;
  titles.forEach((title, index) => {
    const [baseRows, baseCols] = SIZES[index]!;
    const authored = windows[index]!;
    const window: ParWindow = {
      min: Math.min(authored.max, Math.max(authored.min, floor)),
      max: authored.max,
    };
    const level = pickArcadeLevel<StairLevel>((attempt) => {
      // Harder problems widen the grid; a rung that keeps missing its window
      // stretches one more column so a longer staircase exists at all.
      const grown = baseRows + (index >= 2 ? step : 0);
      const onesRung = mode === 'ones' ? ONES_RUNGS[index]! : null;
      // An all-zero grid's walk is one down step per row plus the declaration,
      // so its length is rows + 1 and no extra column can move it: this rung
      // has to be deep enough for the window on its own.
      const rows = onesRung === 'none' ? Math.max(grown, window.min - 1) : grown;
      const cols = baseCols + step + (attempt >= 12 ? 1 : 0);
      let cells: number[][];
      let key: number;
      let objective: string;
      if (mode === 'ones') {
        const rung = onesRung!;
        cells = onesDraft(rung, rows, cols, rng);
        key = 1;
        objective =
          rung === 'none'
            ? `Walk the ${rows}-by-${cols} grid: every compare is a 0, so drop a row each time and declare none with x once the cursor leaves the bottom.`
            : `Find the leftmost column with a 1 on a ${rows}-by-${cols} grid: left on a 1, down on a 0, commit off the grid.`;
      } else {
        const rung = KEY_RUNGS[index]!;
        [cells, key] = keyDraft(rung, rows, cols, rng, window);
        objective =
          rung === 'miss'
            ? `Hunt ${key} across a ${rows}-by-${cols} grid: it is not there, and the cursor walking off proves it.`
            : `Hunt ${key} across a ${rows}-by-${cols} grid: left on a bigger cell, down on a smaller one, claim on the key.`;
      }
      const draft: StairLevel = {
        id: arcadeLevelId(index),
        title,
        objective,
        lesson: arcadeLesson(spec, index, mechanics[index]!),
        mode,
        rows,
        cols,
        cells,
        key,
        par: 3,
      };
      try {
        return { ...draft, par: simulateCanonical(draft).actions };
      } catch {
        // A draft the canonical run cannot settle is not a level.
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, window);
    floor = level.par + 1;
    levels.push(level);
  });
  return levels;
}
