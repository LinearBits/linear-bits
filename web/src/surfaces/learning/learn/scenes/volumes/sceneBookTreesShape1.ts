import type { SceneBookEntry } from '../sceneBookTypes';
import { TREE_SCENE_ENTRIES_SHAPE1_PART_1 } from './sceneBookTreesShape1Part1';
import { TREE_SCENE_ENTRIES_SHAPE1_PART_2 } from './sceneBookTreesShape1Part2';

/**
 * The shape clinic, part one: the measuring recursions.
 *
 * A tree here is a royal court — a root, children below it, an ancestry line
 * back up, and levels that hold a whole generation. Every problem in this file
 * measures the court's shape with one post-order pass, so each scene has to say
 * *when* the visit happens relative to the children: a node is scored only after
 * both sides have finished, and the single number it hands back is what its
 * parent is allowed to build on.
 *
 * That is also why the pictures alternate between the tree itself and the thing
 * the tree hands upward. A binary-tree plate shows the shape and the bend; a
 * `layers` plate cuts the same tree into generations; a `chain` or a `rail`
 * shows the one value that climbs the ancestry line while the two-branch answer
 * stays behind in a global.
 *
 * The vocabulary is the tree vocabulary: a height measured up from the farthest
 * leaf, a path that turns at exactly one node, a running top two over a child
 * list, a −1 that is a verdict rather than a measurement. A few tokens come from
 * elsewhere, and only where the picture is genuinely the same one: a global
 * maximum really is a best-so-far lantern, a height used to file a node really is
 * a count used as a shelf index, a link banked before it is overwritten really is
 * a saved successor, and a level-order walk that enqueues its nils really is a
 * queue whose front is served first.
 */

/** Trees, shape clinic A: the recursions that measure a court and report upward. */
export const TREE_SCENE_ENTRIES_SHAPE1 = [
  ...TREE_SCENE_ENTRIES_SHAPE1_PART_1,
  ...TREE_SCENE_ENTRIES_SHAPE1_PART_2,
] as const satisfies readonly SceneBookEntry[];
