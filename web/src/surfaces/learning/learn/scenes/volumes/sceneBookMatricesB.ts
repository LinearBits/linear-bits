import type { SceneBookEntry } from '../sceneBookTypes';
import { MATRIX_SCENE_ENTRIES_B_PART_1 } from './sceneBookMatricesBPart1';
import { MATRIX_SCENE_ENTRIES_B_PART_2 } from './sceneBookMatricesBPart2';

/**
 * The walled city block, second half: the transform workshop where the border
 * lanes are borrowed and the rings turn a quarter lap, the flood field where a
 * walk stamps cells and pops them again, and the path greenhouse where each cell
 * answers one question about how far it can climb.
 *
 * Vocabulary is claimed, not borrowed: `grid-scan` and `flood-sink` appear only
 * where the mechanism really is a row-major scan or a flood fill, and the DP
 * table tokens (`parent-cells`, `diagonal-parent`, `table-maximum`,
 * `named-state`, `sealed-cell`) only where a cell really does read sealed
 * neighbours out of a table. The matrix tokens now carry the pictures that used
 * to be stood in for: `marker-lane` and `saved-border-verdict` for the borrowed
 * border, `ring-lap` and `transpose-flip` for the quarter turn, `row-relation`
 * for same-or-opposite, `eight-neighbours` for the corner-joined flood,
 * `path-backtrack` and `board-restore` for push-branch-pop, `strict-uphill` for
 * the acyclic climb, and `four-direction-counters` with `anti-diagonal-parent`
 * for the four runs meeting at a cell.
 */

/** Matrices, part two: the transform workshop, the flood field, the path greenhouse. */
export const MATRIX_SCENE_ENTRIES_B = [
  ...MATRIX_SCENE_ENTRIES_B_PART_1,
  ...MATRIX_SCENE_ENTRIES_B_PART_2,
] as const satisfies readonly SceneBookEntry[];
