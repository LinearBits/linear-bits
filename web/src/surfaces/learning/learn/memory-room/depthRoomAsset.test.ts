import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  catalogAssetUrl,
  catalogEntry,
  catalogLogicalPaths,
} from '@linearbits/shared/assets/catalog';
import { depthRoomAsset } from './depthRoomAsset';
import {
  localAuthorBeastDepthRoomSummaries,
  localCourseDepthRoomSummaries,
  localDesignDepthRoomSummaries,
  localPracticeDepthRoomSummaries,
  localProblemSecondSolutionRoom,
} from './localAuthorBeastDepthRooms';
import { ARRAYS_SECOND_SOLUTION_SEEDS } from './localArraysSecondSolutionSeeds';

const brunoPath = '/assets/memory-scene-previews/union-find-kruskal-bruno-v5-rug-2026-10-29.png';
const logicalPath = 'memory-room-previews/union-find-kruskal-bruno-v5-rug-2026-10-29.png';

afterEach(() => vi.unstubAllEnvs());

describe('published depth room assets', () => {
  it('uses the selected source locally and the hashed catalog object in a release build', () => {
    const local = depthRoomAsset(brunoPath);
    expect(local.imageUrl).toBe(brunoPath);
    expect(local.assetKey).toBe(catalogEntry(logicalPath)?.key);

    vi.stubEnv('DEV', false);
    const shipped = depthRoomAsset(brunoPath);
    expect(shipped.imageUrl).toBe(catalogAssetUrl(logicalPath));
    expect(shipped.imageUrl).toContain('/catalog/memory-room-previews/');
    expect(shipped.imageUrl).toContain('.png');
  });

  it('refuses a draft image with no published manifest entry', () => {
    expect(() =>
      depthRoomAsset('/assets/memory-scene-previews/never-selected-concept-candidate.png'),
    ).toThrow('Unpublished depth room image');
  });

  it('wires every selected primary and alternate image into a local room and the catalog', () => {
    const familyIds = [
      'prep-arrays-two-sum',
      'frequency-counts-core',
      'prep-hash-maps-find-top-k-frequent-elements',
      'subarray-sum-k-core',
      'prep-trees-path-sum-to-k',
      'prep-prefix-sum-continuous-subarray-sum',
    ];
    const alternateRooms = [
      ...Object.keys(ARRAYS_SECOND_SOLUTION_SEEDS),
      'prep-sorting-3sum',
      ...familyIds,
    ].map((itemId) => localProblemSecondSolutionRoom(itemId, itemId));
    expect(alternateRooms).toHaveLength(34);
    expect(alternateRooms.every(Boolean)).toBe(true);
    const summaries = [
      ...localAuthorBeastDepthRoomSummaries(),
      ...localCourseDepthRoomSummaries(),
      ...localDesignDepthRoomSummaries(),
      ...localPracticeDepthRoomSummaries(),
      ...alternateRooms.map((room) => ({ imageUrl: room!.imageUrl })),
    ];
    const selected = new Set(
      summaries.map(({ imageUrl }) => {
        expect(imageUrl).toMatch(/^\/assets\/memory-scene-previews\/[a-z0-9.-]+\.png$/);
        const logicalPath = `memory-room-previews/${imageUrl.split('/').at(-1)}`;
        expect(catalogEntry(logicalPath)).not.toBeNull();
        return logicalPath;
      }),
    );
    expect(
      catalogLogicalPaths()
        .filter((path) => path.startsWith('memory-room-previews/') && !selected.has(path))
        .sort(),
    ).toEqual([
      'memory-room-previews/arrays-two-sum-depth-v5-2026-10-28.png',
      'memory-room-previews/arrays-two-sum-sorted-solution-2-v3-2026-10-28.png',
      'memory-room-previews/arrays-two-sum-sorted-solution-2-v4-2026-11-01.png',
      'memory-room-previews/continuous-subarray-sum-everyday-v6-rug-2026-10-29.png',
      'memory-room-previews/free-frequency-counts-depth-v4-rug-2026-10-29.png',
      'memory-room-previews/hash-maps-top-k-frequent-depth-v6-rug-2026-10-29.png',
      'memory-room-previews/legacy-insertion-sort-lineup-v4-2026-10-28.png',
      'memory-room-previews/legacy-selection-sort-lineup-v4-2026-10-28.png',
      'memory-room-previews/subarray-sum-k-everyday-v4-2026-10-29.png',
      'memory-room-previews/topological-sort-everyday-v4-rug-2026-10-29.png',
      'memory-room-previews/trees-path-sum-k-depth-v5-rug-2026-10-29.png',
    ]);
    expect(selected.size).toBe(419);
  });
});
