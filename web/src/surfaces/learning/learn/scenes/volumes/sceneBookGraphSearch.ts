import type { SceneBookEntry } from '../sceneBookTypes';
import { GRAPH_SEARCH_SCENE_ENTRIES_PART_1 } from './sceneBookGraphSearchPart1';
import { GRAPH_SEARCH_SCENE_ENTRIES_PART_2 } from './sceneBookGraphSearchPart2';

/**
 * Search on graphs that may not exist yet. The frontier problems all turn on
 * one hinge — the visited stamp goes on at the gate, not at the counter — the
 * path-record pair keeps a second structure alive beside the search (a path
 * list, a map of twins), and the implicit-graph trio never stores an adjacency
 * list at all: a word, a bracket string and a letter are nodes whose
 * neighbours are spelled on demand.
 */

/** Frontiers, path records and graphs nobody ever wrote down. */
export const GRAPH_SEARCH_SCENE_ENTRIES = [
  ...GRAPH_SEARCH_SCENE_ENTRIES_PART_1,
  ...GRAPH_SEARCH_SCENE_ENTRIES_PART_2,
] as const satisfies readonly SceneBookEntry[];
