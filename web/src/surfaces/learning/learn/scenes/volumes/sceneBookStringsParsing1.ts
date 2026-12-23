import type { SceneBookEntry } from '../sceneBookTypes';
import { STRING_SCENE_ENTRIES_PARSING1_PART_1 } from './sceneBookStringsParsing1Part1';
import { STRING_SCENE_ENTRIES_PARSING1_PART_2 } from './sceneBookStringsParsing1Part2';

/**
 * The typesetter's workshop: letters standing in a line, mirror pairs read
 * from both ends, a parser desk of flags each spendable once, runs opened and
 * closed as the letter changes, and a transform bench where the answer is
 * appended to a fresh buffer rather than edited in place. Every scene here is
 * a state the algorithm genuinely reaches on one small worked example —
 * "noon" punctuated, "cbbd", "abcb", "())((", "a)b(c", "1101", "aaabbc",
 * "2e-3", the flower/flow/flight column scan, the four-word prefix archive, a
 * sixteen-column measure, and "cars".
 *
 * Tokens are borrowed from other volumes only where the picture is honestly
 * the same one: an interval table really is filled width-first, unclosed
 * openers really do stack innermost on top, a carry really is a debt owed to
 * the next position, and a trie node really is the prefix consumed so far.
 */

/** Strings: the mirror hall, the parser desk, and the prefix archive. */
export const STRING_SCENE_ENTRIES_PARSING1 = [
  ...STRING_SCENE_ENTRIES_PARSING1_PART_1,
  ...STRING_SCENE_ENTRIES_PARSING1_PART_2,
] as const satisfies readonly SceneBookEntry[];
