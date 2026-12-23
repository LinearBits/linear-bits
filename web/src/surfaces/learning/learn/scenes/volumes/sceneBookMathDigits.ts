import type { SceneBookEntry } from '../sceneBookTypes';
import { MATH_DIGITS_SCENE_ENTRIES_PART_1 } from './sceneBookMathDigitsPart1';
import { MATH_DIGITS_SCENE_ENTRIES_PART_2 } from './sceneBookMathDigitsPart2';

/**
 * The decimal workshop: a number is a stack of weighted columns, %10 lifts the
 * rightmost one off and /10 throws its weight away, and every problem here is a
 * decision about what to do with the digit in hand — bank it, push it onto a
 * growing twin, mirror it, or trade it with a heavier column. The counted-loop
 * half of the volume is the same discipline with the digits removed: one pass,
 * one accumulator, and a guard that answers before the loop ever runs.
 */

/** Digits and counters: peel a column, mirror it, trade it, or just count once. */
export const MATH_DIGITS_SCENE_ENTRIES = [
  ...MATH_DIGITS_SCENE_ENTRIES_PART_1,
  ...MATH_DIGITS_SCENE_ENTRIES_PART_2,
] as const satisfies readonly SceneBookEntry[];
