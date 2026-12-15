import { catalogAssetUrl } from '@linearbits/shared/assets';
import { describe, expect, it } from 'vitest';

import { PATTERN_MEMORY_SCENE_IDS } from '@/surfaces/learning/learn/studio/notebook/pattern-memory/patternMemoryScenes';

import { dataStructureMemorySceneIdForLesson } from './dataStructureLessonMemoryScenes';

import {
  ALGORITHMS_HOUSE_MEMORY_SCENE_IDS,
  algorithmsHouseGifAssetPath,
  algorithmsHouseVideoAssetPath,
  CANONICAL_MEMORY_SCENE_IMAGE_IDS,
  dataStructuresCabinGifAssetPath,
  dataStructuresCabinVideoAssetPath,
  DATA_STRUCTURES_CABIN_VIDEO_LOGICAL_PATHS,
  DATA_STRUCTURES_CABIN_VIDEO_SCENE_IDS,
  DATA_STRUCTURES_CABIN_MEMORY_SCENE_IDS,
  MEMORY_SCENE_IMAGE_IDS,
  MEMORY_SCENE_LOGICAL_PATHS,
  palaceMemorySceneAssetPath,
  PATTERN_LESSON_MEMORY_SCENE_ALIASES,
  resolveMemorySceneImageId,
  SUPPLEMENTAL_MEMORY_SCENE_IMAGE_IDS,
  SUPPLEMENTAL_PATTERN_MEMORY_SCENE_ALIASES,
} from './palaceMemorySceneAssets';

describe('palaceMemorySceneAssets', () => {
  it('defines the complete 24-room house and 12-room cabin in route order', () => {
    expect(ALGORITHMS_HOUSE_MEMORY_SCENE_IDS).toHaveLength(24);
    expect(DATA_STRUCTURES_CABIN_MEMORY_SCENE_IDS).toHaveLength(12);
    expect(CANONICAL_MEMORY_SCENE_IMAGE_IDS).toHaveLength(36);
    expect(SUPPLEMENTAL_MEMORY_SCENE_IMAGE_IDS).toEqual([
      'directed-cycle-detection',
      'database',
      'tries',
    ]);
    expect(MEMORY_SCENE_IMAGE_IDS).toHaveLength(39);
    expect(new Set(MEMORY_SCENE_IMAGE_IDS)).toHaveLength(39);
    expect(Object.keys(MEMORY_SCENE_LOGICAL_PATHS)).toEqual([...MEMORY_SCENE_IMAGE_IDS]);
    expect(new Set(Object.values(MEMORY_SCENE_LOGICAL_PATHS))).toHaveLength(39);
  });

  it('aliases every canonical pattern lesson to its Algorithms House scene', () => {
    expect(Object.keys(PATTERN_LESSON_MEMORY_SCENE_ALIASES).sort()).toEqual(
      [...PATTERN_MEMORY_SCENE_IDS].sort(),
    );
    expect(Object.values(PATTERN_LESSON_MEMORY_SCENE_ALIASES)).toEqual([
      ...ALGORITHMS_HOUSE_MEMORY_SCENE_IDS,
    ]);

    for (const lessonId of PATTERN_MEMORY_SCENE_IDS) {
      const sceneId = PATTERN_LESSON_MEMORY_SCENE_ALIASES[lessonId];
      expect(resolveMemorySceneImageId(lessonId)).toBe(sceneId);
      expect(palaceMemorySceneAssetPath(lessonId)).toBe(
        catalogAssetUrl(MEMORY_SCENE_LOGICAL_PATHS[sceneId]),
      );
    }
  });

  it('keeps the directed-cycle canvas scene supplemental to the 24 course aliases', () => {
    expect(SUPPLEMENTAL_PATTERN_MEMORY_SCENE_ALIASES).toEqual({
      'pattern-directed-cycle-detection': 'directed-cycle-detection',
    });
    expect(resolveMemorySceneImageId('pattern-directed-cycle-detection')).toBe(
      'directed-cycle-detection',
    );
    expect(palaceMemorySceneAssetPath('pattern-directed-cycle-detection')).toBe(
      catalogAssetUrl('memory-scenes/algorithms-house/directed-cycle-detection.webp'),
    );
    expect(Object.keys(PATTERN_LESSON_MEMORY_SCENE_ALIASES)).toHaveLength(24);
  });

  it('resolves canonical and quest ids without accepting inherited keys', () => {
    expect(resolveMemorySceneImageId('array')).toBe('array');
    expect(resolveMemorySceneImageId('q-two-pointers')).toBe('two-pointers');
    expect(palaceMemorySceneAssetPath('q-two-pointers')).toBe(
      catalogAssetUrl(MEMORY_SCENE_LOGICAL_PATHS['two-pointers']),
    );
    expect(resolveMemorySceneImageId('not-a-scene')).toBeNull();
    expect(resolveMemorySceneImageId('__proto__')).toBeNull();
    expect(resolveMemorySceneImageId('constructor')).toBeNull();
  });

  it('rejects inherited keys on every own-property lookup', () => {
    for (const key of ['constructor', 'toString', '__proto__']) {
      expect(resolveMemorySceneImageId(key), key).toBeNull();
      expect(dataStructuresCabinVideoAssetPath(key), key).toBeNull();
      expect(dataStructureMemorySceneIdForLesson(key), key).toBeNull();
    }
    expect(dataStructureMemorySceneIdForLesson('tries-prefix-paths')).toBe('tries');
  });

  it('resolves every scene id to a catalog CDN URL', () => {
    for (const id of MEMORY_SCENE_IMAGE_IDS) {
      const url = palaceMemorySceneAssetPath(id);
      expect(url, id).toMatch(/\/catalog\/memory-scenes\//);
      expect(url, id).toContain('.webp');
    }
  });

  it('resolves every supplied Cabin video while keeping Dynamic Array image-only', () => {
    expect(DATA_STRUCTURES_CABIN_VIDEO_SCENE_IDS).toHaveLength(11);
    expect(Object.keys(DATA_STRUCTURES_CABIN_VIDEO_LOGICAL_PATHS)).toEqual([
      ...DATA_STRUCTURES_CABIN_VIDEO_SCENE_IDS,
    ]);
    for (const id of DATA_STRUCTURES_CABIN_VIDEO_SCENE_IDS) {
      expect(dataStructuresCabinVideoAssetPath(id), id).toMatch(
        /^\/catalog\/memory-scenes\/.*\.mp4$/,
      );
    }
    expect(dataStructuresCabinVideoAssetPath('dynamic-array')).toBeNull();
    expect(dataStructuresCabinVideoAssetPath('database')).toBe(
      catalogAssetUrl('memory-scenes/data-structures-cabin/database.mp4'),
    );
    expect(dataStructuresCabinVideoAssetPath('tries')).toBe(
      catalogAssetUrl('memory-scenes/data-structures-cabin/tries.mp4'),
    );
  });

  it('resolves cabin gifs only when the catalog has one', () => {
    for (const id of [
      'array',
      'stack',
      'queue',
      'string',
      'linked-list',
      'matrix',
      'binary-search-tree',
      'tries',
      'heap',
      'hash-table',
    ] as const) {
      expect(dataStructuresCabinGifAssetPath(id), id).toBe(
        catalogAssetUrl(`memory-scenes/data-structures-cabin/${id}.gif`),
      );
    }
    expect(dataStructuresCabinGifAssetPath('database')).toBeNull();
  });

  it('resolves algorithms-house gif and video for Backtracking', () => {
    expect(algorithmsHouseGifAssetPath('backtracking')).toBe(
      catalogAssetUrl('memory-scenes/algorithms-house/backtracking.gif'),
    );
    expect(algorithmsHouseVideoAssetPath('backtracking')).toBe(
      catalogAssetUrl('memory-scenes/algorithms-house/backtracking.mp4'),
    );
    expect(algorithmsHouseGifAssetPath('two-pointers')).toBeNull();
    expect(algorithmsHouseVideoAssetPath('two-pointers')).toBeNull();
  });
});
