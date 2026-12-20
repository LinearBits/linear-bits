import type { CSSProperties } from 'react';
import { PALACES, roomFor, type Palace, type Room } from '@linearbits/rooms-3d/rooms';

export const QUEST_ID = 'algorithms-quest';
export const BIG_O_CITY_ID = 'big-o-city';
export const QUEST = PALACES.find((palace) => palace.id === QUEST_ID)!;

/**
 * The selected room's query key. Not `room`: that is the live collab room code
 * every studio share URL carries.
 */
const ROOM_PARAM = 'chamber';
/** The room search, a page filter the shell drops on the way to another page. */
const QUERY_PARAM = 'q';

export interface StudioSelection {
  readonly palace: Palace;
  readonly room: Room;
}

export function roomFromParams(params: URLSearchParams): string | null {
  return params.get(ROOM_PARAM);
}

/** True when the URL names a world or room, so it outranks a remembered room. */
export function urlNamesRoom(): boolean {
  const params = new URLSearchParams(window.location.search);
  return params.has('palace') || Boolean(roomFromParams(params));
}

export function queryFromUrl(): string {
  return new URLSearchParams(window.location.search).get(QUERY_PARAM) ?? '';
}

function writeQuery(url: URL, query: string): string {
  if (query.trim()) url.searchParams.set(QUERY_PARAM, query);
  else url.searchParams.delete(QUERY_PARAM);
  return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * The address with the room search set, or dropped when blank; every other param stays.
 * A search on an address that names no room also names `shown`, so a reload or a shared
 * link opens the world it filters.
 */
export function urlWithQuery(query: string, shown?: StudioSelection): string {
  const url = new URL(window.location.href);
  if (shown && query.trim() && !urlNamesRoom()) {
    url.searchParams.set('palace', shown.palace.id);
    url.searchParams.set(ROOM_PARAM, shown.room.id);
  }
  return writeQuery(url, query);
}

/** The address naming a room. A `query` replaces the room search; without one the search stays. */
export function urlWithRoom(palaceId: string, roomId: string, query?: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set('palace', palaceId);
  url.searchParams.set(ROOM_PARAM, roomId);
  return query === undefined ? `${url.pathname}${url.search}${url.hash}` : writeQuery(url, query);
}

/** A Quest room past the first unopened door falls back to that door. */
export function reachableSelection(
  palace: Palace,
  room: Room,
  completedCount: number,
): StudioSelection {
  return {
    palace,
    room:
      palace.id === QUEST_ID && room.order > completedCount + 1
        ? palace.rooms[completedCount]!
        : room,
  };
}

export function selectedFromUrl(completedCount: number): StudioSelection {
  const params = new URLSearchParams(window.location.search);
  const palace = PALACES.find((item) => item.id === params.get('palace')) ?? PALACES[0]!;
  const roomId = roomFromParams(params);
  const requested =
    palace.id === QUEST_ID && !roomId
      ? palace.rooms[Math.min(completedCount, palace.rooms.length - 1)]!
      : roomFor(palace, roomId);
  return reachableSelection(palace, requested, completedCount);
}

/** The room a world opens on: the first unopened Quest door, otherwise the first room. */
export function entryRoom(palace: Palace, completedCount: number): Room {
  return palace.rooms[
    palace.id === QUEST_ID ? Math.min(completedCount, palace.rooms.length - 1) : 0
  ]!;
}

/** The world a page is pinned to: its linked room, then the saved one when it is in that world. */
export function forcedSelection(
  worldId: string | undefined,
  completedCount: number,
  savedRoom?: Room,
): StudioSelection | null {
  const palace = PALACES.find((entry) => entry.id === worldId);
  if (!palace) return null;
  const chamber = roomFromParams(new URLSearchParams(window.location.search));
  const room = chamber
    ? roomFor(palace, chamber)
    : (palace.rooms.find((entry) => entry === savedRoom) ?? entryRoom(palace, completedCount));
  return reachableSelection(palace, room, completedCount);
}

export type RoomAccess = 'open' | 'recall' | 'locked';

/** Whether a room can be entered, and whether it is the Quest door still to be named. */
export function roomAccess(palace: Palace, room: Room, unlockedOrder: number): RoomAccess {
  if (room.order > unlockedOrder) return 'locked';
  return palace.id === QUEST_ID && room.order === unlockedOrder ? 'recall' : 'open';
}

const ACCESS_CUES: Record<Exclude<RoomAccess, 'open'>, string> = {
  locked: 'locked',
  recall: 'name the pattern',
};

/** The room's pattern name, or a cue that keeps a Quest answer hidden. */
export function roomCue(palace: Palace, room: Room, unlockedOrder: number): string {
  const access = roomAccess(palace, room, unlockedOrder);
  return access === 'open' ? room.title : ACCESS_CUES[access];
}

/** Rooms whose pattern, name, memory object or archetype holds the query; every room for a blank one. */
export function filterRooms(rooms: readonly Room[], query: string): readonly Room[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return rooms;
  return rooms.filter((room) =>
    `${room.title} ${room.room} ${room.anchor} ${room.archetype}`.toLowerCase().includes(needle),
  );
}

export function roomNumber(order: number): string {
  return order.toString().padStart(2, '0');
}

export function roomStyle(room: Room): CSSProperties {
  return { '--rs-room': room.color } as CSSProperties;
}

export function walkHeading(roomName: string): string {
  const destination = /^(?:the|a|an)\s/i.test(roomName) ? roomName : `the ${roomName}`;
  return `Through to ${destination.charAt(0).toLowerCase()}${destination.slice(1)}`;
}
