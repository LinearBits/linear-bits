/** A tree card's memory rooms, its main room first (shared by the card and the tab's sizing). */
import type { Item } from '@/content/types';
import { problemMemoryRooms } from '@/surfaces/learning/learn/memory-room/problemMemoryRooms';
import type { ProblemMemoryRoom } from '@/surfaces/learning/learn/memory-room/problemMemoryRooms';
import { FAMILY_PROBLEMS } from './problemCanvasFamilyIds';

export function treeRooms(
  problemId: string,
  title: string,
  item: Pick<Item, 'title' | 'pluginId' | 'courseId'> | undefined,
): ProblemMemoryRoom[] {
  if (!problemId) return [];
  const family = FAMILY_PROBLEMS.find((entry) => entry.id === problemId);
  const rooms = problemMemoryRooms(
    problemId,
    item?.title ?? title,
    item?.pluginId ?? (family && 'pluginId' in family ? family.pluginId : undefined) ?? problemId,
    item?.courseId,
  );
  return [...rooms.filter((room) => !room.variant), ...rooms.filter((room) => room.variant)];
}

/** The room a card shows: the one picked on it, else the main room. */
export function treeRoomOf(
  rooms: readonly ProblemMemoryRoom[],
  picked: unknown,
): ProblemMemoryRoom | undefined {
  return rooms.find((room) => room.id === picked) ?? rooms[0];
}

/** Width over height of a room's scene, when its plate says. */
export function roomAspect(room: ProblemMemoryRoom | undefined): number | null {
  return room?.imageWidth && room.imageHeight ? room.imageWidth / room.imageHeight : null;
}
