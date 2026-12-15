import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALTERNATIVE_APPROACHES } from '../../../../../../packages/anim-animations/src/imported/alternativeApproaches';
import type { MemoryRoomSceneSpec } from './decoder/types';
import { validateMemoryRoomSceneSpec } from './decoder/roomDecodeRegistry';
import {
  localProblemSecondSolutionRoom,
  withAuthorBeastDepthScene,
} from './localAuthorBeastDepthRooms';
import { memoryScenePreviewFile } from './memoryScenePreviews.testSupport';

const cases = [
  ['prep-arrays-two-sum', 'prep-arrays-two-sum', 'brute-force-pairs', '[1,3]'],
  [
    'frequency-counts-core',
    'prep-hash-maps-get-all-element-counts',
    'sorted-run-length-counts',
    '{1:3,2:2,3:1}',
  ],
  [
    'prep-hash-maps-find-top-k-frequent-elements',
    'prep-hash-maps-find-top-k-frequent-elements',
    'bounded-min-heap-by-frequency',
    '[1,2]',
  ],
  ['subarray-sum-k-core', 'prep-prefix-sum-subarray-sum-equals-k', 'prefix-pair-scan', 'two'],
  ['prep-trees-path-sum-to-k', 'prep-trees-path-sum-to-k', 'all-downward-path-recursion', 'two'],
  [
    'prep-prefix-sum-continuous-subarray-sum',
    'prep-prefix-sum-continuous-subarray-sum',
    'eligible-remainder-set',
    'true',
  ],
] as const;

describe('Two Sum family second-solution rooms', () => {
  it.each(cases)(
    '%s opens its actual alternate approach with aligned art and code cues',
    (itemId, codeId, approachId, result) => {
      const alternative = ALTERNATIVE_APPROACHES[codeId]?.[0];
      const room = localProblemSecondSolutionRoom(itemId, itemId);
      expect(alternative?.id).toBe(approachId);
      expect(room?.approachId).toBe(approachId);
      expect(room?.authoredScene).toBe(true);
      expect(room?.imageLogicalPath).toContain('memory-room-previews/');
      const file = memoryScenePreviewFile(room!.imageLogicalPath!.split('/').at(-1)!);
      if (file) {
        const png = readFileSync(file);
        expect([room?.imageWidth, room?.imageHeight]).toEqual([
          png.readUInt32BE(16),
          png.readUInt32BE(20),
        ]);
      }

      const scene = withAuthorBeastDepthScene(
        { title: itemId } as MemoryRoomSceneSpec,
        itemId,
        room!.id,
      );
      expect(scene.status).toBe('verified');
      expect(scene.plateAlignment).toBe('aligned');
      expect(scene.facts.map((fact) => fact.slot)).toEqual(['data', 'anchor', 'turn']);
      expect(scene.hotspots.every((hotspot) => hotspot.placement === 'authored')).toBe(true);
      expect(scene.facts.map((fact) => fact.value).join(' ')).toContain(result);
      expect(validateMemoryRoomSceneSpec(scene)).toEqual([]);
    },
  );

  it.each([
    ['prep-hash-maps-get-all-element-counts', 'frequency-counts-core'],
    ['prep-prefix-sum-subarray-sum-equals-k', 'subarray-sum-k-core'],
  ])('resolves %s to the same second-solution room as %s', (alias, canonical) => {
    expect(localProblemSecondSolutionRoom(alias, alias)?.id).toBe(
      localProblemSecondSolutionRoom(canonical, canonical)?.id,
    );
  });
});
