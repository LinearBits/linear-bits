import { closeOverlay, readOverlayParam } from './overlayRoute';

/** Explicitly reopening an already-focused problem can remount its memory-room intro. */
export const REOPEN_MEMORY_ROOM_EVENT = 'linear-pad:reopen-memory-room';
export const CLOSE_MEMORY_ROOM_EVENT = 'linear-pad:close-memory-room';

export function requestMemoryRoom(itemId: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(REOPEN_MEMORY_ROOM_EVENT, { detail: { itemId } }));
}

export function requestCloseMemoryRoom(itemId?: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(CLOSE_MEMORY_ROOM_EVENT, { detail: { itemId } }));
  // The room is `?memroom=`: clear it even when no chip is mounted to hear the event.
  const open = readOverlayParam('memroom');
  if (open && (!itemId || open === itemId)) closeOverlay('memroom');
}

export function reopenMemoryRoomIfUnchanged(alreadyActive: boolean, itemId: string): void {
  if (!alreadyActive) return;
  requestMemoryRoom(itemId);
}
