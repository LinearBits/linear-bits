/**
 * One vocabulary for where a board's work is, used by every status surface
 * (the board's save pill, the transport's roster and health strip): saved on
 * this device (a solo board), live in the room, reconnecting, or offline.
 */
import type { RoomStatus } from '@/surfaces/collaboration/realtime';
import type { YjsCollabStatus } from '@/surfaces/collaboration/collab/yjs/yjsConfig';

/**
 * The board document's sync state (`useIdeaBoardDocument().status`): `local`
 * for a solo board, else the room document's transport state with the relay's
 * loss folded in (a dropped relay reads as reconnecting or failed).
 */
export type BoardSyncStatus = 'local' | YjsCollabStatus;

export type LiveStatus = 'local' | 'live' | 'reconnecting' | 'offline';

export const LIVE_STATUS_LABEL: Readonly<Record<LiveStatus, string>> = {
  local: 'Saved on this device',
  live: 'Live',
  reconnecting: 'Reconnecting',
  offline: 'Offline',
};

/** The board document's status in the shared words. */
export function boardLiveStatus(status: BoardSyncStatus): LiveStatus {
  if (status === 'local') return 'local';
  if (status === 'connected') return 'live';
  if (status === 'failed') return 'offline';
  return 'reconnecting';
}

/** The room relay's status in the shared words (only meaningful in a room). */
export function relayLiveStatus(status: RoomStatus): Exclude<LiveStatus, 'local'> {
  if (status === 'open') return 'live';
  if (status === 'connecting') return 'reconnecting';
  return 'offline';
}

/** The room document's status with the relay's loss folded in. */
export function roomSyncStatus(
  doc: YjsCollabStatus,
  relay: RoomStatus | undefined,
): YjsCollabStatus {
  if (doc !== 'connected' || !relay || relay === 'open') return doc;
  return relay === 'connecting' || relay === 'idle' ? 'connecting' : 'failed';
}
