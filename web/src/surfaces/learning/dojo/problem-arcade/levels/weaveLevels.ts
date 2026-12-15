import {
  simulateCanonical,
  type WeaveLevel,
  type WeaveMode,
} from '@/surfaces/learning/dojo/games/grid-dp/engine/weave';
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

const TITLES = [
  'Counting the routes',
  'Threads that agree',
  'The cost of a change',
  'The largest solid square',
  'The cheapest run',
];

/** The recurrence each ladder slot drills, index-for-index with MECHANICS. */
const SLOT_MODES: readonly WeaveMode[] = ['paths', 'lcs', 'edit', 'square', 'minpath'];

// One line per ladder slot, aligned with SLOT_MODES above — each line has to
// describe the recurrence that slot actually runs, or the lesson teaches a floor
// the player is not standing on.
const MECHANICS = [
  'Row by row, an open square adds the two counts already standing above it and to its left, and a blocked square is simply zero.',
  'When the row letter and the column letter agree the square extends the diagonal by one; when they differ it keeps the better of up and left.',
  'A matching pair costs nothing and copies the diagonal, while a mismatch pays one edit on top of the smallest of the three neighbours.',
  'A solid block can only end on a filled tile, and its side is one more than the smallest of the three blocks finished behind it.',
  'Every square adds its own cost to the cheaper of the two ways in, so the last one ends up holding the cheapest whole route.',
];

/** Calibrated against the authored Loom Works ladder (9, 12, 12, 12, 16 actions). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 6, max: 12 },
  { min: 8, max: 16 },
  { min: 8, max: 16 },
  { min: 8, max: 20 },
  { min: 10, max: 25 },
];

/**
 * [rows, cols] pools per ladder slot and difficulty step. par is rows*cols, so
 * every pool entry lands inside its slot's PAR_WINDOW by construction, and none
 * exceeds six interior rows or seven interior columns — past that the table
 * stops being readable at a glance, which is the whole point of the board.
 */
const DIM_POOLS: readonly (readonly (readonly (readonly [number, number])[])[])[] = [
  [
    [
      [2, 3],
      [3, 3],
      [2, 4],
      [3, 2],
    ],
    [
      [3, 3],
      [3, 4],
      [4, 3],
      [2, 5],
    ],
    [
      [3, 4],
      [4, 3],
      [2, 6],
      [6, 2],
    ],
  ],
  [
    [
      [3, 3],
      [3, 4],
      [4, 3],
      [2, 4],
    ],
    [
      [4, 4],
      [3, 4],
      [4, 3],
      [3, 5],
    ],
    [
      [4, 4],
      [3, 5],
      [5, 3],
      [2, 7],
    ],
  ],
  [
    [
      [3, 3],
      [3, 4],
      [4, 3],
      [2, 5],
    ],
    [
      [4, 4],
      [3, 5],
      [5, 3],
      [3, 4],
    ],
    [
      [4, 4],
      [5, 3],
      [3, 5],
      [4, 3],
    ],
  ],
  [
    [
      [3, 3],
      [3, 4],
      [4, 3],
      [4, 4],
    ],
    [
      [4, 4],
      [4, 5],
      [5, 4],
      [3, 5],
    ],
    [
      [4, 5],
      [5, 4],
      [6, 3],
      [3, 6],
    ],
  ],
  [
    [
      [3, 4],
      [4, 3],
      [4, 4],
      [3, 5],
    ],
    [
      [4, 4],
      [4, 5],
      [5, 4],
      [3, 6],
    ],
    [
      [5, 5],
      [4, 5],
      [5, 4],
      [4, 6],
    ],
  ],
];

/**
 * Small alphabets, so matches and mismatches both happen often enough that one
 * table teaches both halves of the recurrence.
 *
 * A header is DATA the player reads off the board, so no alphabet may contain a
 * letter that is also a control: `d`, `u`, `l`, `m` and `z` are the loom's own
 * keys and `r` is the shell's replay key, and a board that prints one of those
 * as a row label shows the same glyph meaning two things at once — the touch
 * pad offering `m` as a button while three rows are labelled `m`.
 */
const ALPHABETS: readonly (readonly string[])[] = [
  ['a', 'b', 'c'],
  ['a', 'c', 'g', 't'],
  ['e', 's', 't', 'w'],
  ['k', 'o', 'p', 'x'],
  ['b', 'f', 'h', 'n'],
  ['n', 'o', 'p', 'x'],
];

function letters(rng: ArcadeRng, alphabet: readonly string[], count: number): string[] {
  return Array.from({ length: count }, () => rng.pick(alphabet));
}

/** Two words that share nothing would make every square the same mismatch. */
function withOverlap(left: string[], top: string[]): void {
  if (left.some((symbol) => top.includes(symbol))) return;
  top[0] = left[0]!;
}

/**
 * ...and two words that agree on every pair would make every square the same
 * match, so the lesson's second half — what a mismatch does — never runs.
 */
function withContrast(alphabet: readonly string[], left: string[], top: string[]): void {
  if (left.some((symbol) => top.some((other) => other !== symbol))) return;
  const other = alphabet.find((symbol) => symbol !== left[0]);
  if (!other) return;
  // `withOverlap` guards top[0], so the contrast goes at the far end of a word.
  if (top.length > 1) top[top.length - 1] = other;
  else left[left.length - 1] = other;
}

/** Positions, not data: the counting and cost floors carry theirs in the grid. */
function indexHeads(count: number): string[] {
  return Array.from({ length: count }, (_, index) => String(index + 1));
}

/** One staircase of right/down steps from the first square to the last. */
function monotoneRoute(rng: ArcadeRng, rows: number, cols: number): [number, number][] {
  const route: [number, number][] = [[0, 0]];
  let row = 0;
  let col = 0;
  while (row < rows || col < cols) {
    if (row === rows) col += 1;
    else if (col === cols) row += 1;
    else if (rng.int(0, 1) === 0) col += 1;
    else row += 1;
    route.push([row, col]);
  }
  return route;
}

/**
 * Blocks scattered freely can wall the floor off completely, and a counting
 * floor with no surviving route is a table of zeros: the drill becomes "0 + 0"
 * on every square and the level finishes on "0 routes run from the first square
 * to the last". par is rows*cols whatever the grid holds, so the par window
 * cannot filter such a draw out — the floor has to be built sound instead.
 *
 * So one monotone staircase is opened after the scatter (that alone guarantees
 * the last square counts at least one route), and one interior square OFF that
 * staircase is kept blocked, so the other half of the rule — a blocked square is
 * zero — is on the floor the lesson promises it on.
 */
function openGrid(rng: ArcadeRng, rows: number, cols: number): number[][] {
  const grid = Array.from({ length: rows + 1 }, () =>
    Array.from({ length: cols + 1 }, () => (rng.int(0, 9) < 2 ? 0 : 1)),
  );
  const route = monotoneRoute(rng, rows, cols);
  const onRoute = new Set(route.map(([row, col]) => `${row},${col}`));
  for (const [row, col] of route) grid[row]![col] = 1;

  const spare: [number, number][] = [];
  let blocked = false;
  for (let row = 1; row <= rows; row += 1) {
    for (let col = 1; col <= cols; col += 1) {
      if (grid[row]![col] === 0) blocked = true;
      else if (!onRoute.has(`${row},${col}`)) spare.push([row, col]);
    }
  }
  if (!blocked && spare.length > 0) {
    const [row, col] = rng.pick(spare);
    grid[row]![col] = 0;
  }
  return grid;
}

function tileGrid(rng: ArcadeRng, rows: number, cols: number): number[][] {
  const grid = Array.from({ length: rows + 1 }, () =>
    Array.from({ length: cols + 1 }, () => (rng.int(0, 9) < 7 ? 1 : 0)),
  );
  // Both halves of the rule have to be reachable inside the interior, or the
  // level drills the filled tile and never the empty one (or the reverse).
  const interior: number[] = [];
  for (let row = 1; row <= rows; row += 1) {
    for (let col = 1; col <= cols; col += 1) interior.push(grid[row]![col]!);
  }
  if (interior.every((tile) => tile === 1)) grid[rows]![cols] = 0;
  if (interior.every((tile) => tile === 0)) grid[1]![1] = 1;
  return grid;
}

function costGrid(rng: ArcadeRng, rows: number, cols: number): number[][] {
  return Array.from({ length: rows + 1 }, () =>
    Array.from({ length: cols + 1 }, () => rng.int(1, 9)),
  );
}

function objectiveFor(
  mode: WeaveMode,
  rows: number,
  cols: number,
  left: string[],
  top: string[],
): string {
  if (mode === 'paths') {
    return `Count every route across the ${rows}×${cols} floor, one square at a time.`;
  }
  if (mode === 'lcs') {
    return `Fill the table for “${left.join('')}” against “${top.join('')}” and read the shared run.`;
  }
  if (mode === 'edit') {
    return `Fill the table that turns “${left.join('')}” into “${top.join('')}”, one edit at a time.`;
  }
  if (mode === 'square') {
    return `Weave the ${rows}×${cols} tile floor and find the biggest solid block on it.`;
  }
  return `Price every square of the ${rows}×${cols} cost floor and read the cheapest run.`;
}

/** One 2-D table ladder — this problem's own weaving floor. */
export function buildWeaveArcadeLevels(spec: ProblemArcadeSpec): WeaveLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|weave`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    const mode = SLOT_MODES[index]!;
    const lettered = mode === 'lcs' || mode === 'edit';
    return pickArcadeLevel<WeaveLevel>(() => {
      const [rows, cols] = rng.pick(DIM_POOLS[index]![step]!);
      let left = indexHeads(rows);
      let top = indexHeads(cols);
      if (lettered) {
        const alphabet = rng.pick(ALPHABETS);
        left = letters(rng, alphabet, rows);
        top = letters(rng, alphabet, cols);
        withOverlap(left, top);
        withContrast(alphabet, left, top);
      }
      const grid =
        mode === 'paths'
          ? openGrid(rng, rows, cols)
          : mode === 'square'
            ? tileGrid(rng, rows, cols)
            : mode === 'minpath'
              ? costGrid(rng, rows, cols)
              : null;
      const draft: WeaveLevel = {
        id: arcadeLevelId(index),
        title,
        objective: objectiveFor(mode, rows, cols, left, top),
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        mode,
        rows,
        cols,
        top,
        left,
        ...(grid ? { grid } : {}),
        par: rows * cols,
      };
      try {
        return { ...draft, par: simulateCanonical(draft).actions };
      } catch {
        // A floor the canonical run cannot finish is not a level.
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[index]!);
  });
}
