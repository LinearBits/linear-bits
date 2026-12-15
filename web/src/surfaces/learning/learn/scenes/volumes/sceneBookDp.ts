import { DP_CHOICE_SCENE_ENTRIES } from './sceneBookDpChoice';
import { DP_GRID_SCENE_ENTRIES } from './sceneBookDpGrid';
import { DP_GROWTH_SCENE_ENTRIES } from './sceneBookDpGrowth';
import { DP_LOOM_SCENE_ENTRIES } from './sceneBookDpLoom';
import { DP_MACHINE_SCENE_ENTRIES } from './sceneBookDpMachine';
import { DP_RANGE_SCENE_ENTRIES } from './sceneBookDpRange';
import { DP_STATE_SCENE_ENTRIES } from './sceneBookDpState';
import type { SceneBookEntry } from '../sceneBookTypes';

/** Dynamic programming volume, in memory-palace family order. */
export const DP_SCENE_ENTRIES: readonly SceneBookEntry[] = [
  ...DP_STATE_SCENE_ENTRIES,
  ...DP_CHOICE_SCENE_ENTRIES,
  ...DP_GRID_SCENE_ENTRIES,
  ...DP_LOOM_SCENE_ENTRIES,
  ...DP_RANGE_SCENE_ENTRIES,
  ...DP_GROWTH_SCENE_ENTRIES,
  ...DP_MACHINE_SCENE_ENTRIES,
];
