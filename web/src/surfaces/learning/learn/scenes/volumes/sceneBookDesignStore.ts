import type { SceneBookEntry } from '../sceneBookTypes';
import { DESIGN_STORE_SCENE_ENTRIES_PART_1 } from './sceneBookDesignStorePart1';
import { DESIGN_STORE_SCENE_ENTRIES_PART_2 } from './sceneBookDesignStorePart2';

/**
 * Two structures, one invariant. Every design in this volume keeps a fast
 * lookup beside an ordered store — a map beside a list, a map beside an array,
 * a stamp beside a page, a counter beside nothing at all — and the whole topic
 * is the discipline of updating both in the same breath. Every trap on these
 * pages is the same trap wearing a different coat: one structure moved, the
 * other left holding a fact that stopped being true.
 */

/** Designs: a map that finds it, a second structure that ranks it, and one rule holding them together. */
export const DESIGN_STORE_SCENE_ENTRIES = [
  ...DESIGN_STORE_SCENE_ENTRIES_PART_1,
  ...DESIGN_STORE_SCENE_ENTRIES_PART_2,
] as const satisfies readonly SceneBookEntry[];
