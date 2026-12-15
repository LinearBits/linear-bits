import {
  simulateCanonical,
  type ChainLevel,
} from '@/surfaces/learning/dojo/games/linked-list/engine/chain';
import {
  arcadeLesson,
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  type ProblemArcadeSpec,
} from './arcadeSpec';

const TITLES = [
  'Save before you rewire',
  'Longer chain',
  'The long chain',
  'Tortoise and hare',
  'Around the loop',
];

const MECHANICS = [
  'Save next before rewiring, or nothing points at the rest of the list any more.',
  'Four beats per node, three pointers total — reversal is O(n) time and O(1) memory.',
  'The rhythm is the point: this loop hides inside every reorder-the-list problem.',
  'Slow hops one, fast hops two; the fall off the end IS the proof there is no cycle.',
  'Inside a loop the fast pointer gains one node per round, so a meeting is guaranteed.',
];

const CYCLE_TITLES = [
  'The tail that ends',
  'The fast pointer catches',
  'Same value, different node',
  'Tortoise and hare',
  'Around the loop',
];

const CYCLE_MECHANICS = [
  'When fast reaches the end, the list has no cycle.',
  'Fast moves two nodes while slow moves one; meeting at the same node proves a cycle.',
  'Two nodes can hold the same value without forming a cycle. Compare node identity.',
  'Advance only while fast and its next node exist; otherwise the path ends.',
  'Inside a loop, fast gains one node per round until it catches slow.',
];

export function buildChainArcadeLevels(spec: ProblemArcadeSpec): ChainLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|chain`);
  const step = difficultyStep(spec.difficulty);
  const cycleFirst = spec.pluginId === 'linked-list-cycle';
  const titles = cycleFirst ? CYCLE_TITLES : TITLES;
  const mechanics = cycleFirst ? CYCLE_MECHANICS : MECHANICS;
  return titles.map((title, index) => {
    const cycleMode = cycleFirst || index >= 3;
    const size = cycleFirst
      ? Math.min(8, 4 + index + step)
      : cycleMode
        ? Math.min(8, 5 + (index - 3) + step)
        : Math.min(8, 4 + index + step);
    const values = Array.from({ length: size }, () => rng.int(1, 60));
    if (cycleFirst && index === 2) values[2] = values[0]!;
    const hasCycle = cycleFirst ? index === 1 || index >= 3 : index === 4;
    const cycleAt = hasCycle ? rng.int(1, Math.max(1, size - 2)) : null;
    const draft: ChainLevel = {
      id: arcadeLevelId(index),
      title,
      objective: cycleMode
        ? `Run the pointers over ${size} nodes and decide: does this list loop?`
        : `Reverse a ${size}-node list, one pointer at a time.`,
      lesson: arcadeLesson(spec, index, mechanics[index]!),
      mode: cycleMode ? 'cycle' : 'reverse',
      values,
      ...(cycleMode ? { cycleAt } : {}),
      par: size * 4,
    };
    return { ...draft, par: simulateCanonical(draft).actions };
  });
}
