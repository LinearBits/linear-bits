import {
  isSortedValues,
  simulateCanonical,
  type RippleLevel,
  type RippleMode,
} from '@/surfaces/learning/dojo/games/elementary-sorts/engine/ripple';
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
 * Which elementary sort a problem IS. Keyed on the problem first, then on the
 * full name of its pattern — a problem lands on the sort its recipe runs, never
 * on whichever mode was handy.
 */
const MODE_BY_PROBLEM: Readonly<Record<string, RippleMode>> = {
  'bubble-sort': 'bubble',
  'insertion-sort': 'insertion',
  'selection-sort': 'selection',
};

const MODE_BY_PATTERN: readonly (readonly [string, RippleMode])[] = [
  ['adjacent-swap sorting', 'bubble'],
  ['insertion sort', 'insertion'],
  ['selection sort', 'selection'],
];

export function rippleModeFor(spec: ProblemArcadeSpec): RippleMode {
  const byProblem = MODE_BY_PROBLEM[spec.pluginId];
  if (byProblem) return byProblem;
  const pattern = spec.pattern.toLowerCase();
  for (const [phrase, mode] of MODE_BY_PATTERN) if (pattern.includes(phrase)) return mode;
  return 'bubble';
}

const TITLES: Readonly<Record<RippleMode, readonly string[]>> = {
  bubble: ['First ripple', 'Pass after pass', 'Early exit', 'The long float', 'Whole strip'],
  insertion: [
    'Carry the key',
    'Deeper carries',
    'Almost in order',
    'Every key home',
    'Whole strip',
  ],
  selection: [
    'Hunt the minimum',
    'Round by round',
    'No shortcut',
    'One swap a round',
    'Whole strip',
  ],
};

/** Rung for rung against the boards below: every line is true of that rung's sort. */
const MECHANICS: Readonly<Record<RippleMode, readonly string[]>> = {
  bubble: [
    'Bubble sort judges adjacent pairs: an inverted pair is swapped, an ordered one is walked past.',
    'Each pass floats the largest unsorted tile to the sealed suffix, so the suffix grows by one per pass.',
    'A pass with zero swaps has proved the strip sorted — seal it all at once, that is the early exit.',
    'Every swap undoes exactly one inversion, so the swap count equals the inversions the strip began with.',
    'n tiles cost up to n−1 passes of shrinking comparisons — the n² of bubble sort, cut short only by a clean pass.',
  ],
  insertion: [
    'Insertion sort takes the next key and carries it left: one shift is one adjacent swap with a larger neighbour.',
    'The key stops at the first left neighbour that is not larger — everything to its left is sorted, though a later key can still shift it right.',
    'A key that is already larger than its neighbour costs one comparison and no shift: nearly sorted input runs in about 2n actions.',
    'Every shift undoes exactly one inversion, so the shift count equals the inversions the strip began with.',
    'The sorted prefix grows by one key per round; deep carries are what make the worst case n².',
  ],
  selection: [
    'Selection sort scans the unsorted suffix keeping a running minimum, and swaps nothing until the scan is over.',
    'Each round ends with at most one swap: the minimum lands on the first unsorted slot and the prefix grows by one.',
    'The scan cannot stop early — even a nearly sorted suffix is walked to the end, so the comparison count never changes.',
    'Only a strictly smaller tile replaces the running minimum, so equal minima keep the first one found.',
    'n tiles cost n−1 rounds of shrinking scans: the same n² comparisons on every input, with at most n−1 swaps.',
  ],
};

/**
 * Calibrated against the authored Ripple Row ladder (9, 11, 15 actions on its
 * bubble and insertion rungs). Selection has no table: its cost is a pure
 * function of the strip size, so its window is computed below from the size the
 * rung actually draws — a tabulated point window goes unsatisfiable the moment
 * difficultyStep widens a rung.
 */
const PAR_WINDOWS: Readonly<Record<'bubble' | 'insertion', readonly ParWindow[]>> = {
  bubble: [
    { min: 6, max: 11 },
    { min: 10, max: 16 },
    { min: 8, max: 16 },
    { min: 14, max: 22 },
    { min: 18, max: 30 },
  ],
  insertion: [
    { min: 7, max: 11 },
    { min: 10, max: 18 },
    { min: 8, max: 14 },
    { min: 14, max: 24 },
    { min: 18, max: 30 },
  ],
};

/**
 * Selection sort always makes every comparison the size dictates — n(n−1)/2 —
 * plus one place per round, n−1 of them: n(n+1)/2 − 1 actions on every input.
 */
function selectionPar(size: number): number {
  return (size * (size + 1)) / 2 - 1;
}

function parWindowFor(mode: RippleMode, index: number, size: number): ParWindow {
  if (mode !== 'selection') return PAR_WINDOWS[mode][index]!;
  const exact = selectionPar(size);
  return { min: exact, max: exact };
}

/** Tiles per rung; the difficulty step widens the later rungs. */
const SIZES = [4, 5, 5, 6, 7];

/**
 * Distinct tiles, so every comparison has a verdict worth making; rung 4 folds
 * one value in twice, because ties are where stability is taught.
 */
function drawStrip(rng: ArcadeRng, size: number, spread: number, twin: boolean): number[] {
  const pool = rng.shuffle(Array.from({ length: spread }, (_, index) => index + 1)).slice(0, size);
  if (twin && size > 2) pool[size - 1] = pool[rng.int(0, size - 2)]!;
  return pool;
}

/** A sorted strip with `nudges` adjacent pairs knocked out of order. */
function nearlySorted(rng: ArcadeRng, size: number, spread: number, nudges: number): number[] {
  const strip = drawStrip(rng, size, spread, false).sort((a, b) => a - b);
  for (let count = 0; count < nudges; count += 1) {
    const at = rng.int(0, size - 2);
    if (strip[at]! !== strip[at + 1]!) {
      [strip[at], strip[at + 1]] = [strip[at + 1]!, strip[at]!];
    }
  }
  return strip;
}

/** A strip that is scrambled enough that no pass or key is trivial. */
function scrambled(rng: ArcadeRng, size: number, spread: number, twin: boolean): number[] {
  let strip = rng.shuffle(drawStrip(rng, size, spread, twin));
  for (let retry = 0; retry < 6 && isSortedValues(strip); retry += 1) {
    strip = rng.shuffle(drawStrip(rng, size, spread, twin));
  }
  return strip;
}

function objectiveFor(mode: RippleMode, size: number, index: number): string {
  const tiles = countLabel(size, 'tile');
  if (mode === 'bubble') {
    return index === 2
      ? `Bubble sort ${tiles}, and let a zero-swap pass seal the strip early.`
      : `Bubble sort ${tiles}: judge each adjacent pair, seal each pass.`;
  }
  if (mode === 'insertion') {
    return index === 2
      ? `Insertion sort ${tiles} that are nearly in order — most keys place at once.`
      : `Insertion sort ${tiles}: take a key, shift it past larger tiles, place it.`;
  }
  return index === 2
    ? `Selection sort ${tiles} that are nearly in order — the scan still runs to the end.`
    : `Selection sort ${tiles}: scan the suffix for its minimum, then place it.`;
}

/**
 * One elementary-sort ladder — this problem's own strip, sorted by the sort the
 * problem IS. Rung 3 is the near-sorted rung in every mode: bubble takes its
 * early exit, insertion its best case, selection proves it has neither.
 */
export function buildElementarySortsArcadeLevels(spec: ProblemArcadeSpec): RippleLevel[] {
  const mode = rippleModeFor(spec);
  const rng = arcadeRng(`${spec.pluginId}|ripple`);
  const step = difficultyStep(spec.difficulty);
  return TITLES[mode].map((title, index) => {
    const size = Math.min(7, SIZES[index]! + (index >= 3 ? step : 0));
    const spread = 12 + step * 4;
    return pickArcadeLevel<RippleLevel>(
      (attempt) => {
        const values =
          index === 2
            ? nearlySorted(rng, size, spread, 1 + (attempt % 2))
            : scrambled(rng, size, spread, index === 3);
        const draft: RippleLevel = {
          id: arcadeLevelId(index),
          title,
          objective: objectiveFor(mode, size, index),
          lesson: arcadeLesson(spec, index, MECHANICS[mode][index]!),
          mode,
          values,
          par: 3,
        };
        try {
          const run = simulateCanonical(draft);
          return { ...draft, par: Math.max(3, run.actions) };
        } catch {
          return { ...draft, par: Number.MAX_SAFE_INTEGER };
        }
      },
      parWindowFor(mode, index, size),
    );
  });
}
