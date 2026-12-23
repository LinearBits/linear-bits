import type { SceneBookEntry } from '../sceneBookTypes';
import { STRING_SCENE_ENTRIES_PARSING2_PART_1 } from './sceneBookStringsParsing2Part1';
import { STRING_SCENE_ENTRIES_PARSING2_PART_2 } from './sceneBookStringsParsing2Part2';

/**
 * The typesetter's workshop, second parsing shelf: the wrapping table that
 * scores a line's slack, the bench where a replaced string is rebuilt rather
 * than edited, the three letter piles, the minute ring that closes at midnight,
 * the colour runs of the rope, both spellings of "reverse the words", the seam
 * hidden inside s + s, the repeated pass that spells a target, the drifting L
 * and R around their movable blanks, and the stride of two.
 *
 * Every scene is one state the shipped solution genuinely reaches, traced by
 * hand on one small worked example per problem: letters live in `labels`, and
 * `values` carries either a magnitude the archetype actually draws — a cost, a
 * gap, a pile — or, on the cell archetypes that draw no bars, nothing but the
 * count of positions. Tokens are borrowed from other volumes only where the
 * picture is honestly the same: the index pair over two strings really are the
 * twin lanes, the join at midnight really is a wrap seam, a length-n frame over
 * s + s really is a fixed window, a closed colour block really does flush at
 * the end of input, and a stride that lands only on even positions really does
 * halt with nothing ahead.
 */

/** Strings, second parsing shelf: the wrapping table, the transform bench and the drifting blanks. */
export const STRING_SCENE_ENTRIES_PARSING2 = [
  ...STRING_SCENE_ENTRIES_PARSING2_PART_1,
  ...STRING_SCENE_ENTRIES_PARSING2_PART_2,
] as const satisfies readonly SceneBookEntry[];
