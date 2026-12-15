import { MATRIX_SCENE_ENTRIES_A } from './sceneBookMatricesA';
import { MATRIX_SCENE_ENTRIES_B } from './sceneBookMatricesB';
import type { SceneBookEntry } from '../sceneBookTypes';

/** Matrices volume, in memory-hub family order. */
export const MATRIX_SCENE_ENTRIES: readonly SceneBookEntry[] = [
  ...MATRIX_SCENE_ENTRIES_A,
  ...MATRIX_SCENE_ENTRIES_B,
];
