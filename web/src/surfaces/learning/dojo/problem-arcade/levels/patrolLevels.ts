import {
  PATROL_GLYPHS,
  simulateCanonical,
  type PatrolLaw,
  type PatrolLevel,
} from '@/surfaces/learning/dojo/games/matrix-walk/engine/patrol';
import {
  arcadeLesson,
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  pickArcadeLevel,
  type ParWindow,
  type ProblemArcadeSpec,
} from './arcadeSpec';

const TITLES = [
  'First rounds',
  'The first turn',
  'Rings within rings',
  'Climb and slide',
  'Night shift',
];

// One line per ladder slot, aligned with SLOT_LAWS below — the slot-1 and
// slot-2 floors are spirals, so their lessons must teach the spiral's turn.
const MECHANICS = [
  'The snake never lifts its pen: rows alternate direction, and only a wall ever turns it.',
  'A spiral turns only when it must — the tile ahead is off the floor or already stamped.',
  'Each ring the spiral closes becomes wall: the stamped trail itself forces the next turn inward.',
  'Diagonal order moves in runs that climb and slide; the edges decide where every run bounces.',
  'Whatever the law, the loop never changes: prove the next tile, step onto it, stamp it, repeat.',
];

/** Calibrated against the authored Spiral Patrol ladder (11, 11, 19, 11, 19 actions). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 8, max: 14 },
  { min: 8, max: 14 },
  { min: 12, max: 24 },
  { min: 8, max: 18 },
  { min: 15, max: 28 },
];

/** The law each ladder slot drills; the finale draws its own from the stream. */
const SLOT_LAWS: readonly (PatrolLaw | null)[] = ['snake', 'spiral', 'spiral', 'diagonal', null];

/**
 * [rows, cols] pools per ladder slot and difficulty step. par is rows*cols - 1,
 * so every pool is sized to land inside that slot's PAR_WINDOW by construction.
 * A patrol floor's gameplay is exactly (law, rows, cols) — the glyphs are
 * flavor — so each pool carries enough distinct shapes that same-difficulty
 * problems draw distinguishable boards, and the authored ladder's own floors
 * (snake 3×4, spiral 3×4, spiral 4×5, diagonal 3×4, diagonal 4×5) are excluded
 * so no problem's rung duplicates a catalog level.
 */
const DIM_POOLS: readonly (readonly (readonly (readonly [number, number])[])[])[] = [
  [
    [
      [3, 3],
      [2, 5],
      [5, 2],
      [4, 3],
    ],
    [
      [4, 3],
      [2, 6],
      [6, 2],
      [3, 5],
      [5, 3],
    ],
    [
      [3, 5],
      [5, 3],
      [2, 7],
      [7, 2],
      [4, 3],
    ],
  ],
  [
    [
      [3, 3],
      [4, 3],
      [2, 5],
      [5, 2],
    ],
    [
      [4, 3],
      [3, 5],
      [5, 3],
      [2, 6],
    ],
    [
      [3, 5],
      [5, 3],
      [4, 3],
      [2, 7],
    ],
  ],
  [
    [
      [4, 4],
      [3, 5],
      [5, 3],
      [3, 6],
    ],
    [
      [5, 4],
      [4, 4],
      [3, 6],
      [6, 3],
      [3, 7],
    ],
    [
      [4, 6],
      [5, 5],
      [5, 4],
      [6, 4],
      [7, 3],
    ],
  ],
  [
    [
      [3, 3],
      [4, 3],
      [2, 6],
      [5, 3],
    ],
    [
      [4, 3],
      [4, 4],
      [3, 5],
      [5, 3],
    ],
    [
      [3, 5],
      [4, 4],
      [6, 3],
      [3, 6],
    ],
  ],
  [
    [
      [4, 4],
      [5, 4],
      [3, 6],
      [6, 3],
    ],
    [
      [5, 4],
      [5, 5],
      [6, 4],
      [3, 7],
    ],
    [
      [4, 6],
      [5, 5],
      [4, 7],
      [7, 4],
    ],
  ],
];

/** One matrix-walk ladder — this problem's own night floors. */
export function buildPatrolArcadeLevels(spec: ProblemArcadeSpec): PatrolLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|patrol`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    return pickArcadeLevel<PatrolLevel>(() => {
      const law = SLOT_LAWS[index] ?? rng.pick(['spiral', 'diagonal'] as const);
      const [rows, cols] = rng.pick(DIM_POOLS[index]![step]!);
      const cells = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => rng.pick(PATROL_GLYPHS)),
      );
      const draft: PatrolLevel = {
        id: arcadeLevelId(index),
        title,
        objective: `Stamp every tile of the ${rows}×${cols} floor in ${law} order.`,
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        rows,
        cols,
        law,
        cells,
        par: rows * cols - 1,
      };
      try {
        return { ...draft, par: simulateCanonical(draft).actions };
      } catch {
        // A floor the canonical walk cannot finish is not a level.
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[index]!);
  });
}
