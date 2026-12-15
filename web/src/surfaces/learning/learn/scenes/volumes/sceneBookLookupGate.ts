import type { SceneMotifId } from '../sceneMotifs';
import { requireMemoryProblem, type SceneBookEntry } from '../sceneBookTypes';

const HASH_MAP_MOTIFS = [
  'hash-brown-map',
  'complement-partner',
  'check-before-store',
] as const satisfies readonly SceneMotifId[];

const TWO_POINTER_MOTIFS = [
  'pointer-penguins',
  'sorted-rails',
  'inward-squeeze',
] as const satisfies readonly SceneMotifId[];

const INTERSECTION_MOTIFS = [
  'pointer-penguins',
  'sorted-rails',
  'parallel-scan',
  'shared-match-gate',
  'smaller-advances',
] as const satisfies readonly SceneMotifId[];

/** The painted plates that opened the first edition: the lookup-gate family. */
export const LOOKUP_GATE_SCENE_ENTRIES = [
  {
    problem: requireMemoryProblem('prep-arrays-two-sum'),
    eyebrow: 'Unsorted input',
    method: 'Hash map · complement before current',
    accent: 'amber',
    requiredMotifIds: HASH_MAP_MOTIFS,
    samples: [],
  },
  {
    problem: requireMemoryProblem('two-sum-sorted'),
    eyebrow: 'Sorted input',
    method: 'Two pointers · squeeze inward',
    accent: 'ice',
    requiredMotifIds: TWO_POINTER_MOTIFS,
    samples: [],
  },
  {
    problem: requireMemoryProblem('prep-arrays-find-intersection-of-two-sorted'),
    eyebrow: 'Two sorted inputs',
    method: 'Two pointers · match or advance smaller',
    accent: 'ice',
    requiredMotifIds: INTERSECTION_MOTIFS,
    samples: [],
  },
] as const satisfies readonly SceneBookEntry[];
