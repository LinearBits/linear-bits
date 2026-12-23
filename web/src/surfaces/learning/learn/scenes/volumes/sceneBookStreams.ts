import type { SceneBookEntry } from '../sceneBookTypes';
import { STREAM_SCENE_ENTRIES_PART_1 } from './sceneBookStreamsPart1';
import { STREAM_SCENE_ENTRIES_PART_2 } from './sceneBookStreamsPart2';

/**
 * The tape that never rewinds: input arrives once, in order, and larger than
 * the memory allowed to hold it. Every scene in this volume is about what stays
 * bounded while the tape runs — one line in the scoop, one token, k crates on
 * the dome, h frames on the stack — and about the moment the read actually
 * happens, which is almost never the moment the caller asks for it.
 */

/** Streams and IO: read once, hold little, and answer from what you kept. */
export const STREAM_SCENE_ENTRIES = [
  ...STREAM_SCENE_ENTRIES_PART_1,
  ...STREAM_SCENE_ENTRIES_PART_2,
] as const satisfies readonly SceneBookEntry[];
