import {
  effectiveRotation,
  simulateCanonical,
  type FlipLevel,
  type FlipMode,
} from '@/surfaces/learning/dojo/games/reversal/engine/flip';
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

/** What the tiles of a reversal level hold. */
type FlipFlavor = 'numbers' | 'bytes';

interface FlipTrack {
  mode: FlipMode;
  flavor: FlipFlavor;
}

/**
 * Which loop each problem actually runs. Keyed on the problem id, never on a
 * word of its pattern: "reverse" alone would put the rotation and the words
 * problems on a single-segment board that is not their algorithm.
 */
const TRACKS: Record<string, FlipTrack> = {
  'prep-arrays-reverse-array': { mode: 'reverse', flavor: 'numbers' },
  'prep-streams-io-reverse-content-of-file-in-place': { mode: 'reverse', flavor: 'bytes' },
  'prep-arrays-rotate-array': { mode: 'rotate', flavor: 'numbers' },
  'prep-strings-reverse-words': { mode: 'words', flavor: 'bytes' },
};

const DEFAULT_TRACK: FlipTrack = { mode: 'reverse', flavor: 'numbers' };

interface Rung {
  title: string;
  mechanic: string;
  window: ParWindow;
}

/**
 * One ladder per mode; every rung's MECHANIC is written against the board that
 * rung builds, and its window against the closed-form par of that board.
 * Calibrated against the authored Mirror Swap ladder (5, 7, 15, 19, 22 actions).
 */
const RUNGS: Record<FlipMode, readonly Rung[]> = {
  reverse: [
    {
      title: 'Mirror the row',
      mechanic:
        'Reversing in place is one loop: swap the tiles under i and j, step i up and j down, stop when they meet or cross.',
      window: { min: 3, max: 6 },
    },
    {
      title: 'The middle stays',
      mechanic:
        'On an odd length the markers land on one tile; it is its own mirror, so the i < j guard leaves it untouched.',
      window: { min: 6, max: 8 },
    },
    {
      title: 'Ends first, always',
      mechanic:
        'The loop never reads a value: the first tile goes last and the last goes first, whatever they hold.',
      window: { min: 8, max: 10 },
    },
    {
      title: 'Half as many swaps',
      mechanic:
        'Every swap settles two tiles at once, so n tiles cost floor(n/2) swaps and no extra array.',
      window: { min: 10, max: 12 },
    },
    {
      title: 'The whole row',
      mechanic:
        'One pass, O(n) time, and the swap loop itself holds nothing but the two markers: they close in on the middle and nothing outside them is ever revisited.',
      window: { min: 12, max: 14 },
    },
  ],
  rotate: [
    {
      title: 'Rotate by one',
      mechanic:
        'Rotating right by k is three reversals: the whole row, then the first k tiles, then the rest. A one-tile segment has nothing to swap — seal it.',
      window: { min: 7, max: 12 },
    },
    {
      title: 'Three reversals',
      mechanic:
        'Mirroring the whole row drops the tail at the front, backwards; mirroring each piece on its own turns it the right way round.',
      window: { min: 12, max: 14 },
    },
    {
      title: 'Un-reverse the pieces',
      mechanic:
        'The cut sits at k: reverse(0, k-1) fixes the piece that came from the tail, reverse(k, n-1) fixes the piece that came from the head.',
      window: { min: 15, max: 17 },
    },
    {
      title: 'Big k, small tail',
      mechanic:
        'A k past the halfway line just makes the first piece the long one — the two pieces still add up to one more pass over the row, so rotation stays O(n).',
      window: { min: 17, max: 20 },
    },
    {
      title: 'k wraps around',
      mechanic:
        'Rotating by n is the identity, so reduce k %= n before cutting: the segments split at the reduced k, never at the number you were handed.',
      window: { min: 21, max: 25 },
    },
  ],
  words: [
    {
      title: 'Two words swap places',
      mechanic:
        'The first mirror puts the last word first, spelled backwards; a mirror over each word span spells it forwards again.',
      window: { min: 10, max: 14 },
    },
    {
      title: 'A one-letter word',
      mechanic:
        'A word span of one tile is already its own reverse: the markers start together, so it costs one seal and no swap.',
      window: { min: 14, max: 17 },
    },
    {
      title: 'Three words in order',
      mechanic:
        'The word spans are read off the mirrored string, so a word that started at the front is found at the back. This board skips the trim step: it holds single spaces only.',
      window: { min: 18, max: 20 },
    },
    {
      title: 'Longer words',
      mechanic:
        'A longer word is a longer span, not another segment: the ladder is always one mirror for the whole row plus one for each word.',
      window: { min: 21, max: 23 },
    },
    {
      title: 'Four words',
      mechanic:
        'Whole string once, every word once: two passes over n tiles, two tiles per swap — at most n swaps, still in place and still O(n) with no second buffer.',
      window: { min: 24, max: 27 },
    },
  ],
};

/** The words a reverse-words board is built from, by length. */
const WORDS: Record<number, readonly string[]> = {
  1: ['a', 'i'],
  2: ['go', 'up', 'on', 'my', 'we', 'it', 'no', 'so', 'be', 'do'],
  3: ['sky', 'sun', 'cat', 'dog', 'red', 'big', 'run', 'map', 'key', 'fox', 'jam', 'ink'],
  4: ['blue', 'code', 'flip', 'moon', 'star', 'tree', 'wind', 'rock', 'leaf', 'sand'],
};

const BYTES = 'abcdefghijklmnopqrstuvwxyz0123456789'.split('');

function tilesOf(flavor: FlipFlavor, count: number, rng: ArcadeRng): string[] {
  if (flavor === 'bytes') return Array.from({ length: count }, () => rng.pick(BYTES));
  return Array.from({ length: count }, () => String(rng.int(1, 40)));
}

/**
 * How many tiles a rung's board grows by: one step per difficulty, plus a
 * one-tile wiggle so successive attempts draw a different board. Kept as a
 * magnitude — a parity would make Hard and Easy the same ladder.
 */
function sizeBump(step: number, attempt: number): number {
  return (attempt % 2) + step;
}

/** Tile counts per reversal rung: even, odd, then growing with the problem's difficulty. */
function reverseCount(index: number, step: number, attempt: number): number {
  const base = [4, 7, 8, 10, 12][index]!;
  // The first two rungs teach even against odd, so they grow two at a time and
  // keep the parity their lesson is about.
  const bump = index <= 1 ? 2 * step : sizeBump(step, attempt);
  return Math.min(14, base + bump);
}

interface RotateShape {
  n: number;
  rotateBy: number;
}

function rotateShape(index: number, step: number, attempt: number, rng: ArcadeRng): RotateShape {
  const wiggle = sizeBump(step, attempt);
  if (index === 0) return { n: 4 + wiggle, rotateBy: 1 };
  if (index === 1) return { n: 6, rotateBy: 2 + wiggle };
  if (index === 2) {
    const n = 7 + wiggle;
    return { n, rotateBy: 3 };
  }
  if (index === 3) {
    const n = 8 + wiggle;
    // Past the halfway line: the first piece is the long one.
    return { n, rotateBy: rng.int(Math.floor(n / 2) + 1, n - 2) };
  }
  const n = 10 + wiggle;
  const k = rng.int(3, 4);
  // Handed as k + n·m with m ≥ 1, so the recipe's k %= n is a real step.
  return { n, rotateBy: k + n * rng.int(1, 2) };
}

/**
 * Every rung holds at least two words. A one-word board would be a no-op level:
 * reversing the whole row and then reversing its single span is the identity,
 * so the goal row would equal the starting row before a key is pressed.
 */
function wordLengths(index: number, step: number, attempt: number, rng: ArcadeRng): number[] {
  // The word pool tops out at four letters, so the bump stops at two.
  const wiggle = Math.min(2, sizeBump(step, attempt));
  if (index === 0) return [2, 2 + wiggle];
  if (index === 1) return rng.shuffle([1, 2, 2 + wiggle]);
  if (index === 2) return rng.shuffle([2, 2 + wiggle, 3]);
  if (index === 3) return rng.shuffle([2 + wiggle, 3, 4]);
  return [2, 2 + wiggle, 3, 2];
}

function wordTiles(lengths: readonly number[], rng: ArcadeRng): string[] {
  const used = new Set<string>();
  const words = lengths.map((length) => {
    const pool = WORDS[length]!.filter((word) => !used.has(word));
    const word = rng.pick(pool.length > 0 ? pool : WORDS[length]!);
    used.add(word);
    return word;
  });
  return words.join(' ').split('');
}

function objectiveFor(level: FlipLevel, flavor: FlipFlavor): string {
  const n = level.tiles.length;
  if (level.mode === 'reverse') {
    return flavor === 'bytes'
      ? `Reverse the file's ${countLabel(n, 'byte')} in place: swap ends toward the centre until the markers meet or cross — this row is the slice ReadFile handed you.`
      : `Reverse ${countLabel(n, 'tile')} in place: swap under the markers, close in, seal when they meet or cross.`;
  }
  if (level.mode === 'rotate') {
    const raw = level.rotateBy ?? 0;
    const k = effectiveRotation(level);
    return raw === k
      ? `Rotate ${countLabel(n, 'tile')} right by ${k}: reverse all, then reverse the first ${k} and the last ${n - k}.`
      : `Rotate ${countLabel(n, 'tile')} right by ${raw} — that is ${raw} % ${n} = ${k} — with three reversals.`;
  }
  const words = level.tiles.join('').split(' ').length;
  return `Reverse the whole string, then reverse ${countLabel(words, 'word span')} back into readable order.`;
}

/**
 * One in-place reversal ladder — this problem's own row. The par of a board is
 * closed-form (2·floor(len/2) + 1 per segment), so the window does the sizing
 * and the canonical run only confirms it.
 */
export function buildFlipArcadeLevels(spec: ProblemArcadeSpec): FlipLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|flip`);
  const step = difficultyStep(spec.difficulty);
  const track = TRACKS[spec.pluginId] ?? DEFAULT_TRACK;
  const rungs = RUNGS[track.mode];

  return rungs.map((rung, index) =>
    pickArcadeLevel<FlipLevel>(
      (attempt) => {
        let tiles: string[];
        let rotateBy: number | undefined;
        if (track.mode === 'reverse') {
          tiles = tilesOf(track.flavor, reverseCount(index, step, attempt), rng);
        } else if (track.mode === 'rotate') {
          const shape = rotateShape(index, step, attempt, rng);
          tiles = tilesOf(track.flavor, shape.n, rng);
          rotateBy = shape.rotateBy;
        } else {
          tiles = wordTiles(wordLengths(index, step, attempt, rng), rng);
        }

        const draft: FlipLevel = {
          id: arcadeLevelId(index),
          title: rung.title,
          objective: '',
          lesson: arcadeLesson(spec, index, rung.mechanic),
          mode: track.mode,
          noun: track.mode === 'words' ? 'character' : track.flavor === 'bytes' ? 'byte' : 'value',
          tiles,
          ...(rotateBy !== undefined ? { rotateBy } : {}),
          par: 3,
        };
        draft.objective = objectiveFor(draft, track.flavor);
        // A rotation that reduces to zero is the identity — the engine drops its
        // empty piece, leaving two whole-row mirrors that cancel: not a level.
        if (track.mode === 'rotate' && effectiveRotation(draft) === 0) {
          return { ...draft, par: Number.MAX_SAFE_INTEGER };
        }
        try {
          return { ...draft, par: simulateCanonical(draft).actions };
        } catch {
          return { ...draft, par: Number.MAX_SAFE_INTEGER };
        }
      },
      // A harder problem plays a bigger board, so its window ends higher than
      // the Easy ladder the rung was calibrated on.
      { min: rung.window.min, max: rung.window.max + 2 * step },
    ),
  );
}
