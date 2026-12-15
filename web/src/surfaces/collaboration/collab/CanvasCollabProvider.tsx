import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { defaultSession, type SessionMeta } from '@/lib/session';
import { useAuth } from '@/platform/session/authContext';
import { isAnonymousHost, openGoLiveSignIn } from '@/hooks/anonymousHost';
import {
  GameRoomProvider,
  useGameRoom,
  RoomCommsProvider,
  RealtimeProfileBridge,
  type Peer,
} from '@/surfaces/collaboration/realtime';
import { CONNECTION_LOST_ERROR, SIGN_IN_REQUIRED_ERROR } from '@linearbits/realtime';
import { inviteTokenForLink } from '@/store/session/guestInviteToken';
import { useGuestSessionContext } from '@/store/session/guestSessionStore';
import { extractSessionMeta } from '@/surfaces/collaboration/realtime/roomState';
import { readShareFromUrl } from '@/store/navigation/shareState';
import { applyEditToComments, guestCommentOpAllowed } from './protocol/canvasDoc';
import { isCanvasOp, isCommentEditOp, isEditOp, type CanvasOp } from './protocol/collabProtocol';
import { isSubDocOp } from './protocol/subdocProtocol';
import { resolveSubDocSenderRole } from './protocol/subdocPermissions';
import {
  CANDIDATE_ACTIVITY_TAG,
  isCandidateActivityOp,
} from './protocol/candidateActivityProtocol';
import { YjsCollabProvider, useYjsCollab } from './yjs/YjsCollabContext';
import { useYjsCanvasCollab } from './yjs/useYjsCanvasCollab';
import { SoloFallbackBanner } from './SoloFallbackBanner';
import {
  canWriteComments,
  commentsLockedIn,
  peerAuthorId,
  useCommentState,
} from './state/useCommentState';
import { useHostActivityState } from './state/useHostActivityState';
import { usePresenceState } from './state/usePresenceState';
import { useSessionState } from './state/useSessionState';
import { useSubDocState } from './state/useSubDocState';
import {
  CanvasCollabContext,
  CanvasHostActivityContext,
  CanvasPeerSelectionContext,
  CanvasPresenceContext,
  CanvasSubDocsContext,
} from './canvasCollabContext';
import type {
  CanvasCollabApi,
  CanvasHostActivityApi,
  CanvasPresenceApi,
  CanvasSubDocsApi,
} from './state/collabTypes';
import { realtimeIdentityEpoch } from './realtimeIdentityEpoch';
import { endedBannerMessage } from './endedBannerCopy';

export type { PeerPresence } from './state/collabTypes';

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
function useSettledAfter(active: boolean, delayMs: number): boolean {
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
function createRoomStateStore() {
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

// Re-exported so the ~40 canvas/interview call sites that already load the
// provider keep their import path. Anything that only reads the context should
// import from './canvasCollabContext' instead and stay off the Yjs graph.
export { useCanvasCollab, useCanvasCollabOptional, useCanvasPresence } from './canvasCollabContext';

function CollabState({ children }: { children: ReactNode }) {
  const {
    status,
    room,
    role,
    self,
    players,
    spectators,
    send,
    subscribe,
    connect,
    disconnect,
    retry: retryRelay,
    error: relayError = null,
    sharedState,
    publishState,
  } = useGameRoom();
  const auth = useAuth();
  const { profile } = auth;
  const identityEpoch = realtimeIdentityEpoch(auth);
  const anonymousHost = isAnonymousHost(auth);
  const {
    doc: yjsDoc,
    status: yjsStatus,
    synced: yjsSynced,
    admissionPending,
    lockPending,
    kicked = false,
    ended = false,
    persistenceError,
    retry: retryYjs,
  } = useYjsCollab();

  const isHost = role === 'host';
  const isCollaborating = status === 'open' && room != null;
  const selfName = self?.name ?? profile?.display_name ?? 'You';

  // This provider re-renders with every relay state frame; consumers that need
  // the room's state read it from here (see createRoomStateStore), not from the
  // room context, so the frames do not re-render the canvas stage.
  const [roomStateStore] = useState(createRoomStateStore);
  useEffect(() => {
    roomStateStore.set(sharedState);
  }, [roomStateStore, sharedState]);

  const emit = useCallback(
    (op: CanvasOp) => {
      // Hosts are the document authority and publish state; they never emit edits.
      if (isEditOp(op) && (role === 'host' || role === 'spectator')) return;
      send(op);
    },
    [send, role],
  );

  // Owned here so the sub-doc gate and the host-activity filter can read the
  // freshest session without resubscribing the relay handler on every change.
  const sessionMetaRef = useRef<SessionMeta>(defaultSession('solo'));

  const subDocs = useSubDocState({
    isCollaborating,
    isHost,
    role,
    send,
    yjsDoc,
    yjsSynced,
    sessionMetaRef,
  });

  const session = useSessionState({
    isHost,
    isCollaborating,
    role,
    room,
    sharedState,
    selfName,
    connect,
    disconnect,
    publishState,
    onRemoteSubDocs: subDocs.mergeRemoteSubDocs,
    sessionMetaRef,
    anonymousHost,
  });

  // Relay handlers read the roster through a ref, so a join, leave or role change
  // does not resubscribe them; the id index serves the per-op sender lookup.
  const playerById = useMemo(() => {
    const byId = new Map<string, Peer>();
    for (const p of players) if (!byId.has(p.id)) byId.set(p.id, p);
    return byId;
  }, [players]);
  const rosterRef = useRef({ players, spectators, playerById });
  rosterRef.current = { players, spectators, playerById };

  const hostActivity = useHostActivityState({
    isHost,
    isCollaborating,
    role,
    rosterRef,
    sessionMetaRef,
    send,
  });

  const {
    hostCandidateActivity,
    appendCandidateActivity,
    broadcastCandidateActivity,
    resetHostActivity,
  } = hostActivity;
  const {
    applySubDocOp,
    resetSubDocs,
    getSubDocs,
    subscribeSubDocs,
    liveSubDocs,
    setSubDocs,
    updateSubDocPayload,
    getSubDocCursors,
    subscribeSubDocCursors,
    emitSubDoc,
    registerRelayFlush,
    flushRelayWrites,
  } = subDocs;

  const presence = usePresenceState({
    players,
    spectators,
    selfId: self?.id,
    isCollaborating,
    send,
    onDragActivity: useCallback(
      (nodeId: string) => broadcastCandidateActivity('canvas', nodeId),
      [broadcastCandidateActivity],
    ),
  });

  const comments = useCommentState({
    self,
    role,
    locked: commentsLockedIn(session.sessionForConsumers),
    emit,
  });
  const {
    applyPresenceOp,
    colorFor,
    resetPresence,
    peers,
    pings,
    peerSelections,
    followId,
    setFollowId,
    broadcastCursor,
    broadcastSelection,
    broadcastViewport,
    broadcastDrag,
    broadcastPing,
    broadcastChat,
    broadcastReaction,
    broadcastEditing,
    broadcastSummon,
    broadcastLaser,
    broadcastConnecting,
    reactions,
    summonedBy,
  } = presence;
  const { setComments } = comments;

  // ---- inbound relay: presence only (edits/doc are applied by the sync hook) ----
  // Depends on the individual handlers rather than the hook objects: those change
  // whenever their state does, and resubscribing on every sub-doc keystroke would
  // churn the socket handler.
  useEffect(() => {
    return subscribe((data, fromId) => {
      const roster = rosterRef.current;
      if (isCandidateActivityOp(data)) {
        appendCandidateActivity(fromId, data[CANDIDATE_ACTIVITY_TAG], data.nodeId);
        return;
      }
      // Spectators are not in `players`: their name lives in the other roster.
      const peerName = (id: string) =>
        roster.playerById.get(id)?.name ?? roster.spectators.find((p) => p.id === id)?.name;
      if (!isCanvasOp(data)) {
        if (isSubDocOp(data)) {
          applySubDocOp(data, fromId, {
            name: peerName(fromId) ?? 'Peer',
            color: colorFor(fromId),
            role: resolveSubDocSenderRole(fromId, roster),
          });
        }
        return;
      }
      const op = data as CanvasOp;
      if (isEditOp(op)) {
        // Guests emit comment intents over the relay; the host folds them into
        // local comment state and republishes via the doc envelope. (Yjs path
        // syncs comments through the shared doc instead — emitEdit no-ops.)
        // A watch-only spectator has no comment rights on either transport,
        // and neither has a guest while the board is locked: a relay that
        // still forwards their op does not get it into the room's thread.
        if (
          isHost &&
          isCommentEditOp(op) &&
          canWriteComments(
            resolveSubDocSenderRole(fromId, roster),
            commentsLockedIn(sessionMetaRef.current),
          )
        ) {
          // A guest writes as itself: its stable id, which the server put in
          // the roster, not the connection id a later joiner can be handed.
          const sender =
            roster.playerById.get(fromId) ?? roster.spectators.find((p) => p.id === fromId);
          const author = sender ? peerAuthorId(sender) : fromId;
          setComments((cs) =>
            guestCommentOpAllowed(op, author, cs) ? applyEditToComments(op, cs) : cs,
          );
        }
        return;
      }
      applyPresenceOp(op, fromId, peerName(fromId) ?? 'Peer');
    });
  }, [
    subscribe,
    isHost,
    appendCandidateActivity,
    applySubDocOp,
    colorFor,
    applyPresenceOp,
    setComments,
  ]);

  // A failed collab-token mint or a dropped Hocuspocus socket leaves the room
  // looking live — presence and the timer still ride the relay — while nothing
  // typed or drawn reaches the other side. Say so instead of failing silently.
  // A plain drop gets a short grace first: the socket reopens by itself within
  // a few seconds in the common case, and flashing "sync is offline" through
  // every blip taught people to ignore the banner. A refused mint (waiting
  // room, lock, removal) and a failed setup are shown at once.
  const yjsDown = yjsStatus === 'disconnected' || yjsStatus === 'failed';
  const yjsDownSettled = useSettledAfter(
    isCollaborating && yjsDown,
    yjsStatus === 'failed' || admissionPending || lockPending || kicked || ended
      ? 0
      : SYNC_OFFLINE_GRACE_MS,
  );
  const syncOffline = isCollaborating && yjsDown && yjsDownSettled;
  const [syncBannerDismissed, setSyncBannerDismissed] = useState(false);
  const [persistenceBannerDismissed, setPersistenceBannerDismissed] = useState(false);
  useEffect(() => {
    if (!syncOffline) setSyncBannerDismissed(false);
  }, [syncOffline]);
  useEffect(() => {
    if (!persistenceError) setPersistenceBannerDismissed(false);
  }, [persistenceError]);

  // One Reconnect for the room: the relay's retry, and the document transport's
  // when that one is down as well. Retrying a healthy Yjs transport would tear
  // its socket down for nothing, so it is only asked when it has stopped.
  const retry = useCallback(() => {
    retryRelay();
    if (yjsDown) {
      setSyncBannerDismissed(false);
      retryYjs();
    }
  }, [retryRelay, retryYjs, yjsDown]);
  const seatReplaced = isSeatReplacedError(relayError);
  // The relay keeps a collaboration board to signed-in accounts. Joining one
  // without (a session that lapsed, a sign-in hint that was wrong) ends here,
  // at the same sign-in prompt the go-live controls offer.
  const signInRefused = relayError === SIGN_IN_REQUIRED_ERROR;
  useEffect(() => {
    if (signInRefused) openGoLiveSignIn();
  }, [signInRefused]);

  const endSession = session.leaveSession;
  const leaveSession = useCallback(() => {
    // Before the socket closes: a guest's coalesced patch still has to reach the host.
    flushRelayWrites();
    endSession();
    resetPresence();
    resetSubDocs();
    resetHostActivity();
    setComments([]);
  }, [flushRelayWrites, endSession, resetPresence, resetSubDocs, resetHostActivity, setComments]);

  const value = useMemo<CanvasCollabApi>(
    () => ({
      identityEpoch,
      status,
      room,
      role,
      self,
      players,
      spectators,
      error: relayError,
      seatReplaced,
      signInRefused,
      ended,
      isCollaborating,
      isHost,
      session: session.sessionForConsumers,
      getSessionMeta: session.getSessionMeta,
      getPlayback: session.getPlayback,
      subscribePlayback: session.subscribePlayback,
      getRoomState: roomStateStore.get,
      subscribeRoomState: roomStateStore.subscribe,
      publishRoomState: publishState,
      startSession: session.startSession,
      startInterviewSession: session.startInterviewSession,
      joinSession: session.joinSession,
      leaveSession,
      updateInterviewSettings: session.updateInterviewSettings,
      resumeInterviewSession: session.resumeInterviewSession,
      startTimer: session.startTimer,
      pauseTimer: session.pauseTimer,
      resumeTimer: session.resumeTimer,
      resetTimer: session.resetTimer,
      setLocked: session.setLocked,
      publishInterviewEnded: session.publishInterviewEnded,
      setHostFollow: session.setHostFollow,
      setHostFrameFollow: session.setHostFrameFollow,
      patchInterviewRuntime: session.patchInterviewRuntime,
      setSessionIdentity: session.setSessionIdentity,
      retry,
      backendDegraded: session.backendDegraded,
      dismissBackendBanner: session.dismissBackendBanner,
      broadcastCursor,
      broadcastSelection,
      broadcastViewport,
      broadcastDrag,
      broadcastPing,
      broadcastChat,
      broadcastReaction,
      broadcastEditing,
      broadcastSummon,
      broadcastLaser,
      broadcastConnecting,
      comments: comments.comments,
      addComment: comments.addComment,
      replyComment: comments.replyComment,
      resolveComment: comments.resolveComment,
      removeComment: comments.removeComment,
      broadcastCandidateActivity,
      subDocs: liveSubDocs,
      updateSubDocPayload,
      emit,
      setComments: comments.setComments,
    }),
    [
      identityEpoch,
      status,
      room,
      role,
      self,
      players,
      spectators,
      relayError,
      seatReplaced,
      signInRefused,
      ended,
      isCollaborating,
      isHost,
      // The session hook's fields, not the hook object: that one changes with
      // every playback step the session carries, and the consumer view does not.
      session.sessionForConsumers,
      session.getSessionMeta,
      session.getPlayback,
      session.subscribePlayback,
      roomStateStore,
      publishState,
      session.startSession,
      session.startInterviewSession,
      session.joinSession,
      session.updateInterviewSettings,
      session.resumeInterviewSession,
      session.startTimer,
      session.pauseTimer,
      session.resumeTimer,
      session.resetTimer,
      session.setLocked,
      session.publishInterviewEnded,
      session.setHostFollow,
      session.setHostFrameFollow,
      session.patchInterviewRuntime,
      session.setSessionIdentity,
      session.backendDegraded,
      session.dismissBackendBanner,
      leaveSession,
      retry,
      // The broadcasters, not the whole `presence` object: that one changes on
      // every inbound flush, and would drag every collab consumer along with it.
      // Likewise the sub-docs and the host's activity logs, which ride their
      // own contexts: they change per keystroke and per relayed beat.
      // `liveSubDocs` is the store's one lifetime object (mutated in place), so
      // listing it here never re-memoizes.
      broadcastCursor,
      broadcastSelection,
      broadcastViewport,
      broadcastDrag,
      broadcastPing,
      broadcastChat,
      broadcastReaction,
      broadcastEditing,
      broadcastSummon,
      broadcastLaser,
      broadcastConnecting,
      comments,
      broadcastCandidateActivity,
      liveSubDocs,
      updateSubDocPayload,
      emit,
    ],
  );

  const presenceValue = useMemo<CanvasPresenceApi>(
    () => ({ peers, pings, followId, setFollowId, broadcastPing, reactions, summonedBy }),
    [peers, pings, followId, setFollowId, broadcastPing, reactions, summonedBy],
  );

  const subDocsValue = useMemo<CanvasSubDocsApi>(
    () => ({
      getSubDocs,
      subscribeSubDocs,
      setSubDocs,
      updateSubDocPayload,
      getSubDocCursors,
      subscribeSubDocCursors,
      emitSubDoc,
      registerRelayFlush,
    }),
    [
      getSubDocs,
      subscribeSubDocs,
      setSubDocs,
      updateSubDocPayload,
      getSubDocCursors,
      subscribeSubDocCursors,
      emitSubDoc,
      registerRelayFlush,
    ],
  );

  const hostActivityValue = useMemo<CanvasHostActivityApi>(
    () => ({ hostCandidateActivity }),
    [hostCandidateActivity],
  );

  // What the end/removal banners call this room: a collab or Video Creatives
  // room read "Removed from the interview" when its host removed someone.
  const roomNoun =
    session.sessionMeta.kind !== 'interview'
      ? 'room'
      : session.sessionMeta.boardPurpose === 'study'
        ? 'study board'
        : 'interview';

  return (
    <CanvasCollabContext.Provider value={value}>
      <CanvasPresenceContext.Provider value={presenceValue}>
        <CanvasPeerSelectionContext.Provider value={peerSelections}>
          <CanvasSubDocsContext.Provider value={subDocsValue}>
            <CanvasHostActivityContext.Provider value={hostActivityValue}>
              {children}
            </CanvasHostActivityContext.Provider>
          </CanvasSubDocsContext.Provider>
        </CanvasPeerSelectionContext.Provider>
      </CanvasPresenceContext.Provider>
      {session.backendDegraded &&
      !session.bannerDismissed &&
      session.sessionMeta.kind === 'interview' ? (
        <SoloFallbackBanner
          // Not "solo mode": the body says the relay still works, so the room is
          // live and shared — only cloud persistence is missing.
          title="Running without cloud persistence"
          message="Durable guest invite links and session history are unavailable. The live relay still works, so the room stays shared."
          onDismiss={session.dismissBackendBanner}
        />
      ) : persistenceError && !persistenceBannerDismissed ? (
        <SoloFallbackBanner
          title="Cloud persistence interrupted"
          message={persistenceError}
          onDismiss={() => setPersistenceBannerDismissed(true)}
        />
      ) : syncOffline && !syncBannerDismissed ? (
        <SoloFallbackBanner
          title={
            ended
              ? `${roomNoun[0]!.toUpperCase()}${roomNoun.slice(1)} ended`
              : kicked
                ? `Removed from the ${roomNoun}`
                : admissionPending
                  ? 'Waiting for the host'
                  : lockPending
                    ? 'Board locked'
                    : undefined
          }
          message={
            ended
              ? endedBannerMessage(roomNoun, isHost)
              : kicked
                ? `The host removed you from this ${roomNoun}. Your edits are no longer shared; ask the host for a new invite to rejoin.`
                : admissionPending
                  ? 'The host has not admitted you yet. Anything you type or draw is kept on this device and sent to the room once they let you in; you join automatically.'
                  : lockPending
                    ? 'The host has locked the board, so live updates are paused. They resume automatically when the host unlocks it.'
                    : 'Live document sync is offline. Edits you make now are kept in this tab and merged into the room when the connection returns.'
          }
          onDismiss={() => setSyncBannerDismissed(true)}
          onRetry={admissionPending || kicked || ended ? undefined : retryYjs}
        />
      ) : null}
    </CanvasCollabContext.Provider>
  );
}

/** Wraps CollabState so it (and everything below) can reach the live Y.Doc. */
function YjsCollabBridge({ children }: { children: ReactNode }) {
  const { status, room, role, sharedState, error: relayError = null } = useGameRoom();
  const invitedSession = useGuestSessionContext();
  const isCollaborating = status === 'open' && room != null;
  // The relay socket dropped and is retrying the room, ran out of automatic
  // attempts (CONNECTION_LOST_ERROR: the room is kept, Reconnect dials it
  // again), or is redialling after that Reconnect. None of these left the room,
  // and the document must outlive all of them: it used to be destroyed with the
  // socket, so each reconnect started from an empty one — the edits it held
  // that had not synced were gone, and the first sync replaced whatever was
  // typed or moved meanwhile. Only a pinned room is held (see below), so a
  // first connect is never mistaken for one. A refusal (kick, closed board,
  // full room, seat taken by another tab) still lets the document go.
  const relayReconnecting =
    room != null &&
    (status === 'connecting' || (status === 'error' && relayError === CONNECTION_LOST_ERROR));
  // Prefer durable sessionId as the Yjs room name when present so resume
  // survives relay room rotation; fall back to the live relay room code.
  // Pin the first non-empty room id for the collaboration lifetime so a late
  // sessionId arrival does not flip `room` → `interview:…` and remount/wipe Yjs.
  // Pinning may not start before the session envelope lands, though: `status`
  // turns 'open' on socket open, a commit earlier than the `welcome`/`state`
  // frame, and pinning there named every interview document after the raw relay
  // code — which skips the server's interview authorization entirely.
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
  // Guests are not the session owner, so the collab token mint needs the invite
  // token to prove they were let in. Prefer the live envelope value so a rotated
  // token propagates; fall back to the join link when the envelope has not landed.
  // The envelope never carries it (publicSessionMeta strips it) and the guest gate
  // takes it out of the link once the invite checks out, so after that the latch
  // the gate left behind is the only holder.
  //
  // Hosts never send one. Remembering that across a role blip (the relay drops
  // and `role` is null until the next welcome) keeps the document from being
  // torn down and minted again on every reconnect.
  // The latch belongs to one room: joining another in place (never passing
  // through no room) as a guest must send that room's invite token.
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
    // The lock as the room last published it: its release is what tells a guest
    // the server refused for it to ask for a document token again. The host
    // latch, not `role`: the role is null while the relay is down.
    locked:
      role !== 'host' &&
      !hostDocumentRef.current.host &&
      envelopeSession.interviewRuntime?.locked === true,
  });
  return <YjsCollabProvider value={yjs}>{children}</YjsCollabProvider>;
}

/**
 * Wraps the canvas subtree with the collaboration relay stack (auth → room →
 * comms) and the collaboration state. When no session is active every consumer
 * reports `isCollaborating === false` and nothing touches the network, so
 * single-user behavior is unchanged.
 */
export function CanvasCollabProvider({ children }: { children: ReactNode }) {
  const { userId, isAnonymous, impersonating } = useAuth();
  const identityEpoch = realtimeIdentityEpoch({ userId, isAnonymous, impersonating });
  return (
    <GameRoomProvider key={identityEpoch}>
      <RealtimeProfileBridge>
        <RoomCommsProvider>
          <YjsCollabBridge>
            <CollabState>{children}</CollabState>
          </YjsCollabBridge>
        </RoomCommsProvider>
      </RealtimeProfileBridge>
    </GameRoomProvider>
  );
}
