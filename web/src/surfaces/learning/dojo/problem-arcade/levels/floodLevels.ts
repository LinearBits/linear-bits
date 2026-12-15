import {
  parseGrid,
  referenceDistances,
  simulateOptimal,
  type FloodLevel,
} from '@/surfaces/learning/dojo/games/bfs-flood/engine/flood';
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

const TITLES = ['Down the hall', 'Around the wall', 'Open floor', 'The maze', 'Boss flood'];

const MECHANICS = [
  'The frontier expands in distance order, so the first time a cell is seen is by a shortest path.',
  'A wall only removes candidates — the layer order of everything reachable is unchanged.',
  'Mark on enqueue, never on expand, or the same cell joins the frontier twice.',
  'Every cell enters the queue at most once, which is why the sweep is linear in the grid.',
  'The star is discovered at its true distance, not the first route that happens to reach it.',
];

/** Calibrated against the authored Flood Gate ladder (7, 13, 12, 12, 16 expansions). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 5, max: 10 },
  { min: 8, max: 14 },
  { min: 9, max: 16 },
  { min: 10, max: 18 },
  { min: 12, max: 22 },
];

interface Cell {
  r: number;
  c: number;
}

function buildGrid(
  rng: ArcadeRng,
  rows: number,
  cols: number,
  wallChance: number,
): string[] | null {
  const cells: string[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => (rng.int(0, 99) < wallChance ? '#' : '.')),
  );
  const source: Cell = { r: rng.int(0, rows - 1), c: rng.int(0, cols - 1) };
  cells[source.r]![source.c] = 'S';
  const grid = cells.map((row) => row.join(''));
  const distances = referenceDistances(parseGrid(grid));
  const reachable: Cell[] = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (cells[r]![c] === '.' && distances[r]![c]! > 0) reachable.push({ r, c });
    }
  }
  // A star one step from the source ends the level in a single action, so keep
  // the goal in the far half of what the flood can actually reach.
  const far = Math.max(...reachable.map((cell) => distances[cell.r]![cell.c]!), 0);
  const goals = reachable.filter((cell) => distances[cell.r]![cell.c]! >= Math.max(2, far * 0.6));
  const goal = goals[rng.int(0, Math.max(0, goals.length - 1))];
  if (!goal) return null;
  cells[goal.r]![goal.c] = '*';
  return cells.map((row) => row.join(''));
}

/** One breadth-first flood ladder, on grids carved for this problem alone. */
export function buildFloodArcadeLevels(spec: ProblemArcadeSpec): FloodLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|flood`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    const wallChance = index === 2 ? 10 : 18 + index * 4;
    return pickArcadeLevel<FloodLevel>((attempt) => {
      // Later attempts shrink the board: the fastest way out of an over-long par.
      const shrink = attempt < 8 ? 0 : attempt < 16 ? 1 : 2;
      const rows = Math.max(3, Math.min(7, 4 + Math.floor(index / 2) + step - shrink));
      const cols = Math.max(4, Math.min(7, 5 + Math.floor((index + 1) / 2) + step - shrink));
      const grid = buildGrid(rng, rows, cols, wallChance) ?? ['S....', '..#..', '....*'];
      const draft: FloodLevel = {
        id: arcadeLevelId(index),
        title,
        objective: 'Expand the frontier in order until the star is discovered.',
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        grid,
        par: rows * cols,
      };
      return { ...draft, par: simulateOptimal(draft).expansions };
    }, PAR_WINDOWS[index]!);
  });
}
