import type { SceneBookEntry } from '../sceneBookTypes';
import { HASH_MAP_SCENE_ENTRIES_PART_1 } from './sceneBookHashMapsPart1';
import { HASH_MAP_SCENE_ENTRIES_PART_2 } from './sceneBookHashMapsPart2';

/**
 * The vault of pigeonholes: one slot per key, a tally written inside it, and a
 * clerk who must look before filing. The counting vault builds one tally and
 * then differs only in how it is read; the selection dock finds a rank without
 * ordering anything; the index ledger keeps a map that is walked rather than
 * counted.
 */

/** Slots, tallies and the clerk who looks before filing. */
export const HASH_MAP_SCENE_ENTRIES = [
  ...HASH_MAP_SCENE_ENTRIES_PART_1,
  ...HASH_MAP_SCENE_ENTRIES_PART_2,
] as const satisfies readonly SceneBookEntry[];
