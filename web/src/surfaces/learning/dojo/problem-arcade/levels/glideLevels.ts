import {
  simulateCanonical,
  type GlideLevel,
} from '@/surfaces/learning/dojo/games/deque/engine/glide';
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

/** The value law each rung runs on — index-for-index with TITLES and MECHANICS. */
const SHAPES = ['falling', 'rising', 'expiring', 'tied', 'mixed'] as const;

type GlideShape = (typeof SHAPES)[number];

const TITLES = [
  'Nothing to drop',
  'Every newcomer wins',
  'The front slides out',
  'Ties are not free',
  'The long glide',
];

const MECHANICS = [
  'When every arrival is smaller than the one ahead of it, nothing is ever evicted from the back and the front leaves only by expiring.',
  'When every arrival outranks the whole queue, admitting it clears the deque down to a single candidate — the newcomer itself.',
  'A front seat is lost two ways: a bigger value arriving behind it, or the window sliding past it and leaving it stranded.',
  'The back is dropped when it is smaller than or equal to the arrival, so two equal values never both stay in the running.',
  'Every index is admitted once and dropped at most once, so a sweep that looks like one scan per window costs one pass in all.',
];

/** Base runway lengths per rung; difficulty adds up to two more values. */
const LENGTHS = [6, 6, 7, 7, 8];

/**
 * Calibrated against the authored Glide Path ladder (13, 15, 18, 20, 25). A
 * sweep costs `values.length` admissions, one report per window, and one
 * departure per value that does not survive to the end, so par is
 * `3n - w + 1 - |final deque|` with the final deque holding between 1 and `w`
 * indices — pinned inside `[3n - 2w + 1, 3n - w]`. These windows cover every
 * `(n, w)` a rung can draw, so they are a floor and a ceiling on the arithmetic,
 * NOT a quality filter: par cannot tell a board that asks a real question from
 * one that answers the same number every window. That is `makeValues`' job, and
 * it does it by construction rather than by redrawing until it gets lucky.
 */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 11, max: 21 },
  { min: 14, max: 22 },
  { min: 14, max: 25 },
  { min: 14, max: 25 },
  { min: 17, max: 28 },
];

/**
 * Values for one rung: the shape is the lesson, so it has to actually hold —
 * and every rung with a free hand has to hold something else too. A board whose
 * windows all answer the same number asks the player nothing: the maxima row
 * fills with that one number end to end and the front never changes hands. So the
 * two rungs that would otherwise draw every cell at random plant one value that
 * nothing behind it can match, far enough from the end that the window slides
 * past it — an answer that moves, and an expiry, on every runway they can draw.
 */
function makeValues(rng: ArcadeRng, shape: GlideShape, length: number, width: number): number[] {
  if (shape === 'falling' || shape === 'expiring') {
    // High enough that even the longest runway never falls below zero.
    const values = [rng.int(28, 40)];
    for (let index = 1; index < length; index += 1) {
      values.push(values[index - 1]! - rng.int(1, 3));
    }
    if (shape === 'falling') return values;
    // One adjacent swap breaks the monotone run: the sweep now pops exactly
    // once, and every other departure is still the window sliding past.
    const swap = rng.int(0, length - 2);
    [values[swap], values[swap + 1]] = [values[swap + 1]!, values[swap]!];
    return values;
  }
  if (shape === 'rising') {
    const values = [rng.int(1, 6)];
    for (let index = 1; index < length; index += 1) {
      values.push(values[index - 1]! + rng.int(1, 3));
    }
    return values;
  }
  if (shape === 'tied') {
    // Three distinct values over a long runway make ties the normal case, but
    // drawing every cell from the pool can leave a board where the top value is
    // never out of view and every window answers it. So the rung is laid out
    // instead: the biggest arrives once, on the first index, and nothing behind
    // it can match it, so it leads the opening window and can only leave by
    // expiring; the runway closes on a full window of the smallest. The three
    // answers are then guaranteed to be three different numbers.
    const low = rng.int(2, 5);
    const mid = rng.int(6, 9);
    const top = rng.int(10, 13);
    const settled = length - width;
    const values = [top, ...Array.from({ length: settled - 1 }, () => rng.pick([low, mid]))];
    // One deliberate neighbouring pair guarantees the tie eviction is played,
    // and its survivor answers a window of its own once the leader is gone.
    const twin = rng.int(1, settled - 2);
    values[twin] = mid;
    values[twin + 1] = mid;
    while (values.length < length) values.push(low);
    return values;
  }
  const values = Array.from({ length }, () => rng.int(1, 20));
  // The long glide is free-drawn, so it gets the same guarantee the hard way:
  // one value nobody can match, planted past the first index and before the last
  // window starts. Admitting it clears a non-empty deque (a pop), it leads every
  // window it sits in, and then the window slides past it (an expiry).
  const peak = rng.int(1, length - width - 1);
  values[peak] = Math.max(...values) + 1;
  return values;
}

/** One monotonic-deque ladder — this problem's own runway of gliders. */
export function buildGlideArcadeLevels(spec: ProblemArcadeSpec): GlideLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|glide`);
  const step = difficultyStep(spec.difficulty);
  return SHAPES.map((shape, index) => {
    return pickArcadeLevel<GlideLevel>(() => {
      const length = LENGTHS[index]! + step;
      // The window has to be a window: narrower than the runway it slides along.
      const width = Math.min(rng.int(2, 4), length - 1);
      const values = makeValues(rng, shape, length, width);
      const draft: GlideLevel = {
        id: arcadeLevelId(index),
        title: TITLES[index]!,
        objective: `Sweep ${countLabel(length, 'value')} under a width-${width} window.`,
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        values,
        width,
        par: 12,
      };
      try {
        return { ...draft, par: simulateCanonical(draft).actions };
      } catch {
        // A runway the canonical sweep cannot finish is not a level.
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[index]!);
  });
}
