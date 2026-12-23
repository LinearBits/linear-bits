import type { SceneBookEntry } from '../sceneBookTypes';
import { BACKTRACK_CHOOSE_SCENE_ENTRIES_PART_1 } from './sceneBookBacktrackChoosePart1';
import { BACKTRACK_CHOOSE_SCENE_ENTRIES_PART_2 } from './sceneBookBacktrackChoosePart2';

/**
 * The choosing corridor. Every problem here is one recursion with one loop, and
 * the only thing that ever changes is the rule at the fork: a fixed row, a
 * forward-only turnstile, a swap that must be swapped back, a twin door that
 * stays shut, or two counters that make a validity check unnecessary. The
 * pictures are drawn so those five rules cannot be mistaken for each other.
 */

/** Backtracking: ten forks, ten different rules about which door may be opened. */
export const BACKTRACK_CHOOSE_SCENE_ENTRIES = [
  ...BACKTRACK_CHOOSE_SCENE_ENTRIES_PART_1,
  ...BACKTRACK_CHOOSE_SCENE_ENTRIES_PART_2,
] as const satisfies readonly SceneBookEntry[];
