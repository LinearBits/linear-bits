import type { SceneBookEntry } from '../sceneBookTypes';
import { TREE_SCENE_ENTRIES_SHAPE2_PART_1 } from './sceneBookTreesShape2Part1';
import { TREE_SCENE_ENTRIES_SHAPE2_PART_2 } from './sceneBookTreesShape2Part2';

/**
 * The royal court, second bench: containment and mirroring, the letter-barred
 * path, the two doubly linked conversions, the two balanced builds, and the two
 * codecs.
 *
 * A tree here is a court — a root, children below it, an ancestry line back up,
 * and levels that hold a whole generation. Every scene in this file is chosen to
 * show the one shape its algorithm actually cares about: where the visit falls
 * relative to the children, where a generation ends, which pair is being
 * compared, or which token holds a place that would otherwise slip.
 *
 * Two families sit next to the shape clinic on purpose. The conversion workshop
 * relinks the very same nodes into a chain — so the carriage-and-coupling cast
 * from the linked-list volume is borrowed wholesale, because the picture really
 * is the same one. The codec vault writes a marker for every missing child, and
 * the two variants differ only in the order the markers are read: a queue of
 * parents served from the front, or one cursor walking a preorder stream.
 */

/** Trees, second shape bench: containment, mirrors, conversions and codecs. */
export const TREE_SCENE_ENTRIES_SHAPE2 = [
  ...TREE_SCENE_ENTRIES_SHAPE2_PART_1,
  ...TREE_SCENE_ENTRIES_SHAPE2_PART_2,
] as const satisfies readonly SceneBookEntry[];
