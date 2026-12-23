import type { SceneBookEntry } from '../sceneBookTypes';
import { BACKTRACK_SHAPE_SCENE_ENTRIES_PART_1 } from './sceneBookBacktrackShapePart1';
import { BACKTRACK_SHAPE_SCENE_ENTRIES_PART_2 } from './sceneBookBacktrackShapePart2';

/**
 * The choosing corridor, shape half: a cut in a string, a sign between two
 * digits, a step onto a tile. Every page here turns on what the *partial*
 * answer still owes — octets left to fill, the operand still held, the cells
 * still wearing chalk — because that is the only thing a branch can be pruned
 * against before it recurses.
 */

/** Cuts, signs and tiles: the branches that are shapes rather than orderings. */
export const BACKTRACK_SHAPE_SCENE_ENTRIES = [
  ...BACKTRACK_SHAPE_SCENE_ENTRIES_PART_1,
  ...BACKTRACK_SHAPE_SCENE_ENTRIES_PART_2,
] as const satisfies readonly SceneBookEntry[];
