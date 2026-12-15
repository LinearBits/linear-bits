import { existsSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { catalogEntry } from '@linearbits/shared/assets/catalog';
import { ALTERNATIVE_APPROACHES } from '../../../../../../packages/anim-animations/src/imported/alternativeApproaches';
import type { MemoryRoomSceneSpec } from './decoder/types';
import {
  localArraysSecondSolutionDepthRoom,
  localArraysSecondSolutionRoom,
  withAuthorBeastDepthScene,
} from './localAuthorBeastDepthRooms';
import { ARRAYS_SECOND_SOLUTION_SEEDS } from './localArraysSecondSolutionSeeds';
import { ARRAYS_DEPTH_ITEM_IDS } from './localCourseDepthInventory';
import { publicImageFile } from './memoryScenePreviews.testSupport';

describe('Arrays second-solution memory rooms', () => {
  it('covers each Arrays door whose first alternate obeys its problem contract', () => {
    const eligible = ARRAYS_DEPTH_ITEM_IDS.filter(
      (id) => id !== 'prep-arrays-self-exclude-product' && id !== 'prep-arrays-two-sum',
    );
    expect(Object.keys(ARRAYS_SECOND_SOLUTION_SEEDS).sort()).toEqual([...eligible].sort());
    expect(localArraysSecondSolutionDepthRoom('prep-arrays-self-exclude-product')).toBeNull();
  });

  it('shows reviewed alternate plates in production and withholds either missing approval', () => {
    const seed = ARRAYS_SECOND_SOLUTION_SEEDS['two-sum-sorted']! as {
      plateApproved?: boolean;
      plateReviewed?: boolean;
    };
    const previousApproved = seed.plateApproved;
    const previousReviewed = seed.plateReviewed;
    vi.stubEnv('DEV', false);
    vi.stubEnv('MODE', 'production');
    try {
      expect(localArraysSecondSolutionRoom('two-sum-sorted', 'Two Sum II')?.imageUrl).toContain(
        '/catalog/',
      );
      seed.plateApproved = false;
      expect(localArraysSecondSolutionRoom('two-sum-sorted', 'Two Sum II')).toBeNull();
      seed.plateApproved = true;
      seed.plateReviewed = false;
      expect(localArraysSecondSolutionRoom('two-sum-sorted', 'Two Sum II')).toBeNull();
    } finally {
      if (previousApproved === undefined) delete seed.plateApproved;
      else seed.plateApproved = previousApproved;
      if (previousReviewed === undefined) delete seed.plateReviewed;
      else seed.plateReviewed = previousReviewed;
      vi.unstubAllEnvs();
    }
  });

  it.each(Object.entries(ARRAYS_SECOND_SOLUTION_SEEDS))(
    '%s retains the first room and selects its exact second method',
    async (itemId, seed) => {
      expect(ALTERNATIVE_APPROACHES[itemId]?.[0]?.id).toBe(seed.approachId);
      const second = localArraysSecondSolutionRoom(itemId, itemId);
      const depth = localArraysSecondSolutionDepthRoom(itemId);
      expect(second?.variant).toContain('2nd Solution');
      expect(second?.approachId).toBe(seed.approachId);
      expect(depth?.plateApproved).toBe(true);
      expect(depth?.plateReviewed).toBe(true);
      const logicalPath = `memory-room-previews/${depth!.imagePath.split('/').at(-1)}`;
      expect(second?.imageLogicalPath).toBe(logicalPath);
      expect(second?.imageAssetKey).toBe(catalogEntry(logicalPath)?.key);
      expect(second?.imageUrl).toBe(depth?.imagePath);
      const platePath = publicImageFile(depth!.imagePath);
      if (platePath) {
        expect(existsSync(platePath)).toBe(true);
        const plate = await sharp(platePath).metadata();
        expect([plate.width, plate.height]).toEqual([depth?.imageWidth, depth?.imageHeight]);
      }
      const scene = withAuthorBeastDepthScene(
        { title: itemId } as MemoryRoomSceneSpec,
        itemId,
        second!.id,
      );
      expect(scene.status).toBe('verified');
      expect(scene.plateAlignment).toBe('aligned');
      expect(scene.facts?.map((fact) => fact.code)).toEqual(seed.stages.map((stage) => stage[2]));
      expect(scene.probe?.means).toBe(seed.invariant);
    },
  );

  it('places revised alternate cues on their pictured mechanics while preserving default pins', () => {
    const pins = (itemId: string) =>
      localArraysSecondSolutionDepthRoom(itemId)?.hotspots.map(({ x, y }) => [x, y]);
    expect(pins('insertion-sort')).toEqual([
      [30, 37],
      [53, 52],
      [67, 78],
    ]);
    expect(pins('merge-sort')).toEqual([
      [50, 13],
      [50, 54],
      [56, 86],
    ]);
    expect(pins('bubble-sort')).toEqual([
      [20, 54],
      [50, 54],
      [80, 54],
    ]);
  });
});
