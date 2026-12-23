import type { SceneBookEntry } from '../sceneBookTypes';
import { GRAPH_SETS_SCENE_ENTRIES_PART_1 } from './sceneBookGraphSetsPart1';
import { GRAPH_SETS_SCENE_ENTRIES_PART_2 } from './sceneBookGraphSetsPart2';

/**
 * The graphs that are really bookkeeping. Five of these never traverse anything:
 * they hang roots under roots and read one slot. Two peel an order off a board,
 * and two are arithmetic on the row lengths of an adjacency list. What every
 * spread here teaches is where the answer is *stored* — on a root, on a counter,
 * on a row — and what it costs to read it from the wrong place.
 */

/** Roots, counters and row lengths: the graphs you answer without walking them. */
export const GRAPH_SETS_SCENE_ENTRIES = [
  ...GRAPH_SETS_SCENE_ENTRIES_PART_1,
  ...GRAPH_SETS_SCENE_ENTRIES_PART_2,
] as const satisfies readonly SceneBookEntry[];
