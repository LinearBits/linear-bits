import { existsSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { ALTERNATIVE_APPROACHES } from '../../../../../../packages/anim-animations/src/imported/alternativeApproaches';
import type { MemoryRoomSceneSpec } from './decoder/types';
import {
  localProblemSecondSolutionRoom,
  withAuthorBeastDepthScene,
} from './localAuthorBeastDepthRooms';
import { THREE_SUM_SECOND_ROOM_ID } from './localThreeSumSecondSolutionRoom';
import { memoryScenePreviewFile } from './memoryScenePreviews.testSupport';

describe('3Sum second-solution memory room', () => {
  it.each(['prep-sorting-3sum', 'three-sum-core'])(
    'selects the catalog hash-set method for %s',
    async (itemId) => {
      const room = localProblemSecondSolutionRoom(itemId, '3Sum');
      expect(room?.id).toBe(THREE_SUM_SECOND_ROOM_ID);
      expect(room?.approachId).toBe(ALTERNATIVE_APPROACHES['prep-sorting-3sum']?.[0]?.id);
      expect(room?.imageLogicalPath).toBe(
        'memory-room-previews/free-three-sum-solution-2-v1-2026-11-01.png',
      );
      const platePath = memoryScenePreviewFile('free-three-sum-solution-2-v1-2026-11-01.png');
      if (platePath) {
        expect(existsSync(platePath)).toBe(true);
        const plate = await sharp(platePath).metadata();
        expect([plate.width, plate.height]).toEqual([1536, 1024]);
      }

      const scene = withAuthorBeastDepthScene(
        { title: '3Sum' } as MemoryRoomSceneSpec,
        itemId,
        room!.id,
      );
      expect(scene.status).toBe('verified');
      expect(scene.plateAlignment).toBe('aligned');
      expect(scene.facts?.map((fact) => fact.slot)).toEqual(['data', 'anchor', 'turn']);
      expect(scene.facts?.[1]?.code).toContain('previous[nums[third]] = true');
      expect(scene.hotspots?.map((hotspot) => hotspot.placement)).toEqual([
        'authored',
        'authored',
        'authored',
      ]);
    },
  );
});
