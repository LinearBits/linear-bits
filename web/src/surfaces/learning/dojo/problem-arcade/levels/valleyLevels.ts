import {
  chunkCount,
  simulateCanonical,
  type ValleyLevel,
  type ValleyMode,
} from '@/surfaces/learning/dojo/games/histogram/engine/valley';
import { countLabel } from '@/lib/utils/plural';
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
 * Which payoff the pop pays. A plain histogram settles areas over one row, a
 * matrix settles areas row after row, and the chunk problem folds maxima. The
 * table is keyed on the problem id, with a full recipe phrase as the fallback —
 * never a bare word — so every problem lands on the loop that IS its algorithm.
 */
type ValleyFamily = 'histogram' | 'matrix' | 'chunks';

const FAMILY_BY_PLUGIN: Record<string, ValleyFamily> = {
  'prep-arrays-max-rectangle-in-histogram': 'histogram',
  'imp-70-maximal-rectangle': 'matrix',
  'prep-sorting-max-chunks-to-make-sorted-ii': 'chunks',
};

const FAMILY_BY_PHRASE: readonly [RegExp, ValleyFamily][] = [
  [/merge chunks \(pop\) keeping the largest max/, 'chunks'],
  [/histogram dp \+ monotonic stack/, 'matrix'],
  [/on drop pop top/, 'histogram'],
];

export function valleyFamilyOf(spec: ProblemArcadeSpec): ValleyFamily {
  const listed = FAMILY_BY_PLUGIN[spec.pluginId];
  if (listed) return listed;
  const haystack = `${spec.pattern} ${spec.nextMove} ${spec.title}`.toLowerCase();
  for (const [phrase, family] of FAMILY_BY_PHRASE) if (phrase.test(haystack)) return family;
  return 'histogram';
}

const MODE_OF: Record<ValleyFamily, ValleyMode> = {
  histogram: 'area',
  matrix: 'area',
  chunks: 'chunks',
};

const TITLES: Record<ValleyFamily, readonly string[]> = {
  histogram: [
    'Rising floor',
    'The first drop',
    'Twins on the floor',
    'Jagged valley',
    'The long valley',
  ],
  matrix: [
    'One row, one histogram',
    'Stack the rows',
    'Reset columns',
    'Three rows deep',
    'The whole matrix',
  ],
  chunks: ['Open chunks', 'Merge on the drop', 'Merge a run', 'Carry the max', 'Count the chunks'],
};

/**
 * What each rung teaches, rung for rung — written against the shape the rung
 * is built with below (rising / one drop / ties / jagged / long for the
 * histogram; 1, 2, 2, 3, 3 rows for the matrix; and for chunks the exact answer
 * the rung is built to have: 4 chunks of single drops / 3 / 3 with one long
 * run / 4 with a run that carries / 5 for the finale that counts them).
 */
const MECHANICS: Record<ValleyFamily, readonly string[]> = {
  histogram: [
    'A bar joins the stack while it is no shorter than the top, so the stack reads low to high and a rising row only settles when its end closes every bar still standing.',
    'A shorter newcomer pops the top: that bar settles a rectangle of its own height, as wide as the gap between the new top and the newcomer.',
    'Equal heights do not pop — a tie stacks on, and the earlier twin later settles the full width for both.',
    'Every pop settles exactly one rectangle and only the largest counts; the stack holds bars whose right edge is still unknown.',
    'Each bar is pushed once and popped once, so the whole histogram costs 2n keys however jagged it is.',
  ],
  matrix: [
    'One row of a binary matrix is a histogram: each column’s height is how many ones stand on top of each other ending at that row.',
    'Moving down a row rebuilds the heights — a one stacks on the height above it, a zero resets the column to nothing.',
    'A zero in the row drops a column to nothing, and that drop pops every taller bar on the stack before the zero can be pushed.',
    'Every row runs the same pass — push while the top is no taller, pop a taller top and settle height times width — and the best carries across rows.',
    'Rows times columns pushes and as many pops: the whole matrix costs O(m·n), one histogram pass per row.',
  ],
  chunks: [
    'Each stack entry is one chunk’s largest value; a value no smaller than the top opens a chunk of its own.',
    'A value smaller than the top cannot start a chunk: it belongs with the chunk holding that top, so the two merge.',
    'Merging pops every chunk max larger than the value, and the first one popped is the largest, so it is the max that survives.',
    'After the pops, push the carried max — not the value — so the stack keeps reading low to high.',
    'The stack’s height at the end is the answer: each entry is a chunk whose max is no greater than every value to its right.',
  ],
};

/**
 * Calibrated against the authored Valley Floor ladder (10, 12, 10, 24, 14).
 * A histogram of n bars costs exactly 2n, so its windows pin n; a matrix costs
 * 2 · rows · columns; a chunk board of n values that answers k costs n pushes
 * plus n − k pops, i.e. 2n − k. Every family's par is fixed by construction, so
 * attempt 0 always lands in its window — no `closest` fallback can ship for any
 * difficulty (a wider `spread` used to lower the chunk count, and so raise par,
 * without the window ever knowing).
 */
const PAR_WINDOWS: Record<ValleyFamily, readonly ParWindow[]> = {
  histogram: [
    { min: 8, max: 12 },
    { min: 10, max: 14 },
    { min: 12, max: 16 },
    { min: 14, max: 18 },
    { min: 16, max: 20 },
  ],
  matrix: [
    { min: 8, max: 12 },
    { min: 12, max: 16 },
    { min: 16, max: 20 },
    { min: 20, max: 24 },
    { min: 24, max: 30 },
  ],
  chunks: [
    { min: 6, max: 10 },
    { min: 7, max: 12 },
    { min: 9, max: 14 },
    { min: 10, max: 16 },
    { min: 12, max: 18 },
  ],
};

/** Matrix rungs: [rows, columns], so par = 2 · rows · columns stays ≤ 30. */
const MATRIX_SHAPES: readonly [number, number][] = [
  [1, 5],
  [2, 4],
  [2, 5],
  [3, 4],
  [3, 5],
];

function histogramValues(index: number, step: number, rng: ArcadeRng, attempt: number): number[] {
  const n = 4 + index + (step > 0 ? 1 : 0);
  const spread = 5 + step * 2;
  const draw = () => rng.int(1, spread);
  if (index === 0) {
    // Rising: no pop until the flush. Strictly rising keeps every flush width honest.
    const values = Array.from({ length: n }, draw).sort((a, b) => a - b);
    return values.map((value, i) => value + i);
  }
  if (index === 1) {
    // One drop: rise, then a single dip, then rise again. Bars start at 2 so
    // the dip below its neighbour is a real drop, never a tie at 1.
    const values = Array.from({ length: n }, () => rng.int(2, spread)).sort((a, b) => a - b);
    const dip = 1 + ((attempt + rng.int(1, n - 2)) % (n - 2));
    const out = values.map((value, i) => value + i);
    out[dip] = Math.max(1, out[dip - 1]! - rng.int(1, 3));
    return out;
  }
  if (index === 2) {
    // Twins: at least one tie stands next to itself.
    const values = Array.from({ length: n }, draw);
    const at = rng.int(0, n - 2);
    values[at + 1] = values[at]!;
    return values;
  }
  return Array.from({ length: n }, draw);
}

/**
 * The chunk rungs are built for an exact answer, not drawn flat: a uniform
 * random array over a small range collapses to one or two chunks nearly every
 * time, which made the finale titled "Count the chunks" a ten-value board whose
 * answer was 2. Each rung names the chunk count it wants and whether its merges
 * come one drop at a time or as one run that pops several.
 */
interface ChunkRung {
  /** How many chunks the finished board splits into — the level's answer. */
  chunks: number;
  /** `steps` merges one chunk per drop; `run` lets one value pop a whole run. */
  shape: 'steps' | 'run' | 'mixed';
  /** Pile the spare values into one block, so its run is long. */
  concentrate: boolean;
}

const CHUNK_RUNGS: readonly ChunkRung[] = [
  { chunks: 4, shape: 'steps', concentrate: false },
  { chunks: 3, shape: 'steps', concentrate: false },
  { chunks: 3, shape: 'run', concentrate: true },
  { chunks: 4, shape: 'run', concentrate: true },
  { chunks: 5, shape: 'mixed', concentrate: false },
];

/** How many values each chunk holds: one each, then the spares handed out. */
function chunkBlockSizes(n: number, k: number, concentrate: boolean, rng: ArcadeRng): number[] {
  const sizes = new Array<number>(k).fill(1);
  let spare = n - k;
  if (concentrate && spare > 0) {
    const at = rng.int(0, k - 1);
    const take = Math.max(1, spare - rng.int(0, 1));
    sizes[at] = sizes[at]! + take;
    spare -= take;
  }
  let cursor = rng.int(0, k - 1);
  while (spare > 0) {
    sizes[cursor % k] = sizes[cursor % k]! + 1;
    cursor += 1;
    spare -= 1;
  }
  return sizes;
}

/**
 * Chunk boards with an answer that is theirs by construction. Block j draws
 * from a value band strictly above block j − 1, so every block boundary is a
 * legal cut; inside a block the LAST value is its strict minimum, so no cut
 * inside a block is ever legal. The answer is therefore exactly the block
 * count, and the canonical pass costs 2n − k.
 */
function chunkValues(index: number, step: number, rng: ArcadeRng): number[] {
  const n = 5 + index + (step > 0 ? 1 : 0);
  const rung = CHUNK_RUNGS[index]!;
  const k = Math.min(rung.chunks, n - 1);
  const sizes = chunkBlockSizes(n, k, rung.concentrate, rng);
  const values: number[] = [];
  let base = rng.int(0, 2);
  for (const size of sizes) {
    const shape = rung.shape === 'mixed' ? (rng.int(0, 1) === 0 ? 'run' : 'steps') : rung.shape;
    if (size === 1) {
      values.push(base);
    } else if (shape === 'run') {
      // Rising, then the drop that pops the whole run into one carried max.
      for (let i = 1; i < size; i += 1) values.push(base + i);
      values.push(base);
    } else {
      // Falling: every value drops below the top, so each merges on its own.
      for (let i = size - 1; i >= 1; i -= 1) values.push(base + i);
      values.push(base);
    }
    base += size + rng.int(0, 1 + step);
  }
  return values;
}

function matrixRows(index: number, rng: ArcadeRng, attempt: number): number[][] {
  const [rows, columns] = MATRIX_SHAPES[index]!;
  const ones = 68 + ((attempt * 7) % 22);
  return Array.from({ length: rows }, () =>
    Array.from({ length: columns }, () => (rng.int(1, 100) <= ones ? 1 : 0)),
  );
}

/**
 * One nearest-smaller-stack ladder — this problem's own valley. The rungs are
 * shaped, not just sized: a histogram problem climbs from a rising row through
 * a single drop and a tie to a jagged valley; a matrix problem adds rows; the
 * chunk problem grows from lone chunks to merges that carry a max.
 */
export function buildHistogramArcadeLevels(spec: ProblemArcadeSpec): ValleyLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|valley`);
  const step = difficultyStep(spec.difficulty);
  const family = valleyFamilyOf(spec);
  const mode = MODE_OF[family];
  return TITLES[family].map((title, index) =>
    pickArcadeLevel<ValleyLevel>((attempt) => {
      let values: number[] = [];
      let grid: number[][] | undefined;
      if (family === 'matrix') grid = matrixRows(index, rng, attempt);
      else if (family === 'chunks') values = chunkValues(index, step, rng);
      else values = histogramValues(index, step, rng, attempt);

      const objective =
        family === 'matrix'
          ? grid!.length === 1
            ? `Read the single row of ${countLabel(grid![0]!.length, 'cell')} as a histogram and settle its largest rectangle.`
            : `Walk ${countLabel(grid!.length, 'row')} of ${grid![0]!.length} cells as histograms and keep the best rectangle.`
          : family === 'chunks'
            ? `Cut [${values.join(', ')}] into the most chunks that sort into place.`
            : `Settle every bar of [${values.join(', ')}] and find the largest rectangle.`;

      const draft: ValleyLevel = {
        id: arcadeLevelId(index),
        title,
        objective,
        lesson: arcadeLesson(spec, index, MECHANICS[family][index]!),
        mode,
        values,
        ...(grid ? { grid } : {}),
        par: 12,
      };
      try {
        const run = simulateCanonical(draft);
        // A chunk rung must both merge (fewer chunks than values) and leave a
        // count worth counting (never the degenerate 1 or 2 a flat draw gives);
        // a matrix rung must hold a rectangle at all. Drafts that miss their
        // name are not levels.
        const chunks = family === 'chunks' ? chunkCount(values) : 0;
        if (family === 'chunks' && (chunks < 3 || chunks >= values.length)) {
          return { ...draft, par: Number.MAX_SAFE_INTEGER };
        }
        if (family === 'matrix' && run.state.best === 0) {
          return { ...draft, par: Number.MAX_SAFE_INTEGER };
        }
        return { ...draft, par: run.actions };
      } catch {
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[family][index]!),
  );
}
