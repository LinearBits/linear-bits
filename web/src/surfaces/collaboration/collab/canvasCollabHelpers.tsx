import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '@/platform/session/authContext';
import {
  GameRoomProvider,
  useGameRoom,
  RoomCommsProvider,
  RealtimeProfileBridge,
} from '@/surfaces/collaboration/realtime';
import { CONNECTION_LOST_ERROR } from '@linearbits/realtime';
import { inviteTokenForLink } from '@/store/session/guestInviteToken';
import { useGuestSessionContext } from '@/store/session/guestSessionStore';
import { extractSessionMeta } from '@/surfaces/collaboration/realtime/roomState';
import { readShareFromUrl } from '@/store/navigation/shareState';
import { YjsCollabProvider } from './yjs/YjsCollabContext';
import { useYjsCanvasCollab } from './yjs/useYjsCanvasCollab';
import { realtimeIdentityEpoch } from './realtimeIdentityEpoch';

/** Grace before a dropped document socket is reported; it usually reopens within this. */
export const SYNC_OFFLINE_GRACE_MS = 3000;

/**
 * The relay's "replaced-by-reconnect" close, as useRoom words it. Reconnecting
 * from the replaced tab would evict the newer one in turn, so the widget shows
 * the reason and not a Reconnect control.
 */
export function isSeatReplacedError(error: string | null | undefined): boolean {
  return !!error && /another device or tab/i.test(error);
}

/**
 * `active` as it has been for `delayMs`: true only once the condition has held
 * that long without a break, false as soon as it stops. A zero delay reports
 * the condition itself.
 */
export function useSettledAfter(active: boolean, delayMs: number): boolean {
  const [settled, setSettled] = useState(active && delayMs === 0);
  useEffect(() => {
    if (!active) {
      setSettled(false);
      return;
    }
    if (delayMs === 0) {
      setSettled(true);
      return;
    }
    const timer = setTimeout(() => setSettled(true), delayMs);
    return () => clearTimeout(timer);
  }, [active, delayMs]);
  return active && settled;
}

/**
 * The room's shared state as an external store. Every relay state frame (a
 * session republish, a toolkit or poker tool's state) re-renders whatever reads
 * the room context; the canvas stage reads the one slice it mirrors through
 * this store instead, so a frame that leaves that slice alone leaves it be.
 */
export function createRoomStateStore() {
  let current: unknown = null;
  const listeners = new Set<() => void>();
  return {
    get: (): unknown => current,
    set: (next: unknown): void => {
      if (Object.is(current, next)) return;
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

/** Wraps CollabState so it (and everything below) can reach the live Y.Doc. */
export function YjsCollabBridge({ children }: { children: ReactNode }) {
  const { status, room, role, sharedState, error: relayError = null } = useGameRoom();
  const invitedSession = useGuestSessionContext();
  const isCollaborating = status === 'open' && room != null;
  const relayReconnecting =
    room != null &&
    (status === 'connecting' || (status === 'error' && relayError === CONNECTION_LOST_ERROR));
  const envelopeSession = extractSessionMeta(sharedState);
  const sessionId =
    envelopeSession.sessionId ??
    (role !== 'host' && invitedSession.roomCode === room ? invitedSession.sessionId : null);
  const pinnedYjsRoomRef = useRef<{ relayRoom: string; yjsRoomId: string } | null>(null);
  const inRoom = isCollaborating || (relayReconnecting && pinnedYjsRoomRef.current != null);
  if (!inRoom || pinnedYjsRoomRef.current?.relayRoom !== room) pinnedYjsRoomRef.current = null;
  if (
    isCollaborating &&
    room &&
    pinnedYjsRoomRef.current == null &&
    (sharedState != null || sessionId != null)
  ) {
    pinnedYjsRoomRef.current = {
      relayRoom: room,
      yjsRoomId: sessionId ? `interview:${sessionId}` : room,
    };
  }
  const yjsRoomId = inRoom ? (pinnedYjsRoomRef.current?.yjsRoomId ?? null) : null;
  const hostDocumentRef = useRef<{ room: typeof room; host: boolean }>({ room, host: false });
  if (hostDocumentRef.current.room !== room) hostDocumentRef.current = { room, host: false };
  if (role === 'host') hostDocumentRef.current.host = true;
  const guestToken =
    role === 'host' || hostDocumentRef.current.host
      ? undefined
      : (envelopeSession.guestToken ?? inviteTokenForLink(readShareFromUrl(), room) ?? undefined);
  const yjs = useYjsCanvasCollab({
    roomId: yjsRoomId,
    isCollaborating: inRoom,
    isHost: role === 'host',
    ...(guestToken ? { guestToken } : {}),
    locked:
      role !== 'host' &&
      !hostDocumentRef.current.host &&
      envelopeSession.interviewRuntime?.locked === true,
  });
  return <YjsCollabProvider value={yjs}>{children}</YjsCollabProvider>;
}

export function IsolatedCanvasCollabProvider({ children }: { children: ReactNode }) {
  const { userId, isAnonymous, impersonating } = useAuth();
  const identityEpoch = realtimeIdentityEpoch({ userId, isAnonymous, impersonating });
  return (
    <GameRoomProvider key={identityEpoch}>
      <RealtimeProfileBridge>
        <RoomCommsProvider>
          <YjsCollabBridge>{children}</YjsCollabBridge>
        </RoomCommsProvider>
      </RealtimeProfileBridge>
    </GameRoomProvider>
  );
}
