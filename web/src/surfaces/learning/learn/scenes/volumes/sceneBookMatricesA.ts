import type { SceneBookEntry } from '../sceneBookTypes';
import { MATRIX_SCENE_ENTRIES_A_PART_1 } from './sceneBookMatricesAPart1';
import { MATRIX_SCENE_ENTRIES_A_PART_2 } from './sceneBookMatricesAPart2';

/**
 * The walled city block, first half.
 *
 * A matrix here is a block of cells in rows and columns: a sweep walks them in a
 * fixed order, a live rectangle narrows as bands are sealed off, four bounds
 * retire the moment their leg is walked, and slots run between walls. Every
 * scene is a moment one of these algorithms genuinely reaches, on one small
 * worked example per problem, traced by hand.
 *
 * Tokens are borrowed from other volumes only where the mechanism really is
 * theirs — `grid-scan` for a row-major sweep, `component-count` for a tally that
 * increments once per ship, `two-pan-split` for the median that leaves equal
 * halves, `reverse-scan` for a word read right to left. Everything genuinely
 * matrix-shaped now has its own word: the splitting corner, the sealed band, the
 * live rectangle, the city-block walk, the four walls and the wall retired the
 * moment its leg is walked, the mid-lap re-check, the cell count, the parity
 * turn, the bow, the exact-length slot and the blank that accepts anything.
 */

/** Matrices, first half: the staircase, the Manhattan field, the single pass, the spiral. */
export const MATRIX_SCENE_ENTRIES_A = [
  ...MATRIX_SCENE_ENTRIES_A_PART_1,
  ...MATRIX_SCENE_ENTRIES_A_PART_2,
] as const satisfies readonly SceneBookEntry[];
