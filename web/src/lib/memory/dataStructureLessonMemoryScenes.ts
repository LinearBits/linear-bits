import { hasOwn } from '@/lib/runtime/hasOwn';
import type { DataStructureTopicSceneId } from './palaceMemorySceneAssets';

export const DATA_STRUCTURE_LESSON_MEMORY_SCENE_IDS = {
  'arrays-two-pointer-sorted': 'array',
  'arrays-fixed-window': 'array',
  'arrays-sliding-window-invariant': 'array',
  'arrays-sorting-invariants': 'array',
  'strings-two-pointer-invariant': 'string',
  'hash-maps-frequency-table': 'hash-table',
  'linked-lists-save-next-first': 'linked-list',
  'linked-lists-cycle-detection': 'linked-list',
  'linked-lists-find-middle': 'linked-list',
  'stacks-queues-lifo-invariants': 'stack',
  'trees-recursion-subtree': 'binary-search-tree',
  'trees-four-traversals': 'binary-search-tree',
  'trees-trie-tree-of-characters': 'binary-search-tree',
  'tries-prefix-paths': 'tries',
  'heaps-invariant-sift': 'heap',
  'heaps-priority-queue-top-k': 'heap',
  'heaps-streaming-median': 'heap',
  'matrices-staircase-elimination': 'matrix',
  'database-ranking-within-groups': 'database',
} as const satisfies Record<string, DataStructureTopicSceneId>;

export function dataStructureMemorySceneIdForLesson(
  lessonId: string,
): DataStructureTopicSceneId | null {
  return hasOwn(DATA_STRUCTURE_LESSON_MEMORY_SCENE_IDS, lessonId)
    ? DATA_STRUCTURE_LESSON_MEMORY_SCENE_IDS[lessonId]
    : null;
}
