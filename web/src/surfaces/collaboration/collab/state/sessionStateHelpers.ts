import type { SessionMeta } from '@/lib/session';
import { apiServerHttpBase, normalizeRoomCode } from '@/surfaces/collaboration/realtime';
import { parsePageFromPathname } from '@/lib/navigation/appRoute';
import { publishSessionUnauthorized } from '@/lib/session/sessionSignal';
import { timeoutSignal } from '@linearbits/shared/api';
import { samePlayback, type PlaybackState } from './sessionTimerHelpers';

/** Matches `fetchNewRoomCode`'s cap so a hung server cannot stall the launch. */
const HOST_ROOM_CODE_TIMEOUT_MS = 15_000;

/** Shortest room code a join is allowed to attempt; the Join UI gates on it too. */
export const MIN_ROOM_CODE_LENGTH = 4;

export const BOARD_ROOM_CAPACITY = 10;
export const COLLAB_ROOM = { capacity: BOARD_ROOM_CAPACITY, membersOnly: true } as const;

/**
 * Mint an interview room code. `/new` reserves the code to the signed-in host
 * only when the request carries the session cookie, and PATCH /api/interviews
 * binds no other code (409) — so unlike arcade rooms this call is credentialed,
 * and there is no locally made fallback: the server would refuse to bind it.
 */
export async function fetchHostRoomCode(): Promise<string> {
  const res = await fetch(`${apiServerHttpBase()}/new`, {
    credentials: 'include',
    signal: timeoutSignal(HOST_ROOM_CODE_TIMEOUT_MS),
  });
  if (res.status === 401) publishSessionUnauthorized('/new');
  if (res.status === 401) throw new Error('Sign in to host a room.');
  if (res.status === 403) throw new Error('This account cannot host interview rooms.');
  if (res.status === 409) throw new Error('That room code is already taken. Try again.');
  if (!res.ok) throw new Error('Could not reach the room server.');
  const body = (await res.json()) as { code?: string };
  const code = normalizeRoomCode(body.code?.trim() ?? '');
  // Interview REST requires 8–32 chars (`interviewRoomCodeRE`); `/new` mints 12.
  if (code.length < 8) throw new Error('Invalid room code from server.');
  return code;
}

/** The host's playback position, read by the frame-follow hook alone. */
export function createPlaybackStore() {
  let current: PlaybackState | undefined;
  const listeners = new Set<() => void>();
  return {
    get: (): PlaybackState | undefined => current,
    set: (next: PlaybackState | undefined): void => {
      if (samePlayback(current, next)) return;
      current = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export function sameSessionMeta(a: SessionMeta, b: SessionMeta): boolean {
  if (a === b) return true;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

export function adoptRetainedHostSession(
  local: SessionMeta,
  retained: SessionMeta,
  restored: boolean,
): SessionMeta {
  if (local.kind !== retained.kind) return local;
  if (local.kind !== 'interview' && local.kind !== 'collab') return local;
  if (local.sessionId && retained.sessionId && local.sessionId !== retained.sessionId) return local;
  const sessionId = local.sessionId ?? retained.sessionId;
  const activeProblemId = local.activeProblemId ?? retained.activeProblemId;
  const interview = restored
    ? (local.interview ?? retained.interview)
    : (retained.interview ?? local.interview);
  const interviewRuntime = restored
    ? (local.interviewRuntime ?? retained.interviewRuntime)
    : (retained.interviewRuntime ?? local.interviewRuntime);
  const next: SessionMeta = {
    ...local,
    ...(activeProblemId ? { activeProblemId } : {}),
    ...(interview ? { interview } : {}),
    ...(sessionId ? { sessionId } : {}),
    ...(interviewRuntime ? { interviewRuntime } : {}),
  };
  return sameSessionMeta(local, next) ? local : next;
}

/** Invite auto-join only on studio and interview hosts. */
export function isCollabAutoJoinHost(pathname: string): boolean {
  const page = parsePageFromPathname(pathname);
  return page === 'workspace' || page === 'interview';
}
