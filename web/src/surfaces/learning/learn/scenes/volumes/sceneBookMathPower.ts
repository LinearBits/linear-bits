import type { SceneBookEntry } from '../sceneBookTypes';
import { MATH_POWER_SCENE_ENTRIES_PART_1 } from './sceneBookMathPowerPart1';
import { MATH_POWER_SCENE_ENTRIES_PART_2 } from './sceneBookMathPowerPart2';

/**
 * Powers, points and sampling: the exponent is a bit string, the distance is a
 * square with the root thrown away, the angle is a dial that runs twice, and a
 * random pick is a row of equal cubbies whose count includes both ends. Every
 * page here trades a loop for arithmetic that already knows the answer.
 */

/** Fold the exponent, square the distance, run the dial twice, count both ends. */
export const MATH_POWER_SCENE_ENTRIES = [
  ...MATH_POWER_SCENE_ENTRIES_PART_1,
  ...MATH_POWER_SCENE_ENTRIES_PART_2,
] as const satisfies readonly SceneBookEntry[];
