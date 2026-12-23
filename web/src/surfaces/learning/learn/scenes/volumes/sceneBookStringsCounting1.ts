import type { SceneBookEntry } from '../sceneBookTypes';
import { STRING_SCENE_ENTRIES_COUNTING1_PART_1 } from './sceneBookStringsCounting1Part1';
import { STRING_SCENE_ENTRIES_COUNTING1_PART_2 } from './sceneBookStringsCounting1Part2';

/**
 * The typesetter's workshop, counter-vault wing: a wall of letter tallies, a
 * transform bench where the answer is rebuilt rather than edited, and shelves
 * keyed by whatever survives rearranging. Every scene here is a moment the
 * algorithm genuinely reaches, on one small worked example per problem.
 *
 * These eight problems all answer with a key or a count computed over whole
 * words, so the vocabulary is the vault's: letter masks, censuses that survive
 * rearranging, gap keys, tallies spent as they are emitted, an unlisted tail,
 * and one shared pile that judges every candidate without ever being spent.
 * Tokens from other volumes appear only where the picture is genuinely theirs —
 * a lookup that really is a hash map, a shelf that answers as a whole, a slot
 * that holds a net change rather than a total, two lanes walked in step.
 */

/** Strings, counter-vault wing: masks, tallies, censuses and gap keys. */
export const STRING_SCENE_ENTRIES_COUNTING1 = [
  ...STRING_SCENE_ENTRIES_COUNTING1_PART_1,
  ...STRING_SCENE_ENTRIES_COUNTING1_PART_2,
] as const satisfies readonly SceneBookEntry[];
