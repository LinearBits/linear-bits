import type { SceneBookEntry } from '../sceneBookTypes';
import { MATH_BASES_SCENE_ENTRIES_PART_1 } from './sceneBookMathBasesPart1';
import { MATH_BASES_SCENE_ENTRIES_PART_2 } from './sceneBookMathBasesPart2';

/**
 * Bases, carries and symbol tables: a column is a place value, a carry is a
 * pebble owed to the column on its left, and every answer here is built from
 * the right and read from the left. The base itself only ever shows up twice —
 * once in the mod that emits a digit and once in the divide that moves on.
 */

/** Digits, carries and symbol tables: build from the right, read from the left. */
export const MATH_BASES_SCENE_ENTRIES = [
  ...MATH_BASES_SCENE_ENTRIES_PART_1,
  ...MATH_BASES_SCENE_ENTRIES_PART_2,
] as const satisfies readonly SceneBookEntry[];
