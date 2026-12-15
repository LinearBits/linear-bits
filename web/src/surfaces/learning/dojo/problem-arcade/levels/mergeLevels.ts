import {
  simulateCanonical,
  type MergeLevel,
} from '@/surfaces/learning/dojo/games/merge-sort/engine/merge';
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
  'Two runs, one belt',
  'One runs dry',
  'Ties go left',
  'Interleaved',
  'The long merge',
];

const MECHANICS = [
  'Both runs are sorted, so the smaller head is the smallest value left anywhere.',
  'When a run empties the comparison is over — the survivor drains straight across.',
  'A tie goes LEFT, and that single choice is the whole difference between stable and unstable.',
  'Each take is one comparison of two heads, however the runs interleave.',
  'Every value is touched exactly once per merge — the n inside O(n log n).',
];

/**
 * Problems whose two-run walk keeps only the values both runs hold. Keyed on
 * the problem id: a merge problem's pattern says "two pointers" just as often.
 */
const INTERSECT_IDS: ReadonlySet<string> = new Set(['prep-arrays-find-intersection-of-two-sorted']);

interface IntersectRung {
  title: string;
  mechanic: string;
  window: ParWindow;
}

/** Every rung's MECHANIC is written against the runs that rung draws, index for index. */
const INTERSECT_RUNGS: readonly IntersectRung[] = [
  {
    title: 'Pass the smaller head',
    mechanic:
      'Both runs are sorted, so the smaller head has no partner left in the other run: pass over it. Equal heads are a match — one copy on the belt, both runs step on.',
    window: { min: 4, max: 9 },
  },
  {
    title: 'Nothing in common',
    mechanic:
      'These runs share no value at all: every step passes over one head, and the walk still ends the moment either run is empty — an empty answer is a real answer.',
    window: { min: 4, max: 10 },
  },
  {
    title: 'Repeats match twice',
    mechanic:
      'A value repeated in both runs matches as many times as its smaller count: each match spends one copy from each side, and the spare copies are passed over.',
    window: { min: 5, max: 11 },
  },
  {
    title: 'One run runs dry',
    mechanic:
      'The loop runs only while BOTH runs have a head: once the short run is empty, whatever is left in the long one can never match, so it is never read.',
    window: { min: 3, max: 9 },
  },
  {
    title: 'The long walk',
    mechanic:
      'Every step retires at least one head, so the walk costs at most n + m steps and needs no hash set — the sorted order does that work.',
    window: { min: 8, max: 15 },
  },
];

function sortedRun(rng: ArcadeRng, size: number, pool: readonly number[]): number[] {
  return Array.from({ length: size }, () => rng.pick(pool)).sort((a, b) => a - b);
}

/** `count` distinct values from [lo, hi], none of them in `avoid`. */
function distinct(
  rng: ArcadeRng,
  count: number,
  lo: number,
  hi: number,
  avoid: ReadonlySet<number> = new Set(),
): number[] {
  const pool = Array.from({ length: hi - lo + 1 }, (_, index) => lo + index).filter(
    (value) => !avoid.has(value),
  );
  return rng.shuffle(pool).slice(0, Math.min(count, pool.length));
}

const ascending = (values: readonly number[]): number[] => [...values].sort((a, b) => a - b);

/** The two runs one intersect rung draws: each shaped for exactly what its lesson says. */
function intersectRuns(
  index: number,
  step: number,
  attempt: number,
  rng: ArcadeRng,
): { left: number[]; right: number[] } {
  const wiggle = attempt % 2;
  if (index === 0) {
    const shared = distinct(rng, 1 + wiggle, 2, 18);
    const leftOnly = distinct(rng, 3 + step, 1, 20, new Set(shared));
    const rightOnly = distinct(rng, 3 + step, 1, 20, new Set([...shared, ...leftOnly]));
    return {
      left: ascending([...shared, ...leftOnly]),
      right: ascending([...shared, ...rightOnly]),
    };
  }
  if (index === 1) {
    // Odds against evens: interleaved, so both runs keep losing heads, and disjoint.
    const odds = Array.from({ length: 10 }, (_, value) => 2 * value + 1);
    const evens = odds.map((value) => value + 1);
    return {
      left: ascending(rng.shuffle(odds).slice(0, 4 + step + wiggle)),
      right: ascending(rng.shuffle(evens).slice(0, 4 + step)),
    };
  }
  if (index === 2) {
    const repeated = rng.int(4, 14);
    const others = distinct(rng, 4 + step, 1, 18, new Set([repeated]));
    const leftCopies = 2 + wiggle;
    const rightCopies = leftCopies === 2 ? 3 : 2;
    return {
      left: ascending([...Array<number>(leftCopies).fill(repeated), ...others.slice(0, 2)]),
      right: ascending([...Array<number>(rightCopies).fill(repeated), ...others.slice(2)]),
    };
  }
  if (index === 3) {
    // A short run of small values against a long run that climbs past it.
    const short = distinct(rng, 3, 1, 9);
    const partner = rng.pick(short);
    const below = distinct(rng, 2 + wiggle, 1, 9, new Set(short));
    const beyond = distinct(rng, 3 + step, 11, 24);
    return { left: ascending(short), right: ascending([partner, ...below, ...beyond]) };
  }
  const shared = distinct(rng, 2 + wiggle, 2, 22);
  const twice = rng.pick(shared);
  const leftOnly = distinct(rng, 3 + step, 1, 24, new Set(shared));
  const rightOnly = distinct(rng, 3 + step, 1, 24, new Set([...shared, ...leftOnly]));
  return {
    left: ascending([...shared, twice, ...leftOnly]),
    right: ascending([...shared, twice, ...rightOnly]),
  };
}

/** One sorted-intersection ladder — this problem's own pair of runs. */
function buildIntersectLevels(spec: ProblemArcadeSpec): MergeLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|intersect`);
  const step = difficultyStep(spec.difficulty);
  return INTERSECT_RUNGS.map((rung, index) =>
    pickArcadeLevel<MergeLevel>(
      (attempt) => {
        const { left, right } = intersectRuns(index, step, attempt, rng);
        const draft: MergeLevel = {
          id: arcadeLevelId(index),
          title: rung.title,
          objective: `Walk ${left.length} + ${right.length} sorted values and keep only the ones both runs hold.`,
          lesson: arcadeLesson(spec, index, rung.mechanic),
          mode: 'intersect',
          left,
          right,
          par: 3,
        };
        return { ...draft, par: simulateCanonical(draft).actions };
      },
      { min: rung.window.min, max: rung.window.max + 2 * step },
    ),
  );
}

/** One merge-step ladder — this problem's own pair of sorted runs. */
export function buildMergeArcadeLevels(spec: ProblemArcadeSpec): MergeLevel[] {
  if (INTERSECT_IDS.has(spec.pluginId)) return buildIntersectLevels(spec);
  const rng = arcadeRng(`${spec.pluginId}|merge`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    const total = Math.min(14, 6 + index + step);
    // Level 2 drains one run early; level 3 forces ties through a tight pool.
    const leftSize = index === 1 ? Math.max(2, Math.floor(total / 3)) : Math.ceil(total / 2);
    const pool =
      index === 2
        ? Array.from({ length: 5 }, (_, value) => (value + 1) * 2)
        : Array.from({ length: 24 }, (_, value) => value + 1);
    const draft: MergeLevel = {
      id: arcadeLevelId(index),
      title,
      objective: `Merge ${total} values into one sorted belt.`,
      lesson: arcadeLesson(spec, index, MECHANICS[index]!),
      left: sortedRun(rng, leftSize, pool),
      right: sortedRun(rng, total - leftSize, pool),
      par: total,
    };
    // par is one take per value by construction; the engine confirms it.
    return { ...draft, par: simulateCanonical(draft).actions };
  });
}
