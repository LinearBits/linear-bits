import { onAccountStateCleared } from '@/lib/session/accountStateCleared';

/**
 * Rooms whose document this device has synced. A host's boards stage edits on
 * the device copy only until a NEW room first syncs (the copy then seeds it).
 * Rejoining a room this device already held must wait for the room instead:
 * the device copy is the host's prep board, not the room, and nothing staged
 * there would reach a room that is already seeded.
 */
const JOINED_ROOMS_KEY = 'linear-pad:collab-joined-rooms';
/** Most recent first; an old room falls off and a rejoin there stages again (and seeds nothing). */
const MAX_JOINED_ROOMS = 100;

function readJoinedRooms(): string[] {
  try {
    const raw = localStorage.getItem(JOINED_ROOMS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((room): room is string => typeof room === 'string')
      : [];
  } catch {
    return [];
  }
}

export function hasJoinedRoom(roomId: string | null | undefined): boolean {
  return !!roomId && readJoinedRooms().includes(roomId);
}

export function rememberJoinedRoom(roomId: string): void {
  if (!roomId) return;
  const rooms = readJoinedRooms();
  if (rooms[0] === roomId) return;
  try {
    localStorage.setItem(
      JOINED_ROOMS_KEY,
      JSON.stringify(
        [roomId, ...rooms.filter((room) => room !== roomId)].slice(0, MAX_JOINED_ROOMS),
      ),
    );
  } catch {
    // A locked store only costs the next reload of this room its wait.
  }
}

/** Tests: forget every joined room. */
export function resetJoinedRooms(): void {
  try {
    localStorage.removeItem(JOINED_ROOMS_KEY);
  } catch {
    // Nothing saved.
  }
}

onAccountStateCleared(resetJoinedRooms);
