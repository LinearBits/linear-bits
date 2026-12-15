import {
  keeperCount,
  simulateCanonical,
  type CompactLevel,
  type CompactMode,
} from '@/surfaces/learning/dojo/games/read-write/engine/compact';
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
 * Which loop each problem actually runs. Keyed on the problem id, never on a
 * word of its pattern: both problems are "two pointers", but only one of them
 * zero-fills a tail and only the other compares a slot with the one before it.
 */
const TRACKS: Record<string, CompactMode> = {
  'prep-arrays-move-all-zeros-to-end': 'zeros',
  'prep-arrays-remove-duplicates-in-place': 'dedupe',
};

const DEFAULT_MODE: CompactMode = 'zeros';

interface Rung {
  title: string;
  mechanic: string;
  window: ParWindow;
}

/**
 * One ladder per mode; every rung's MECHANIC is written against the board that
 * rung builds, and its window against the closed-form par of that board
 * (n + zeros for move zeroes, n for remove duplicates). Calibrated against the
 * authored Write Head ladder (6, 8, 7, 9, 14 actions).
 */
const RUNGS: Record<CompactMode, readonly Rung[]> = {
  zeros: [
    {
      title: 'One zero in the middle',
      mechanic:
        'One zero sits mid-row: r skips it and w stays put, so every keeper after it is copied one slot to the left, and the fill writes a single zero at the end.',
      window: { min: 6, max: 8 },
    },
    {
      title: 'Zeros up front',
      mechanic:
        'The row opens with zeros, so r runs ahead while w waits at slot 0 — the first keeper travels the furthest, all the way down to the front.',
      window: { min: 8, max: 11 },
    },
    {
      title: 'A run of zeros',
      mechanic:
        'Three zeros stand together: r skips the whole run in three reads while w stays put, and every keeper after the run moves three slots left.',
      window: { min: 10, max: 13 },
    },
    {
      title: 'Already at the end',
      mechanic:
        'The zeros already sit at the end, so every keep is a self-copy with w and r together — but the scan still reads each zero, and the fill still rewrites each one.',
      window: { min: 11, max: 14 },
    },
    {
      title: 'Negatives keep too',
      mechanic:
        'A longer row mixes zeros with negatives. The test is v ≠ 0, not v > 0: a negative is a keeper like any other non-zero, and the non-zeros keep their order.',
      window: { min: 13, max: 17 },
    },
  ],
  dedupe: [
    {
      title: 'One repeat',
      mechanic:
        'One value appears twice in a row: the second copy equals nums[r − 1], so it is skipped, and every value after it is copied one slot to the left.',
      window: { min: 5, max: 7 },
    },
    {
      title: 'A run of repeats',
      mechanic:
        'A run of three or more equal values: only its first copy differs from the slot before it, so it is kept and every other copy in the run is skipped.',
      window: { min: 6, max: 8 },
    },
    {
      title: 'Nothing repeats',
      mechanic:
        'Every value is distinct, so every read is a keep: w and r travel together and each write is a self-copy, and k ends equal to n.',
      window: { min: 7, max: 9 },
    },
    {
      title: 'All the same',
      mechanic:
        'Every slot holds the same value: slot 0 is kept before the scan, every read after it is a repeat to skip, and the answer is k = 1.',
      window: { min: 8, max: 10 },
    },
    {
      title: 'Several runs',
      mechanic:
        'A longer sorted row with negatives and several runs: each run keeps its first copy only, and the slots past k keep whatever they held — they do not matter.',
      window: { min: 10, max: 13 },
    },
  ],
};

/** A one-digit non-zero value; the last rung of move zeroes also draws negatives. */
function nonZero(rng: ArcadeRng, negatives: boolean): number {
  const value = rng.int(1, 9);
  return negatives && rng.int(0, 2) === 0 ? -value : value;
}

/**
 * Row lengths per rung: one step per difficulty, plus a one-slot wiggle so
 * successive attempts draw a different board.
 */
function rowLength(base: number, step: number, attempt: number): number {
  return base + step + (attempt % 2);
}

function zerosRow(index: number, step: number, attempt: number, rng: ArcadeRng): number[] {
  const draw = (count: number, negatives = false) =>
    Array.from({ length: count }, () => nonZero(rng, negatives));
  if (index === 0) {
    const n = rowLength(5, step, attempt);
    const row = draw(n);
    // Strictly inside the row, so a keeper sits on both sides of it.
    row[rng.int(1, n - 2)] = 0;
    return row;
  }
  if (index === 1) {
    const zeros = rng.int(2, 3);
    return [...Array<number>(zeros).fill(0), ...draw(rowLength(5, step, attempt))];
  }
  if (index === 2) {
    const n = rowLength(7, step, attempt);
    const row = draw(n);
    // One run of three, with at least one keeper before and after it.
    const at = rng.int(1, n - 4);
    row.fill(0, at, at + 3);
    return row;
  }
  if (index === 3) {
    const keepers = rowLength(7, step, attempt);
    return [...draw(keepers), ...Array<number>(rng.int(2, 3)).fill(0)];
  }
  const n = rowLength(10, step, attempt);
  const zeros = rng.int(3, 4);
  for (let tries = 0; tries < 50; tries += 1) {
    const row = draw(n, true);
    for (const at of rng.shuffle(row.map((_, slot) => slot)).slice(0, zeros)) row[at] = 0;
    const negatives = row.filter((value) => value < 0).length;
    // Mixed: zeros scattered with keepers after them, and real negatives.
    const lastZero = row.lastIndexOf(0);
    const tail = row.slice(lastZero + 1);
    if (negatives >= 2 && row.indexOf(0) < n - zeros && tail.length < n - zeros) return row;
  }
  return draw(n, true);
}

/** Strictly increasing values, so every equal pair on a board is one we placed. */
function distinctRun(count: number, rng: ArcadeRng, from: number): number[] {
  const out: number[] = [];
  let value = from;
  for (let index = 0; index < count; index += 1) {
    out.push(value);
    value += rng.int(1, 3);
  }
  return out;
}

/** Spread each distinct value over its copies, in order. */
function withCopies(values: readonly number[], copies: readonly number[]): number[] {
  return values.flatMap((value, index) => Array<number>(copies[index] ?? 1).fill(value));
}

function dedupeRow(index: number, step: number, attempt: number, rng: ArcadeRng): number[] {
  if (index === 0) {
    const n = rowLength(5, step, attempt);
    const distinct = distinctRun(n - 1, rng, rng.int(0, 4));
    const copies = distinct.map(() => 1);
    // Never on the last value, so something after the pair is copied left.
    copies[rng.int(0, n - 3)] = 2;
    return withCopies(distinct, copies);
  }
  if (index === 1) {
    const n = rowLength(6, step, attempt);
    const run = 3 + (attempt % 2);
    const distinct = distinctRun(n - run + 1, rng, rng.int(0, 4));
    const copies = distinct.map(() => 1);
    // Not on slot 0, so the run is kept by a real comparison, not the free first slot.
    copies[rng.int(1, distinct.length - 1)] = run;
    return withCopies(distinct, copies);
  }
  if (index === 2) {
    return distinctRun(rowLength(7, step, attempt), rng, rng.int(0, 6));
  }
  if (index === 3) {
    return Array<number>(rowLength(8, step, attempt)).fill(rng.int(1, 9));
  }
  const n = rowLength(10, step, attempt);
  // Three runs of two or three copies, and singles around them.
  const runs = [2, 3, 2];
  const distinct = distinctRun(n - (runs[0]! + runs[1]! + runs[2]! - 3), rng, rng.int(-9, -5));
  const copies = distinct.map(() => 1);
  const slots = rng.shuffle(distinct.map((_, slot) => slot)).slice(0, runs.length);
  slots.forEach((slot, at) => {
    copies[slot] = runs[at]!;
  });
  return withCopies(distinct, copies);
}

function objectiveFor(level: CompactLevel): string {
  const n = level.values.length;
  const keepers = keeperCount(level);
  if (level.mode === 'zeros') {
    const zeros = n - keepers;
    return `Read all ${n} slots once: keep each non-zero at w, skip ${zeros === 1 ? 'the zero' : `each of the ${zeros} zeros`}, then fill zeros from w to the end.`;
  }
  const repeats = n - keepers;
  return repeats === 0
    ? `Read the ${n} sorted slots once: keep every value that differs from the one before it, then return k.`
    : `Remove ${countLabel(repeats, 'repeat')} from ${countLabel(n, 'sorted slot')} in place: keep each new value at w, skip each repeat, then return k.`;
}

/**
 * One read/write-pointer ladder — this problem's own row. The par of a board is
 * closed-form (n + zeros, or n), so the window does the sizing and the
 * canonical run only confirms it.
 */
export function buildCompactArcadeLevels(spec: ProblemArcadeSpec): CompactLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|compact`);
  const step = difficultyStep(spec.difficulty);
  const mode = TRACKS[spec.pluginId] ?? DEFAULT_MODE;
  const rungs = RUNGS[mode];

  return rungs.map((rung, index) =>
    pickArcadeLevel<CompactLevel>(
      (attempt) => {
        const values =
          mode === 'zeros'
            ? zerosRow(index, step, attempt, rng)
            : dedupeRow(index, step, attempt, rng);
        const draft: CompactLevel = {
          id: arcadeLevelId(index),
          title: rung.title,
          objective: '',
          lesson: arcadeLesson(spec, index, rung.mechanic),
          mode,
          values,
          par: 3,
        };
        draft.objective = objectiveFor(draft);
        // A move-zeroes board without a zero has no fill to teach.
        if (mode === 'zeros' && !values.includes(0)) {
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
