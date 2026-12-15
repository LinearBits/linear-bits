import {
  simulateOptimal,
  type BisectLevel,
} from '@/surfaces/learning/dojo/games/binary-search/engine/search';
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

const TITLES = ['Halve it', 'Wider haystack', 'Not in the room', 'First not-less', 'Boss bisect'];

const MECHANICS = [
  'One probe rules out half the range, so the search cost is a logarithm, not a walk.',
  'A wider array costs one extra probe per doubling — that is the whole promise.',
  'An empty range IS the answer: absence is proven, not guessed.',
  'Lower bound keeps the equal midpoint as a candidate and keeps shrinking left.',
  'Every probe must strictly shrink the live range, or the search never terminates.',
];

/** Calibrated against the authored Bisect ladder (5, 7, 9, 9, 9 actions). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 3, max: 7 },
  { min: 5, max: 9 },
  { min: 6, max: 11 },
  { min: 6, max: 11 },
  { min: 7, max: 13 },
];

function sortedValues(size: number, rng: ArcadeRng, allowDuplicates: boolean): number[] {
  const values: number[] = [];
  let value = rng.int(1, 8);
  for (let index = 0; index < size; index += 1) {
    values.push(value);
    value += rng.int(allowDuplicates ? 0 : 1, 6);
  }
  return values;
}

function absentTarget(values: readonly number[], rng: ArcadeRng): number {
  const present = new Set(values);
  const low = values[0]!;
  const high = values[values.length - 1]!;
  const start = rng.int(low, high);
  for (let step = 0; step <= high - low; step += 1) {
    const candidate = low + ((start - low + step) % (high - low + 1));
    if (!present.has(candidate)) return candidate;
  }
  return high + 1;
}

/** One bisection ladder — find, prove absent, then lower bound — for this problem. */
export function buildBisectArcadeLevels(spec: ProblemArcadeSpec): BisectLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|bisect`);
  return TITLES.map((title, index) => {
    const size = 7 + index * 2 + difficultyStep(spec.difficulty);
    const lowerBound = index >= 3;
    const absent = index === 2;
    return pickArcadeLevel<BisectLevel>(() => {
      const values = sortedValues(size, rng, lowerBound);
      // Lower bound only terminates on a target that IS present: the run ends by
      // proving the first not-less index, never by declaring absence.
      const target = absent ? absentTarget(values, rng) : values[rng.int(0, values.length - 1)]!;
      const draft: BisectLevel = {
        id: arcadeLevelId(index),
        title,
        objective: absent
          ? `Prove ${target} is absent from the sorted row.`
          : lowerBound
            ? `Land on the first value that is not less than ${target}.`
            : `Find ${target} in the sorted row.`,
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        values,
        target,
        mode: lowerBound ? 'lowerBound' : 'find',
        par: size * 3,
      };
      return { ...draft, par: simulateOptimal(draft).actions };
    }, PAR_WINDOWS[index]!);
  });
}
