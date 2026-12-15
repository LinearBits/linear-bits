import type { Palace, Room } from './types';

/** The room `id` names in `palace`, or its first room. Reads no world data of its own. */
export function roomFor(palace: Palace, id: string | null): Room {
  return palace.rooms.find((room) => room.id === id) ?? palace.rooms[0]!;
}
