import type { SceneBookEntry } from '../sceneBookTypes';
import { DESIGN_STREAM_SCENE_ENTRIES_PART_1 } from './sceneBookDesignStreamPart1';
import { DESIGN_STREAM_SCENE_ENTRIES_PART_2 } from './sceneBookDesignStreamPart2';

/**
 * Ten designs that survive between calls. A stream keeps its place with a
 * bookmark and a tin of crumbs, a pick turns weights into a ruler of tickets,
 * and a lazy heap lets stale slips ride on top until a second structure — a
 * map, a free rack, a clock — refuses to confirm them. In every one of them the
 * object owns two things and the whole correctness argument is the promise
 * those two make to each other while nobody is looking.
 */

/** Streams, picks and lazy heaps: what the object still owns after it returns. */
export const DESIGN_STREAM_SCENE_ENTRIES = [
  ...DESIGN_STREAM_SCENE_ENTRIES_PART_1,
  ...DESIGN_STREAM_SCENE_ENTRIES_PART_2,
] as const satisfies readonly SceneBookEntry[];
