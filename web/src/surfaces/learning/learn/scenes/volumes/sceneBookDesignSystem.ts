import type { SceneBookEntry } from '../sceneBookTypes';
import { DESIGN_SYSTEM_SCENE_ENTRIES_PART_1 } from './sceneBookDesignSystemPart1';
import { DESIGN_SYSTEM_SCENE_ENTRIES_PART_2 } from './sceneBookDesignSystemPart2';

/**
 * Design answers are never one structure. A stack mirrors a nesting so a clock
 * can be read at both ends of it; a trie indexes a map that already holds the
 * truth; a counter feeds two mirrored ledgers. Every scene below keeps both
 * halves in one picture, because the bug is always in the seam between them.
 */

/** Two structures, one invariant: stacks that hold clocks, tries that index maps. */
export const DESIGN_SYSTEM_SCENE_ENTRIES = [
  ...DESIGN_SYSTEM_SCENE_ENTRIES_PART_1,
  ...DESIGN_SYSTEM_SCENE_ENTRIES_PART_2,
] as const satisfies readonly SceneBookEntry[];
