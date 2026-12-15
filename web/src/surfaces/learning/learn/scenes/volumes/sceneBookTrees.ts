import { TREE_SCENE_ENTRIES_BST1 } from './sceneBookTreesBst1';
import { TREE_SCENE_ENTRIES_BST2 } from './sceneBookTreesBst2';
import { TREE_SCENE_ENTRIES_SHAPE1 } from './sceneBookTreesShape1';
import { TREE_SCENE_ENTRIES_SHAPE2 } from './sceneBookTreesShape2';
import { TREE_SCENE_ENTRIES_WALKS1 } from './sceneBookTreesWalks1';
import { TREE_SCENE_ENTRIES_WALKS2 } from './sceneBookTreesWalks2';
import type { SceneBookEntry } from '../sceneBookTypes';

/** Trees volume: walks and levels, then the BST and ancestry court, then shape and codecs. */
export const TREE_SCENE_ENTRIES: readonly SceneBookEntry[] = [
  ...TREE_SCENE_ENTRIES_WALKS1,
  ...TREE_SCENE_ENTRIES_WALKS2,
  ...TREE_SCENE_ENTRIES_BST1,
  ...TREE_SCENE_ENTRIES_BST2,
  ...TREE_SCENE_ENTRIES_SHAPE1,
  ...TREE_SCENE_ENTRIES_SHAPE2,
];
