import { catalogAssetUrl, memorySceneLogicalPath } from '@linearbits/shared/assets';
import { hasOwn } from '@/lib/runtime/hasOwn';

export const ALGORITHMS_HOUSE_MEMORY_SCENE_IDS = [
  'two-pointers',
  'sliding-window',
  'prefix-sum',
  'hash-map',
  'sort-then-solve',
  'binary-search',
  'monotonic-stack',
  'merge-intervals',
  'top-k',
  'fast-slow-pointers',
  'reverse-linked-list',
  'trie',
  'bit-manipulation',
  'breadth-first-search',
  'depth-first-search',
  'graph-coloring',
  'topological-sort',
  'union-find',
  'minimum-spanning-tree',
  'dijkstra',
  'greedy-choice',
  'backtracking',
  'dynamic-programming',
  'divide-and-conquer',
] as const;

export const DATA_STRUCTURES_CABIN_MEMORY_SCENE_IDS = [
  'array',
  'dynamic-array',
  'linked-list',
  'stack',
  'queue',
  'hash-table',
  'set',
  'binary-search-tree',
  'heap',
  'graph',
  'matrix',
  'string',
] as const;

export type DataStructuresCabinMemorySceneId =
  (typeof DATA_STRUCTURES_CABIN_MEMORY_SCENE_IDS)[number];

type SupplementalCabinMemorySceneId = 'database' | 'tries';

export type DataStructureTopicSceneId =
  | DataStructuresCabinMemorySceneId
  | SupplementalCabinMemorySceneId;

export const DATA_STRUCTURES_CABIN_VIDEO_SCENE_IDS = [
  'array',
  'linked-list',
  'stack',
  'queue',
  'hash-table',
  'set',
  'binary-search-tree',
  'heap',
  'graph',
  'matrix',
  'string',
] as const satisfies readonly DataStructuresCabinMemorySceneId[];

export type DataStructuresCabinVideoSceneId =
  (typeof DATA_STRUCTURES_CABIN_VIDEO_SCENE_IDS)[number];

export const CANONICAL_MEMORY_SCENE_IMAGE_IDS = [
  ...ALGORITHMS_HOUSE_MEMORY_SCENE_IDS,
  ...DATA_STRUCTURES_CABIN_MEMORY_SCENE_IDS,
] as const;

export const SUPPLEMENTAL_MEMORY_SCENE_IMAGE_IDS = [
  'directed-cycle-detection',
  'database',
  'tries',
] as const;

export const MEMORY_SCENE_IMAGE_IDS = [
  ...CANONICAL_MEMORY_SCENE_IMAGE_IDS,
  ...SUPPLEMENTAL_MEMORY_SCENE_IMAGE_IDS,
] as const;

export type MemorySceneImageId = (typeof MEMORY_SCENE_IMAGE_IDS)[number];

/** Logical catalog path (no `catalog/` prefix) — bytes live on assets CDN. */
export type MemorySceneLogicalPath = `memory-scenes/${string}.webp`;

const house = (name: string): MemorySceneLogicalPath =>
  memorySceneLogicalPath('algorithms-house', name) as MemorySceneLogicalPath;
const cabin = (name: string): MemorySceneLogicalPath =>
  memorySceneLogicalPath('data-structures-cabin', name) as MemorySceneLogicalPath;

export type MemorySceneVideoLogicalPath = `memory-scenes/${string}.mp4`;
const cabinVideo = (name: string): MemorySceneVideoLogicalPath =>
  `memory-scenes/data-structures-cabin/${name}.mp4`;

export const MEMORY_SCENE_LOGICAL_PATHS = {
  'two-pointers': house('two-pointers'),
  'sliding-window': house('sliding-window'),
  'prefix-sum': house('prefix-sum'),
  'hash-map': house('hash-map'),
  'sort-then-solve': house('sort-then-solve'),
  'binary-search': house('binary-search'),
  'monotonic-stack': house('monotonic-stack'),
  'merge-intervals': house('merge-intervals'),
  'top-k': house('top-k'),
  'fast-slow-pointers': house('fast-slow-pointers'),
  'reverse-linked-list': house('reverse-linked-list'),
  trie: house('trie'),
  'bit-manipulation': house('bit-manipulation'),
  'breadth-first-search': house('breadth-first-search'),
  'depth-first-search': house('depth-first-search'),
  'graph-coloring': house('graph-coloring'),
  'topological-sort': house('topological-sort'),
  'union-find': house('union-find'),
  'minimum-spanning-tree': house('minimum-spanning-tree'),
  dijkstra: house('dijkstra'),
  'greedy-choice': house('greedy-choice'),
  backtracking: house('backtracking'),
  'dynamic-programming': house('dynamic-programming'),
  'divide-and-conquer': house('divide-and-conquer'),
  array: cabin('array'),
  'dynamic-array': cabin('dynamic-array'),
  'linked-list': cabin('linked-list'),
  stack: cabin('stack'),
  queue: cabin('queue'),
  'hash-table': cabin('hash-table'),
  set: cabin('set'),
  'binary-search-tree': cabin('binary-search-tree'),
  heap: cabin('heap'),
  graph: cabin('graph'),
  matrix: cabin('matrix'),
  string: cabin('string'),
  'directed-cycle-detection': house('directed-cycle-detection'),
  database: cabin('database'),
  tries: cabin('tries'),
} as const satisfies Record<MemorySceneImageId, MemorySceneLogicalPath>;

export const DATA_STRUCTURES_CABIN_VIDEO_LOGICAL_PATHS = {
  array: cabinVideo('array'),
  'linked-list': cabinVideo('linked-list'),
  stack: cabinVideo('stack'),
  queue: cabinVideo('queue'),
  'hash-table': cabinVideo('hash-table'),
  set: cabinVideo('set'),
  'binary-search-tree': cabinVideo('binary-search-tree'),
  heap: cabinVideo('heap'),
  graph: cabinVideo('graph'),
  matrix: cabinVideo('matrix'),
  string: cabinVideo('string'),
} as const satisfies Record<DataStructuresCabinVideoSceneId, MemorySceneVideoLogicalPath>;

export const PATTERN_LESSON_MEMORY_SCENE_ALIASES = {
  'pattern-two-pointers': 'two-pointers',
  'pattern-sliding-window': 'sliding-window',
  'pattern-prefix-sum': 'prefix-sum',
  'pattern-hash-map': 'hash-map',
  'pattern-sorting': 'sort-then-solve',
  'pattern-binary-search': 'binary-search',
  'pattern-monotonic-stack': 'monotonic-stack',
  'pattern-intervals': 'merge-intervals',
  'pattern-heap-top-k': 'top-k',
  'pattern-cycle-detection': 'fast-slow-pointers',
  'pattern-linked-list-reversal': 'reverse-linked-list',
  'pattern-trie': 'trie',
  'pattern-bit-manipulation': 'bit-manipulation',
  'pattern-bfs': 'breadth-first-search',
  'pattern-dfs': 'depth-first-search',
  'pattern-2-coloring': 'graph-coloring',
  'pattern-topological-sort': 'topological-sort',
  'pattern-union-find': 'union-find',
  'pattern-mst': 'minimum-spanning-tree',
  'pattern-dijkstra': 'dijkstra',
  'pattern-greedy': 'greedy-choice',
  'pattern-backtracking': 'backtracking',
  'pattern-dp': 'dynamic-programming',
  'pattern-divide-and-conquer': 'divide-and-conquer',
} as const satisfies Record<`pattern-${string}`, MemorySceneImageId>;

export const SUPPLEMENTAL_PATTERN_MEMORY_SCENE_ALIASES = {
  'pattern-directed-cycle-detection': 'directed-cycle-detection',
} as const satisfies Record<`pattern-${string}`, MemorySceneImageId>;

export function resolveMemorySceneImageId(id: string): MemorySceneImageId | null {
  const lessonSceneId = hasOwn(PATTERN_LESSON_MEMORY_SCENE_ALIASES, id)
    ? PATTERN_LESSON_MEMORY_SCENE_ALIASES[id]
    : undefined;
  const supplementalSceneId = hasOwn(SUPPLEMENTAL_PATTERN_MEMORY_SCENE_ALIASES, id)
    ? SUPPLEMENTAL_PATTERN_MEMORY_SCENE_ALIASES[id]
    : undefined;
  const sourceId = lessonSceneId ?? supplementalSceneId ?? (id.startsWith('q-') ? id.slice(2) : id);
  return hasOwn(MEMORY_SCENE_LOGICAL_PATHS, sourceId) ? sourceId : null;
}

/** Absolute CDN URL for a palace / pattern memory scene, or null if unknown. */
export function palaceMemorySceneAssetPath(id: string): string | null {
  const sceneId = resolveMemorySceneImageId(id);
  if (!sceneId) return null;
  return catalogAssetUrl(MEMORY_SCENE_LOGICAL_PATHS[sceneId]);
}

const SUPPLEMENTAL_CABIN_VIDEO_LOGICAL_PATHS = {
  database: cabinVideo('database'),
  tries: cabinVideo('tries'),
} as const satisfies Record<SupplementalCabinMemorySceneId, MemorySceneVideoLogicalPath>;

export function dataStructuresCabinGifAssetPath(id: string): string | null {
  return catalogAssetUrl(`memory-scenes/data-structures-cabin/${id}.gif`);
}

export function dataStructuresCabinVideoAssetPath(id: string): string | null {
  if (hasOwn(DATA_STRUCTURES_CABIN_VIDEO_LOGICAL_PATHS, id)) {
    return catalogAssetUrl(DATA_STRUCTURES_CABIN_VIDEO_LOGICAL_PATHS[id]);
  }
  if (hasOwn(SUPPLEMENTAL_CABIN_VIDEO_LOGICAL_PATHS, id)) {
    return catalogAssetUrl(SUPPLEMENTAL_CABIN_VIDEO_LOGICAL_PATHS[id]);
  }
  return null;
}

export function algorithmsHouseGifAssetPath(id: string): string | null {
  return catalogAssetUrl(`memory-scenes/algorithms-house/${id}.gif`);
}

export function algorithmsHouseVideoAssetPath(id: string): string | null {
  return catalogAssetUrl(`memory-scenes/algorithms-house/${id}.mp4`);
}
