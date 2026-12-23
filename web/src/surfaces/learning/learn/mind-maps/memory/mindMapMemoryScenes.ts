import {
  mindMapMemoryLogicalPath as sharedMindMapMemoryLogicalPath,
  mindMapMemoryUrl,
} from '@linearbits/shared/assets';
import { MIND_MAP_MEMORY_SCENES_PART_A } from './mindMapMemoryScenesPartA';
import { MIND_MAP_MEMORY_SCENES_PART_B } from './mindMapMemoryScenesPartB';
import { MIND_MAP_MEMORY_SCENES_PART_C } from './mindMapMemoryScenesPartC';
import type { MindMapMemoryScene, MindMapMemorySceneKey } from './mindMapMemorySceneTypes';

export type { MindMapMemoryScene, MindMapMemorySceneKey };

/** Logical catalog path for a mind-map memory scene webp. */
export function mindMapMemoryLogicalPath(tabId: string, branchId: string): string {
  return sharedMindMapMemoryLogicalPath(tabId, branchId);
}

/** Absolute CDN URL for a mind-map memory scene webp. */
export function mindMapMemoryAssetPath(tabId: string, branchId: string): string {
  return mindMapMemoryUrl(tabId, branchId);
}

export function mindMapMemorySceneKey(tabId: string, branchId: string): MindMapMemorySceneKey {
  return `${tabId}/${branchId}` as MindMapMemorySceneKey;
}

export const MIND_MAP_MEMORY_SCENES: readonly MindMapMemoryScene[] = [
  ...MIND_MAP_MEMORY_SCENES_PART_A,
  ...MIND_MAP_MEMORY_SCENES_PART_B,
  ...MIND_MAP_MEMORY_SCENES_PART_C,
];

const SCENE_BY_KEY: ReadonlyMap<string, MindMapMemoryScene> = new Map(
  MIND_MAP_MEMORY_SCENES.map((scene) => [
    mindMapMemorySceneKey(scene.tabId, scene.branchId),
    scene,
  ]),
);

export function getMindMapMemoryScene(
  tabId: string,
  branchId: string,
): MindMapMemoryScene | undefined {
  if (!tabId || !branchId) return undefined;
  if (tabId === '__proto__' || branchId === '__proto__') return undefined;
  return SCENE_BY_KEY.get(mindMapMemorySceneKey(tabId, branchId));
}
