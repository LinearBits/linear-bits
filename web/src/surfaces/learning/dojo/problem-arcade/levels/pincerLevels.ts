import {
  simulateCanonical,
  type PincerLevel,
} from '@/surfaces/learning/dojo/games/two-pointers/engine/pincer';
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

const TITLES = ['First squeeze', 'Longer walk', 'No such pair', 'Twins', 'Grand pincer'];

const MECHANICS = [
  'Every comparison discards one end for good, so the pair falls out in a single pass.',
  'Compare, discard one end, repeat — a longer row costs no extra passes.',
  'When the pointers meet, every element has been ruled out: that meeting is the proof.',
  'Duplicates change nothing — the comparison drives on values, not positions.',
  'One pass, no second chances: each element is visited at most once.',
];

/** Calibrated against the authored Pincer ladder (6, 8, 9, 9, 12 actions). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 4, max: 8 },
  { min: 6, max: 10 },
  { min: 7, max: 12 },
  { min: 7, max: 13 },
  { min: 9, max: 16 },
];

function pairSums(values: readonly number[]): Set<number> {
  const sums = new Set<number>();
  for (let i = 0; i < values.length; i += 1) {
    for (let j = i + 1; j < values.length; j += 1) sums.add(values[i]! + values[j]!);
  }
  return sums;
}

function absentTarget(values: readonly number[], rng: ArcadeRng): number {
  const sums = pairSums(values);
  const low = values[0]! + values[1]!;
  const high = values[values.length - 1]! + values[values.length - 2]!;
  const start = rng.int(low, high);
  for (let step = 0; step <= high - low; step += 1) {
    const candidate = low + ((start - low + step) % (high - low + 1));
    if (!sums.has(candidate)) return candidate;
  }
  // Every sum in range is taken: land just under the smallest possible pair.
  return low - 1;
}

function pairTarget(values: readonly number[], rng: ArcadeRng): number {
  const left = rng.int(0, values.length - 2);
  const right = rng.int(left + 1, values.length - 1);
  return values[left]! + values[right]!;
}

/** One converging-pointers ladder, built for this problem alone. */
export function buildPincerArcadeLevels(spec: ProblemArcadeSpec): PincerLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|pincer`);
  return TITLES.map((title, index) => {
    const size = 6 + index + difficultyStep(spec.difficulty);
    const absent = index === 2;
    return pickArcadeLevel<PincerLevel>(() => {
      const values: number[] = [];
      let value = rng.int(1, 6);
      for (let position = 0; position < size; position += 1) {
        values.push(value);
        value += rng.int(index === 3 ? 0 : 1, 7);
      }
      const target = absent ? absentTarget(values, rng) : pairTarget(values, rng);
      const draft: PincerLevel = {
        id: arcadeLevelId(index),
        title,
        objective: absent
          ? `Prove no two values sum to ${target}.`
          : `Find the pair that sums to ${target}.`,
        lesson: absent
          ? `Target ${target}: a short sum rules out the left value; a long sum rules out the right. When the pointers meet, no pair remains.`
          : arcadeLesson(spec, index, MECHANICS[index]!),
        values,
        target,
        par: size * 2,
      };
      return { ...draft, par: simulateCanonical(draft).actions };
    }, PAR_WINDOWS[index]!);
  });
}
