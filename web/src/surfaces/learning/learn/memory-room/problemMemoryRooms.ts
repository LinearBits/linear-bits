import type { ProblemMemoryRoom } from '@/lib/memory/problemMemoryRoom';
import {
  entitledProblemMemoryRoomCanonicalKey,
  hasPublicProblemMemoryRoom,
  problemMemoryRoomsFromPublicArt,
  rawProblemMemoryRoomsFromPublicArt,
  resolveEntitledProblemMemoryRoom,
} from './entitledProblemMemoryRooms';

export type { ProblemMemoryRoom } from '@/lib/memory/problemMemoryRoom';

/**
 * A problem's catalog rooms and local Scene Book study variants, before admin overrides.
 *
 * The Memory Rooms admin panel calls this directly (not `problemMemoryRooms`)
 * so a room withheld from learners is still visible there, with its publication
 * status shown, for an operator to review or publish.
 */
export function rawProblemMemoryRooms(
  itemId: string,
  label: string,
  pluginId?: string,
  courseId?: string,
): readonly ProblemMemoryRoom[] {
  return rawProblemMemoryRoomsFromPublicArt({ itemId, label, pluginId, courseId });
}

/**
 * Rooms offered for an item, with admin hide/reorder/default overrides
 * applied. Overrides are read live on every call (not cached alongside the
 * raw list), so an override fetch never has to invalidate anything for its
 * effect to show up.
 */
export function problemMemoryRooms(
  itemId: string,
  label: string,
  pluginId?: string,
  courseId?: string,
): readonly ProblemMemoryRoom[] {
  return problemMemoryRoomsFromPublicArt({ itemId, label, pluginId, courseId });
}

/**
 * True when the catalog or Scene Book publishes a plate for this problem.
 *
 * Not a learner-visibility check — unpublished rooms keep their files. Walks
 * and guest preview use `hasVisiblePublicProblemMemoryRoom` instead.
 */
export function hasProblemMemoryRooms(
  itemId: string,
  pluginId?: string,
  label = itemId,
  courseId?: string,
): boolean {
  return hasPublicProblemMemoryRoom({ itemId, label, pluginId, courseId });
}

/** Public-art identity used to deduplicate catalog aliases without authored specs. */
export function problemMemoryRoomCanonicalKey(itemId: string, pluginId?: string): string {
  return entitledProblemMemoryRoomCanonicalKey(itemId, pluginId);
}

/** The learner's pick, falling back to the first listed room. */
export function resolveProblemMemoryRoom(
  rooms: readonly ProblemMemoryRoom[],
  choiceId: string | undefined,
): ProblemMemoryRoom | undefined {
  return resolveEntitledProblemMemoryRoom(rooms, choiceId);
}
