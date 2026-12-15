import { problemMemoryRoomsFromPublicArt } from '@/surfaces/learning/learn/memory-room/entitledProblemMemoryRooms';
import type { TonightSource } from './buildTonightsWalk';
import type { MemoryRoomDoor } from './useMemoryRoomWalk';

/** One door in tonight's queue: the foyer lists them and the admin grid colours by state. */
export type TonightQueueRow = Readonly<{
  itemId: string;
  door: MemoryRoomDoor | undefined;
  source: TonightSource;
  state: 'faded' | 'fading' | 'firm' | 'fresh';
  when: string | null;
  decay: number;
}>;

/** The plate a door shows: its first published room's painting. */
export function memoryRoomDoorPlate(door: MemoryRoomDoor): string | null {
  if (import.meta.env.DEV && door.previewImageUrl) return door.previewImageUrl;
  return (
    problemMemoryRoomsFromPublicArt({
      itemId: door.itemId,
      label: door.title,
      pluginId: door.pluginId,
      courseId: door.courseId,
    })[0]?.imageUrl ?? null
  );
}
