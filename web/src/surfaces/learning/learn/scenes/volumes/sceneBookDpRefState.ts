import type { SceneBookEntry } from '../sceneBookTypes';
import { DP_REF_STATE_SCENE_ENTRIES_PART_1 } from './sceneBookDpRefStatePart1';
import { DP_REF_STATE_SCENE_ENTRIES_PART_2 } from './sceneBookDpRefStatePart2';

/**
 * The half of the reference-table volume where the state stops being an index.
 * A booth pair, a base-3 occupancy word, a (position, speed) tuple, two suffix
 * cursors, a stack of indices, a padded corner table: each one is a table whose
 * row heading has to be invented before a single cell can be filled.
 */

/** Reference tables whose state is a booth, a mask, a pair or a corner. */
export const DP_REF_STATE_SCENE_ENTRIES = [
  ...DP_REF_STATE_SCENE_ENTRIES_PART_1,
  ...DP_REF_STATE_SCENE_ENTRIES_PART_2,
] as const satisfies readonly SceneBookEntry[];
