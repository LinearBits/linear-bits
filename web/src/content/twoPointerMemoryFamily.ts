import twoPointer from '@linearbits/course-algorithms/two-pointer';
import type { DataStructureTopicSceneId } from '@/lib/memory/palaceMemorySceneAssets';

export type TwoPointerMemoryEntry = Readonly<{
  id: string;
  title: string;
  level: 0 | 1 | 2 | 3;
  mechanism: string;
  structures: readonly DataStructureTopicSceneId[];
  trace: string;
  motion: string;
  question: string;
  invariant: string;
  code: string;
  contrast: string;
  wrongMove: string;
  wrongResult: string;
  cost: string;
  switchTrace?: Readonly<{
    walkers: readonly [string, string];
    positions: readonly (readonly [string, string])[];
  }>;
}>;

export const TWO_POINTER_MEMORY_FAMILY = twoPointer.family as readonly TwoPointerMemoryEntry[];

export const TWO_POINTER_MEMORY_BY_ID = new Map(
  TWO_POINTER_MEMORY_FAMILY.map((entry) => [entry.id, entry]),
);

export type TwoPointerMotion = Readonly<{ key: string; label: string }>;

const INWARD: TwoPointerMotion = { key: 'inward', label: 'Ends walk inward' };
const MERGE: TwoPointerMotion = { key: 'merge', label: 'Two sorted rails merge' };
const FAST_SLOW: TwoPointerMotion = { key: 'fast-slow', label: 'Fast and slow walkers' };
const REVERSAL: TwoPointerMotion = { key: 'reversal', label: 'Reverse in place' };

/**
 * The class levels measure distance from LCA III. A member's nearest
 * neighbours are the ones whose pointers move the same way it does.
 */
const MOTION_BY_MECHANISM: Readonly<Record<string, TwoPointerMotion>> = {
  'switch paths': { key: 'switch', label: 'Walkers switch paths' },
  'ordered merge scan': MERGE,
  'sparse index merge': MERGE,
  'merge from end': MERGE,
  'fast and slow': FAST_SLOW,
  'fast and slow on indices': FAST_SLOW,
  'cycle entrance': FAST_SLOW,
  'inward mirror': INWARD,
  'inward swap': INWARD,
  'inward byte swap': INWARD,
  'largest magnitude first': INWARD,
  'shorter boundary moves': INWARD,
  'bounded basin scan': INWARD,
  'monotone inward sum': INWARD,
  'mapped inward mirror': INWARD,
  'read and write': { key: 'read-write', label: 'Read and write heads' },
  'token list reversal': REVERSAL,
  'whole then local reversal': REVERSAL,
  'pivot and suffix reversal': REVERSAL,
  'three reversals': REVERSAL,
  'expand from center': { key: 'expand', label: 'Expand from the center' },
  'repeated source pass': { key: 'source-pass', label: 'Repeated source pass' },
};

export function twoPointerMotion(
  entry: Pick<TwoPointerMemoryEntry, 'mechanism'>,
): TwoPointerMotion | undefined {
  return MOTION_BY_MECHANISM[entry.mechanism];
}

export const TWO_POINTER_SECOND_SOLUTION_STRUCTURES: Readonly<
  Record<string, Readonly<Record<string, readonly DataStructureTopicSceneId[]>>>
> = twoPointer.secondSolutionStructures as Record<
  string,
  Record<string, DataStructureTopicSceneId[]>
>;
