import type { SceneBookEntry } from '../sceneBookTypes';
import { LINKED_LIST_SCENE_ENTRIES_A_PART_1 } from './sceneBookLinkedListsAPart1';
import { LINKED_LIST_SCENE_ENTRIES_A_PART_2 } from './sceneBookLinkedListsAPart2';

/**
 * The coupling yard, part one: reversal, the dummy-head zip, the splice bench,
 * the single-pass walk and the ring.
 *
 * A list here is a row of carriages joined by couplings. You may only hold a
 * handle on a carriage you have already reached, which is why every scene shows
 * the handles as pins rather than indices; a dummy carriage in front of the head
 * saves the first group and the first digit from a special case; and a coupling,
 * once relinked, cannot be walked back — so the saved successor in a reversal is
 * the only thing standing between the algorithm and a lost tail.
 *
 * The volume borrows no other cast wholesale. Tokens from elsewhere appear only
 * where the picture is genuinely the same one: two lists walked in step really
 * are twin lanes, a stack of banked returns really is innermost-on-top, and a
 * ring of sorted values really does have exactly one seam that runs downhill.
 */

/** Linked lists A: reversal, the dummy-head zip, the splice bench, the walk, the ring. */
export const LINKED_LIST_SCENE_ENTRIES_A = [
  ...LINKED_LIST_SCENE_ENTRIES_A_PART_1,
  ...LINKED_LIST_SCENE_ENTRIES_A_PART_2,
] as const satisfies readonly SceneBookEntry[];
