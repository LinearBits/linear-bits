import { STRING_SCENE_ENTRIES_COUNTING1 } from './sceneBookStringsCounting1';
import { STRING_SCENE_ENTRIES_COUNTING2 } from './sceneBookStringsCounting2';
import { STRING_SCENE_ENTRIES_PARSING1 } from './sceneBookStringsParsing1';
import { STRING_SCENE_ENTRIES_PARSING2 } from './sceneBookStringsParsing2';
import type { SceneBookEntry } from '../sceneBookTypes';

/** Strings volume: the counter vault and window carriage, then mirrors, parsers and transforms. */
export const STRING_SCENE_ENTRIES: readonly SceneBookEntry[] = [
  ...STRING_SCENE_ENTRIES_COUNTING1,
  ...STRING_SCENE_ENTRIES_COUNTING2,
  ...STRING_SCENE_ENTRIES_PARSING1,
  ...STRING_SCENE_ENTRIES_PARSING2,
];
