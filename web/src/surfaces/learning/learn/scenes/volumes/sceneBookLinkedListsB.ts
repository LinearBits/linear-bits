import type { SceneBookEntry } from '../sceneBookTypes';
import { LINKED_LIST_SCENE_ENTRIES_B_PART_1 } from './sceneBookLinkedListsBPart1';
import { LINKED_LIST_SCENE_ENTRIES_B_PART_2 } from './sceneBookLinkedListsBPart2';

/**
 * Linked lists, second half: the runners, the mergers and the cloners.
 *
 * The volume's cast is a row of carriages coupled by next pointers. You may
 * only hold a handle on a carriage you have already reached, a dummy head
 * protects the front, and a coupling once relinked cannot be walked back — so
 * every scene here is a state a single forward walk genuinely arrives at, on
 * one small traced example per problem.
 *
 * Tokens are reused only where the picture is honestly theirs: 'tortoise-hare',
 * 'cycle-loop' and 'reset-and-meet' mean exactly what they say in a chain, and
 * the merge family really is an ordered path zipped by a zipper beam. Nothing
 * from the array workshop is borrowed — no penguins, no crates.
 *
 * `prep-linked-lists-merge-k-sorted-lists` is absent because one problem may only
 * hold one spread and its spread lives in the heaps volume — although that spread
 * now teaches the primary pairwise rounds of dummy-head zips, this family's own
 * mechanism, rather than the heap of heads.
 */

/** Linked lists: two runners, the merge lane, and the two ways to clone a maze. */
export const LINKED_LIST_SCENE_ENTRIES_B = [
  ...LINKED_LIST_SCENE_ENTRIES_B_PART_1,
  ...LINKED_LIST_SCENE_ENTRIES_B_PART_2,
] as const satisfies readonly SceneBookEntry[];
