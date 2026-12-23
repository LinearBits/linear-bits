import type { SceneBookEntry } from '../sceneBookTypes';
import { INTERVAL_SCENE_ENTRIES_PART_1 } from './sceneBookIntervalsPart1';
import { INTERVAL_SCENE_ENTRIES_PART_2 } from './sceneBookIntervalsPart2';

/**
 * Spans on one timeline. Every interval problem is decided by two questions —
 * which order the spans are read in, and which single endpoint is still open —
 * so each spread fixes the sort first and then names the one number carried
 * across the scan: the open right edge, the last accepted end, the earliest
 * unmatched departure, or the maximum of the active heights.
 */

/** Intervals: fix the order, then carry exactly one endpoint across the scan. */
export const INTERVAL_SCENE_ENTRIES = [
  ...INTERVAL_SCENE_ENTRIES_PART_1,
  ...INTERVAL_SCENE_ENTRIES_PART_2,
] as const satisfies readonly SceneBookEntry[];
