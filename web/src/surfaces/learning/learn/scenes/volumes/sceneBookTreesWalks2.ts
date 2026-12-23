import type { SceneBookEntry } from '../sceneBookTypes';
import { TREE_SCENE_ENTRIES_WALKS2_PART_1 } from './sceneBookTreesWalks2Part1';
import { TREE_SCENE_ENTRIES_WALKS2_PART_2 } from './sceneBookTreesWalks2Part2';

/**
 * The royal court, part two: the column walks and the level sweeps.
 *
 * A tree here is a court — one root, children below, and a level that holds a
 * whole generation at once. Every scene in this file has to show the shape the
 * algorithm actually cares about, which for these eight problems is one of two
 * things: where a node lands sideways (its column, counted right minus left down
 * the root path), or where one generation ends and the next begins.
 *
 * So the pictures divide the same way. `binary-tree` draws the court itself and
 * pins each node's column or its visibility under it; `layers` draws the
 * generation line as a line, one level per lane; `queue` draws the level whose
 * size is read before it drains, with the children that arrive too late to be
 * counted sitting visibly behind it. The two vertical-order problems agree on
 * every tree until two nodes share a cell, so the sorted-ties volume is drawn on
 * a row-and-column plane where that collision is a single square.
 *
 * Tokens are borrowed only where the picture is honestly the same one: a column
 * shelf really does answer with everything sharing its key, a zigzag write really
 * does land on the mirror position, a row really does turn with the parity of its
 * level, and the next pointers of `populate-next` really are couplings.
 */

/** Trees, walks two: columns counted sideways, and generations swept one at a time. */
export const TREE_SCENE_ENTRIES_WALKS2 = [
  ...TREE_SCENE_ENTRIES_WALKS2_PART_1,
  ...TREE_SCENE_ENTRIES_WALKS2_PART_2,
] as const satisfies readonly SceneBookEntry[];
