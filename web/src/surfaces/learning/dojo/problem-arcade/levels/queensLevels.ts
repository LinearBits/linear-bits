import {
  activeRow,
  createState,
  isComplete,
  placeQueen,
  safeColumns,
  undoQueen,
  type Cell,
  type QueensLevel,
} from '@/surfaces/learning/dojo/games/backtrack/engine/queens';
import {
  arcadeLesson,
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  pickArcadeLevel,
  type ParWindow,
  type ProblemArcadeSpec,
} from './arcadeSpec';

const TITLES = ['Open court', 'Wider court', 'Crowded court', 'Cursed court', 'Boss court'];

const MECHANICS = [
  'A queen strikes along her row, column, and both diagonals — one choice per row.',
  'Every row is a choice point; a later row running out of room is the signal to undo.',
  'Dead ends multiply with the board — the earlier you admit one, the less work you throw away.',
  'A blocked square prunes the tree before you ever walk into it.',
  'Try, fail, undo, try the next column: that loop is the whole algorithm.',
];

/** Calibrated against the authored Queens Court ladder (6, 7, 12, 14, 16 actions). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 4, max: 8 },
  { min: 5, max: 12 },
  { min: 7, max: 18 },
  { min: 8, max: 24 },
  { min: 10, max: 30 },
];

/**
 * The textbook depth-first run: take the first safe column in the active row,
 * and undo one row on a dead end. Placements plus undos ARE the level's par,
 * so a clean backtracking run scores three stars.
 */
export function canonicalQueensActions(level: QueensLevel): number | null {
  let state = createState(level);
  let actions = 0;
  const nextColumn: number[] = Array.from({ length: level.n }, () => 0);
  for (let guard = 0; guard < 4000; guard += 1) {
    if (isComplete(state)) return actions;
    const row = activeRow(state);
    if (row === null) return actions;
    const column = safeColumns(state.queens, row, level.n, level.blocked).find(
      (candidate) => candidate >= nextColumn[row]!,
    );
    if (column === undefined) {
      const undone = undoQueen(state);
      if (!undone.ok) return null;
      nextColumn[row] = 0;
      nextColumn[undone.removed[0]] = undone.removed[1] + 1;
      state = undone.state;
      actions += 1;
      continue;
    }
    const placed = placeQueen(state, column);
    if (!placed.ok) return null;
    state = placed.state;
    nextColumn[row] = column;
    actions += 1;
  }
  return null;
}

/** One N-Queens ladder — board sizes and cursed squares picked for this problem. */
export function buildQueensArcadeLevels(spec: ProblemArcadeSpec): QueensLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|queens`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    const wantsBlocked = index >= 3;
    return pickArcadeLevel<QueensLevel>((attempt) => {
      // A cursed square on a big board can explode the search into hundreds of
      // actions, so later attempts fall back to a smaller court.
      const shrink = attempt < 8 ? 0 : attempt < 16 ? 1 : 2;
      const n = Math.max(
        4,
        Math.min(8, 4 + Math.floor(index / 2) + step + (index === 4 ? 1 : 0) - shrink),
      );
      const blocked: Cell[] = wantsBlocked ? [[rng.int(0, n - 1), rng.int(0, n - 1)] as Cell] : [];
      const draft: QueensLevel = {
        id: arcadeLevelId(index),
        title,
        objective: blocked.length
          ? `Place ${n} queens at peace around the cursed square.`
          : `Place ${n} queens so none attack each other.`,
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        n,
        par: n,
        ...(blocked.length ? { blocked } : {}),
      };
      const par = canonicalQueensActions(draft);
      // An unsolvable court scores as infinitely far from the window, so the
      // picker keeps looking and only ever returns a solvable one.
      return par === null || par === 0
        ? { ...draft, par: Number.MAX_SAFE_INTEGER }
        : { ...draft, par };
    }, PAR_WINDOWS[index]!);
  });
}
