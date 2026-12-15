import { catalogAssetUrl, catalogEntry } from '@linearbits/shared/assets';
import { CATALOG_MANIFEST } from '@linearbits/shared/assets/catalog-manifest-full';
import { describe, expect, it } from 'vitest';

import { MIND_MAP_ATLAS_TABS } from '../mindMapAtlasData';
import {
  getMindMapMemoryScene,
  mindMapMemoryAssetPath,
  mindMapMemoryLogicalPath,
  mindMapMemorySceneKey,
  MIND_MAP_MEMORY_SCENES,
} from './mindMapMemoryScenes';

describe('mindMapMemoryScenes', () => {
  it('covers every atlas branch exactly once', () => {
    const atlasKeys = MIND_MAP_ATLAS_TABS.flatMap((tab) =>
      tab.branches.map((branch) => mindMapMemorySceneKey(tab.id, branch.id)),
    );
    const sceneKeys = MIND_MAP_MEMORY_SCENES.map((scene) =>
      mindMapMemorySceneKey(scene.tabId, scene.branchId),
    );

    expect(MIND_MAP_MEMORY_SCENES).toHaveLength(88);
    expect(new Set(sceneKeys)).toHaveLength(88);
    expect([...sceneKeys].sort()).toEqual([...atlasKeys].sort());
  });

  it('provides complete scene copy', () => {
    for (const scene of MIND_MAP_MEMORY_SCENES) {
      const fields = [
        scene.sceneName,
        scene.room,
        scene.cast,
        scene.metaphor,
        scene.recall,
        scene.spotCue,
        scene.moveCue,
        scene.accent,
      ];
      expect(
        fields.every((value) => value.trim().length > 0),
        `${scene.tabId}/${scene.branchId}`,
      ).toBe(true);
    }
  });

  it('indexes scenes by tab and branch', () => {
    for (const scene of MIND_MAP_MEMORY_SCENES) {
      expect(getMindMapMemoryScene(scene.tabId, scene.branchId)).toBe(scene);
    }
    expect(getMindMapMemoryScene('arrays', 'missing')).toBeUndefined();
    expect(getMindMapMemoryScene('__proto__', 'sweep')).toBeUndefined();
    expect(getMindMapMemoryScene('arrays', '__proto__')).toBeUndefined();
  });

  it('resolves every scene to a catalog CDN URL with a committed entry', () => {
    for (const scene of MIND_MAP_MEMORY_SCENES) {
      const logical = mindMapMemoryLogicalPath(scene.tabId, scene.branchId);
      expect(catalogEntry(logical), logical).toBeTruthy();
      // Byte counts are publish provenance, not runtime data — the browser
      // manifest no longer carries them, so assert against the full one.
      const published = CATALOG_MANIFEST.assets[logical];
      expect(published, logical).toBeTruthy();
      expect(published!.bytes, logical).toBeGreaterThan(20_000);
      expect(published!.bytes, logical).toBeLessThan(500_000);
      expect(mindMapMemoryAssetPath(scene.tabId, scene.branchId)).toBe(catalogAssetUrl(logical));
    }
  });
});
