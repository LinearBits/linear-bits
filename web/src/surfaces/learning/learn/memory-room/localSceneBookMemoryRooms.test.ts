import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { catalogEntry } from '@linearbits/shared/assets/catalog';
import { ALTERNATIVE_APPROACHES } from '../../../../../../packages/anim-animations/src/imported/alternativeApproaches';
import { GRAPH_THIRD_ALTERNATIVE_APPROACHES } from '../../../../../../packages/anim-animations/src/imported/alternativeApproaches.graphs3';
import { GRAPH_FOURTH_ALTERNATIVE_APPROACHES } from '../../../../../../packages/anim-animations/src/imported/alternativeApproaches.graphs4';
import { GRAPH_FIFTH_ALTERNATIVE_APPROACHES } from '../../../../../../packages/anim-animations/src/imported/alternativeApproaches.graphs5';
import { sceneBookMemoryRoomsFor } from '@/content/memoryRooms/sceneBookMemoryRoomVariants';
import type { MemoryRoomSceneSpec } from './decoder/types';
import { withSceneBookMemoryRoom } from './localSceneBookMemoryRooms';

const subjects = [
  ['prep-arrays-two-sum', 'Two Sum', 2, 'brute-force-pairs'],
  ['frequency-counts-core', 'Build a Frequency Table', 5, 'sorted-run-length-counts'],
  [
    'prep-hash-maps-find-top-k-frequent-elements',
    'Top K Frequent Elements',
    5,
    'bounded-min-heap-by-frequency',
  ],
  ['subarray-sum-k-core', 'Subarray Sum Equals K', 5, 'prefix-pair-scan'],
  ['prep-trees-path-sum-to-k', 'Path Sum to K', 5, 'all-downward-path-recursion'],
  [
    'prep-prefix-sum-continuous-subarray-sum',
    'Continuous Subarray Sum',
    5,
    'eligible-remainder-set',
  ],
  [
    'prep-trees-lowest-common-ancestor-of-a-binary-tree',
    'Lowest Common Ancestor of a Binary Tree',
    4,
    'iterative-parent-map',
  ],
  [
    'prep-strings-find-first-unique-character',
    'First Unique Character in a String',
    4,
    'nested-byte-scan',
  ],
  ['imp-2-alien-dictionary', 'Alien Dictionary', 2, 'depth-first-character-order'],
  ['course-schedule', 'Course Schedule', 2, 'dfs-topological-sort'],
  [
    'imp-0-07-shortest-distance-from-all-buildings',
    'Shortest Distance From All Buildings',
    2,
    'progressive-grid-marking',
  ],
  [
    'imp-15-find-all-possible-recipes-from-given-supplies',
    'Find All Possible Recipes From Given Supplies',
    2,
    'fixed-point-availability-scan',
  ],
] as const;

const secondSolutions = {
  ...ALTERNATIVE_APPROACHES,
  ...GRAPH_THIRD_ALTERNATIVE_APPROACHES,
  ...GRAPH_FOURTH_ALTERNATIVE_APPROACHES,
  ...GRAPH_FIFTH_ALTERNATIVE_APPROACHES,
};

describe('illustrated Scene Book Memory Rooms', () => {
  it('has a loadable plate and a causal code cue for every room', () => {
    for (const [itemId, label, count] of subjects) {
      const rooms = sceneBookMemoryRoomsFor([itemId], label, 'published');
      expect(rooms, itemId).toHaveLength(count);
      for (const room of rooms) {
        expect(
          existsSync(resolve('public/assets/scene-book', room.imageLogicalPath.split('/').at(-1)!)),
          room.id,
        ).toBe(true);
        const base = {
          title: label,
          grammar: 'v2.0',
          characters: [],
          facts: [],
          hotspots: [],
        } as unknown as MemoryRoomSceneSpec;
        const scene = withSceneBookMemoryRoom(base, itemId, room.id);
        expect(scene.grammar, room.id).toBe('v3.1');
        expect(scene.causal_inference?.code_mapping, room.id).toBeTruthy();
        expect(scene.causal_inference?.counterfactual.consequence, room.id).toBeTruthy();
        expect(scene.visible_motion, room.id).toBeTruthy();
        expect(
          scene.hotspots.some((hotspot) => hotspot.code),
          room.id,
        ).toBe(true);
        expect(scene.characters[0]?.id, room.id).toBeTruthy();
        expect(scene.status, room.id).toBe('verified');
        expect(scene.plateAlignment, room.id).toBe('aligned');
        expect(
          scene.hotspots.every((hotspot) => hotspot.placement === 'measured'),
          room.id,
        ).toBe(true);
        if (room.illustrationOverlay) {
          expect(room.illustrationOverlay.apparatusLabel?.text, room.id).toBeTruthy();
          expect(room.illustrationOverlay.cornerLabel, room.id).toBeTruthy();
        }
        expect(room.imageAssetKey, room.id).toBe(
          room.imageLogicalPath.startsWith('scene-book/')
            ? catalogEntry(room.imageLogicalPath)?.key
            : room.imageLogicalPath,
        );
        expect(room.name, room.id).toBe(label);
        if (room.approachId) {
          expect(scene.cueCodeLanguage, room.id).toBe('go');
          expect(room.variant, room.id).toContain('2nd Solution');
        }
      }
    }
  });

  it('ties different-structure solutions to their actual approach ids', () => {
    for (const [itemId, label, , approachId] of subjects) {
      const sourceId =
        itemId === 'frequency-counts-core'
          ? 'prep-hash-maps-get-all-element-counts'
          : itemId === 'subarray-sum-k-core'
            ? 'prep-prefix-sum-subarray-sum-equals-k'
            : itemId === 'course-schedule'
              ? 'imp-20-course-schedule'
              : itemId;
      expect(secondSolutions[sourceId]?.[0]?.id).toBe(approachId);
      expect(
        sceneBookMemoryRoomsFor([itemId], label).find((room) => room.approachId)?.approachId,
      ).toBe(approachId);
    }
  });

  it('names the distinct working structures on the two alternate plates', () => {
    const lca = sceneBookMemoryRoomsFor(
      ['prep-trees-lowest-common-ancestor-of-a-binary-tree'],
      'LCA',
    );
    const unique = sceneBookMemoryRoomsFor(
      ['prep-strings-find-first-unique-character'],
      'First Unique',
    );
    expect(lca.find((room) => room.approachId)?.illustrationOverlay).toMatchObject({
      apparatusLabel: { text: 'parent map' },
      cornerLabel: 'parent map climb',
    });
    expect(unique.find((room) => room.approachId)?.illustrationOverlay).toMatchObject({
      apparatusLabel: { text: 'map closed' },
      cornerLabel: 'nested scan',
    });
  });

  it('uses the selected Recipes room cost for the Climb cue', () => {
    const rooms = sceneBookMemoryRoomsFor(
      ['imp-15-find-all-possible-recipes-from-given-supplies'],
      'Find All Possible Recipes From Given Supplies',
      'published',
    );
    const base = {
      title: 'Recipes',
      grammar: 'v2.0',
      characters: [],
      facts: [],
      hotspots: [],
    } as unknown as MemoryRoomSceneSpec;
    const cost = (roomId: string) =>
      withSceneBookMemoryRoom(
        base,
        'imp-15-find-all-possible-recipes-from-given-supplies',
        roomId,
      ).facts.find((fact) => fact.slot === 'climb')?.value;
    expect(cost(rooms[0]!.id)).toBe('O(V + E) time · O(V + E) space');
    expect(cost(rooms[1]!.id)).toBe('O(R · (R + E)) time · O(S + R) space');
  });
});
