import type { SceneBookEntry } from '../sceneBookTypes';
import { DP_REF_TABLE_SCENE_ENTRIES_PART_1 } from './sceneBookDpRefTablePart1';
import { DP_REF_TABLE_SCENE_ENTRIES_PART_2 } from './sceneBookDpRefTablePart2';

/**
 * The reference tables: ledgers that count instead of scoring, spans pulled
 * from both ends, and rails whose every rung interviews the rungs behind it.
 * Each spread argues about the one decision that makes its table correct —
 * which loop sits outside, which span seals first, which order the words are
 * visited in — because the recurrence itself is never the hard part.
 */
export const DP_REF_TABLE_SCENE_ENTRIES = [
  ...DP_REF_TABLE_SCENE_ENTRIES_PART_1,
  ...DP_REF_TABLE_SCENE_ENTRIES_PART_2,
] as const satisfies readonly SceneBookEntry[];
