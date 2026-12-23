/**
 * The host's share and follow changes, from whichever control makes them (the
 * board's Share panel, the transport's permissions popover). Every change goes
 * through here so both surfaces publish to the room, persist, and survive a
 * host reload the same way.
 */
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import type { CanvasCollabApi } from '@/surfaces/collaboration/collab/state/collabTypes';
import { recordEvent } from '../console/sessionTimeline';
import { setInterviewBoardLock } from '../interviewControls';
import {
  hostBoardShareOf,
  mergeBoardShareUpdate,
  readShareDefaults,
  sameBoardShare,
  writeShareDefaults,
  type BoardSharePolicy,
  type ChosenGuestAccess,
} from './boardSharePolicy';

type ShareHost = Pick<
  CanvasCollabApi,
  'isCollaborating' | 'isHost' | 'session' | 'patchInterviewRuntime' | 'updateInterviewSettings'
>;

/** A change a host makes: guests get Edit or Comment, never a View choice. */
type BoardSharePatch = Partial<Omit<BoardSharePolicy, 'guestAccess'>> & {
  guestAccess?: ChosenGuestAccess;
};

/** Whether this viewer hosts a live room (interview or collab) whose policy it publishes. */
export function hostsBoardRoom<T extends ShareHost>(collab: T | null | undefined): collab is T {
  return !!collab && collab.isCollaborating && collab.isHost && collab.session.kind !== 'solo';
}

/**
 * What the host has chosen: the room's policy (never the lock's override), or
 * the saved defaults before the room has one and outside a room.
 */
export function currentBoardShare(collab: ShareHost | null | undefined): BoardSharePolicy {
  if (!hostsBoardRoom(collab)) return readShareDefaults();
  const { session } = collab;
  return session.interviewRuntime?.boardShare ? hostBoardShareOf(session) : readShareDefaults();
}

/**
 * Change what guests get: published to the room and kept as the default for
 * the next one. `persist: false` applies without saving to the defaults (the
 * defaults a fresh room starts with are not a choice made for this session).
 */
export function applyBoardShare(
  collab: ShareHost | null | undefined,
  patch: BoardSharePatch,
  { persist = true }: { persist?: boolean } = {},
): BoardSharePolicy {
  const next = { ...currentBoardShare(collab), ...patch };
  if (persist) writeShareDefaults(next);
  if (!hostsBoardRoom(collab)) return next;
  collab.patchInterviewRuntime((runtime) => {
    const boardShare = mergeBoardShareUpdate(runtime.boardShare, next);
    if (sameBoardShare(runtime.boardShare, boardShare)) return runtime;
    return { ...runtime, boardShare };
  });
  return next;
}

/**
 * Lock or unlock the board for guests, from any control, noted on the session
 * timeline. On an interview board the server holds the lock as well.
 */
export function setBoardLock(
  collab: Pick<CanvasCollabApi, 'isHost' | 'session' | 'setLocked'> | null | undefined,
  locked: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (!collab?.isHost) return;
  setInterviewBoardLock(collab, locked);
  recordEvent('session', locked ? 'Board locked' : 'Board unlocked', undefined, runtime);
}

/** "Follow me" on or off, from any control, noted on the session timeline. */
export function setFollowMe(
  collab: Pick<CanvasCollabApi, 'isHost' | 'setHostFollow'> | null | undefined,
  on: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (!collab?.isHost) return;
  collab.setHostFollow(on);
  recordEvent('session', on ? 'Follow me on' : 'Follow stopped', undefined, runtime);
}
