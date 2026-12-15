import { describe, expect, it } from 'vitest';
import { hasCatalogAsset } from '@linearbits/shared/assets';
import { TWO_POINTER_MEMORY_FAMILY } from '@/content/twoPointerMemoryFamily';
import { TWO_POINTER_SECOND_SOLUTION_ROOMS } from '@/content/twoPointerSecondSolutionRooms';
import { palaceMemorySceneAssetPath } from '@/lib/memory/palaceMemorySceneAssets';
import { sceneBookMemoryRoomsFor } from './sceneBookMemoryRoomVariants';
import { twoPointerMemoryRoomVariants } from './twoPointerMemoryRoomVariants';

describe('two-pointer Memory Room class drafts', () => {
  it('keeps every room id unique and within the backend slug limit', () => {
    const ids = twoPointerMemoryRoomVariants.map((room) => room.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9][a-z0-9-]{0,79}$/);
  });

  it('gives every class item one physical painting and a four-part inference', () => {
    expect(twoPointerMemoryRoomVariants).toHaveLength(
      TWO_POINTER_MEMORY_FAMILY.length + TWO_POINTER_SECOND_SOLUTION_ROOMS.length,
    );
    for (const entry of TWO_POINTER_MEMORY_FAMILY) {
      const [variant] = twoPointerMemoryRoomVariants.filter((room) =>
        room.itemIds.includes(entry.id),
      );
      expect(variant, entry.id).toBeDefined();
      expect(variant?.publication_state, entry.id).toBe('published');
      expect(variant?.style_mode, entry.id).toBe('grounded-physical');
      expect(variant?.causal_inference.visual_paradox, entry.id).not.toBe(entry.trace);
      expect(variant?.causal_inference.constraint_question, entry.id).toBe(entry.question);
      expect(variant?.causal_inference.invariant_rule, entry.id).toBe(entry.invariant);
      expect(variant?.causal_inference.code_mapping, entry.id).toBe(entry.code);
      expect(variant?.catalogLogicalPath, entry.id).toMatch(
        /^memory-room-classes\/two-pointers\/.*\.webp$/,
      );
      expect(hasCatalogAsset(variant!.catalogLogicalPath!), entry.id).toBe(true);
      for (const structure of entry.structures) {
        expect(palaceMemorySceneAssetPath(structure), `${entry.id}: ${structure}`).toBeTruthy();
      }
      const [room] = sceneBookMemoryRoomsFor([entry.id], entry.title, 'published').filter(
        (candidate) => candidate.id.startsWith('scene-book-memory-two-pointer-class-'),
      );
      expect(room?.imageUrl, entry.id).toContain('/catalog/memory-room-classes/two-pointers/');
      expect(room?.isDefault, entry.id).toBe(true);
    }
  });

  it('gives each different working structure a separate second-solution painting', () => {
    for (const entry of TWO_POINTER_SECOND_SOLUTION_ROOMS) {
      const variant = twoPointerMemoryRoomVariants.find(
        (room) => room.itemIds.includes(entry.id) && room.approachId === entry.approachId,
      );
      expect(variant, `${entry.id}: ${entry.approachId}`).toBeDefined();
      expect(variant?.isMain).toBeUndefined();
      expect(variant?.causal_inference.invariant_rule).toBe(entry.invariant);
      expect(variant?.causal_inference.visual_paradox).toBe(entry.paradox);
      expect(
        hasCatalogAsset(variant!.catalogLogicalPath!),
        `${entry.id}: ${entry.approachId}`,
      ).toBe(true);
      for (const structure of entry.structures) {
        expect(palaceMemorySceneAssetPath(structure), `${entry.id}: ${structure}`).toBeTruthy();
      }
      const rooms = sceneBookMemoryRoomsFor([entry.id], entry.id, 'published').filter((room) =>
        room.id.startsWith('scene-book-memory-two-pointer-class-'),
      );
      expect(rooms.map((room) => room.approachId).filter(Boolean)).toContain(entry.approachId);
      expect(rooms[0]?.isDefault).toBe(true);
    }
  });
});
