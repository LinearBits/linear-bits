import type { SceneBookEntry } from '../sceneBookTypes';
import { GRAPH_GRID_SCENE_ENTRIES_PART_1 } from './sceneBookGraphGridPart1';
import { GRAPH_GRID_SCENE_ENTRIES_PART_2 } from './sceneBookGraphGridPart2';

/**
 * Graphs nobody wrote down. A cell is a station, a (row, column, budget) triple
 * is a station, a bomb’s squared radius is a track, and a DFS clock turns a
 * plain undirected map into a list of planks you must not remove. Every edge in
 * this volume is produced by a rule at the moment it is needed, which is why the
 * stamp — on push, on the state, on the arrival number — is the whole algorithm.
 */

/** Implicit maps: rules that make edges, states that make nodes, clocks that make bridges. */
export const GRAPH_GRID_SCENE_ENTRIES = [
  ...GRAPH_GRID_SCENE_ENTRIES_PART_1,
  ...GRAPH_GRID_SCENE_ENTRIES_PART_2,
] as const satisfies readonly SceneBookEntry[];
