import type { SceneBookEntry } from '../sceneBookTypes';
import { MATH_BITS_SCENE_ENTRIES_PART_1 } from './sceneBookMathBitsPart1';
import { MATH_BITS_SCENE_ENTRIES_PART_2 } from './sceneBookMathBitsPart2';

/**
 * A number laid out as a row of lamps. Everything in this volume is one of three
 * moves on that row: read the right-hand lamp, snuff the lowest lit one with the
 * borrow in n − 1, or lay two rows on top of each other so matching lamps cancel
 * and only the disagreements survive. The last two pages leave the lamps behind
 * for the same habit in arithmetic — an answer that is a line of algebra rather
 * than a loop.
 */

/** Lamps and bits: read one lamp, snuff the lowest, or cancel two rows against each other. */
export const MATH_BITS_SCENE_ENTRIES = [
  ...MATH_BITS_SCENE_ENTRIES_PART_1,
  ...MATH_BITS_SCENE_ENTRIES_PART_2,
] as const satisfies readonly SceneBookEntry[];
