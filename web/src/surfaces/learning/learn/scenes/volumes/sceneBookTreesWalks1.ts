import type { SceneBookEntry } from '../sceneBookTypes';
import { TREE_SCENE_ENTRIES_WALKS1_PART_1 } from './sceneBookTreesWalks1Part1';
import { TREE_SCENE_ENTRIES_WALKS1_PART_2 } from './sceneBookTreesWalks1Part2';

/**
 * The royal court, part one: the four traversal orders, the two iterative
 * stacks, the succession line, the path buffer, the leaves, the subtree total
 * and the column sweep.
 *
 * A tree here is a court: one root, children below it, an ancestry line back up,
 * and levels that hold a whole generation. Every scene in this file has to show
 * the thing the algorithm actually turns on — for a depth-first order, *when*
 * the node speaks relative to its two child calls; for an iterative walk, which
 * ancestors are still unclosed on the stack; for succession, that a whole line
 * of descent lands before any younger sibling; for the column sweep, that the
 * column is a running net of right steps minus left steps. A tree drawn with no
 * such distinction would be a wasted picture, so no scene here draws one.
 *
 * Tokens are borrowed from elsewhere only where the picture is honestly the
 * same one. An explicit stack really does hold unclosed work with only its top
 * plate reachable, each node entering once and leaving once. The monarch really
 * is the unpointed slot, the one name that is never anyone's destination. An
 * n-ary postorder written by prepending really does place every node after
 * everything downstream of it. Everything the court owns outright — the visit
 * slot and which side of the child calls it sits on, the left spine, the answer
 * a subtree hands upward, the copy taken where both children are absent, the
 * column key of right steps minus left steps — is named with its own word.
 */

/** Trees, walks one: the visit slot, the two iterative stacks, and the column sweep. */
export const TREE_SCENE_ENTRIES_WALKS1 = [
  ...TREE_SCENE_ENTRIES_WALKS1_PART_1,
  ...TREE_SCENE_ENTRIES_WALKS1_PART_2,
] as const satisfies readonly SceneBookEntry[];
