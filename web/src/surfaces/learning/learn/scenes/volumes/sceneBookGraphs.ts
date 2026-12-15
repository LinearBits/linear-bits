import { GRAPH_TRAVERSAL_SCENE_ENTRIES } from './sceneBookGraphTraversal';
import { GRAPH_WEIGHTED_SCENE_ENTRIES } from './sceneBookGraphWeighted';
import type { SceneBookEntry } from '../sceneBookTypes';

/** Graphs volume: traversal and ordering first, then weight and disjoint sets. */
export const GRAPH_SCENE_ENTRIES: readonly SceneBookEntry[] = [
  ...GRAPH_TRAVERSAL_SCENE_ENTRIES,
  ...GRAPH_WEIGHTED_SCENE_ENTRIES,
];
