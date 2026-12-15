import { LINKED_LIST_SCENE_ENTRIES_A } from './sceneBookLinkedListsA';
import { LINKED_LIST_SCENE_ENTRIES_B } from './sceneBookLinkedListsB';
import type { SceneBookEntry } from '../sceneBookTypes';

/** Linked lists volume, in memory-hub family order. */
export const LINKED_LIST_SCENE_ENTRIES: readonly SceneBookEntry[] = [
  ...LINKED_LIST_SCENE_ENTRIES_A,
  ...LINKED_LIST_SCENE_ENTRIES_B,
];
