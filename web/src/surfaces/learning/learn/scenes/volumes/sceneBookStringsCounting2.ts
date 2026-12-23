import type { SceneBookEntry } from '../sceneBookTypes';
import { STRING_SCENE_ENTRIES_COUNTING2_PART_1 } from './sceneBookStringsCounting2Part1';
import { STRING_SCENE_ENTRIES_COUNTING2_PART_2 } from './sceneBookStringsCounting2Part2';

/**
 * The typesetter's workshop, second bench: the counter vault where letters are
 * tallied and spent, and the window carriage that stretches over a run of them.
 *
 * Letters live in `labels` throughout — `values` are only ever counts, widths or
 * magnitudes. Each problem is traced on one small worked example, and every spec
 * depicts a state the loop genuinely reaches: the shelf of words waiting on the
 * letter they need, the vault slot falling to nothing mid-note, the blanked
 * column that makes two words collide, the frame pinned at |p|, and the
 * accordion carriage that grows while it must and squeezes while it may.
 */

/** Strings, part two: the counter vault of tallies and the window carriage. */
export const STRING_SCENE_ENTRIES_COUNTING2 = [
  ...STRING_SCENE_ENTRIES_COUNTING2_PART_1,
  ...STRING_SCENE_ENTRIES_COUNTING2_PART_2,
] as const satisfies readonly SceneBookEntry[];
