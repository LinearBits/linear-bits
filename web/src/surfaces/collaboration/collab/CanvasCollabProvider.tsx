import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { defaultSession, type SessionMeta } from '@/lib/session';
import { useAuth } from '@/platform/session/authContext';
import { isAnonymousHost, openGoLiveSignIn } from '@/hooks/anonymousHost';
import { useGameRoom, type Peer } from '@/surfaces/collaboration/realtime';
import { SIGN_IN_REQUIRED_ERROR } from '@linearbits/realtime';
import { applyEditToComments, guestCommentOpAllowed } from './protocol/canvasDoc';
import { isCanvasOp, isCommentEditOp, isEditOp, type CanvasOp } from './protocol/collabProtocol';
import { isSubDocOp } from './protocol/subdocProtocol';
import { resolveSubDocSenderRole } from './protocol/subdocPermissions';
import {
  CANDIDATE_ACTIVITY_TAG,
  isCandidateActivityOp,
} from './protocol/candidateActivityProtocol';
import { useYjsCollab } from './yjs/YjsCollabContext';
import { CollabSyncBanners } from './CollabSyncBanners';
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
import {
  GameRoomProvider,
  RealtimeProfileBridge,
  RoomCommsProvider,
} from '@/surfaces/collaboration/realtime';
import {
  SYNC_OFFLINE_GRACE_MS,
  YjsCollabBridge,
  createRoomStateStore,
  isSeatReplacedError,
  useSettledAfter,
} from './canvasCollabHelpers';

export { SYNC_OFFLINE_GRACE_MS, isSeatReplacedError } from './canvasCollabHelpers';
export type { PeerPresence } from './state/collabTypes';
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

  const [roomStateStore] = useState(createRoomStateStore);
  useEffect(() => {
    roomStateStore.set(sharedState);
  }, [roomStateStore, sharedState]);

  const emit = useCallback(
    (op: CanvasOp) => {
      if (isEditOp(op) && (role === 'host' || role === 'spectator')) return;
      send(op);
    },
    [send, role],
  );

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
    broadcastLocation,
    reactions,
    summonedBy,
  } = presence;
  const { setComments } = comments;

  useEffect(() => {
    return subscribe((data, fromId) => {
      const roster = rosterRef.current;
      if (isCandidateActivityOp(data)) {
        appendCandidateActivity(fromId, data[CANDIDATE_ACTIVITY_TAG], data.nodeId);
        return;
      }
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
        if (
          isHost &&
          isCommentEditOp(op) &&
          canWriteComments(
            resolveSubDocSenderRole(fromId, roster),
            commentsLockedIn(sessionMetaRef.current),
          )
        ) {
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

  const retry = useCallback(() => {
    retryRelay();
    if (yjsDown) {
      setSyncBannerDismissed(false);
      retryYjs();
    }
  }, [retryRelay, retryYjs, yjsDown]);
  const seatReplaced = isSeatReplacedError(relayError);
  const signInRefused = relayError === SIGN_IN_REQUIRED_ERROR;
  useEffect(() => {
    if (signInRefused) openGoLiveSignIn();
  }, [signInRefused]);

  const endSession = session.leaveSession;
  const leaveSession = useCallback(() => {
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
      broadcastLocation,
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
      broadcastLocation,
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
      <CollabSyncBanners
        backendDegraded={session.backendDegraded}
        bannerDismissed={session.bannerDismissed}
        sessionKind={session.sessionMeta.kind}
        dismissBackendBanner={session.dismissBackendBanner}
        persistenceError={persistenceError}
        persistenceBannerDismissed={persistenceBannerDismissed}
        dismissPersistenceBanner={() => setPersistenceBannerDismissed(true)}
        syncOffline={syncOffline}
        syncBannerDismissed={syncBannerDismissed}
        dismissSyncBanner={() => setSyncBannerDismissed(true)}
        ended={ended}
        kicked={kicked}
        admissionPending={Boolean(admissionPending)}
        lockPending={Boolean(lockPending)}
        roomNoun={roomNoun}
        isHost={isHost}
        retryYjs={retryYjs}
      />
    </CanvasCollabContext.Provider>
  );
}

function IsolatedCanvasCollabProvider({ children }: { children: ReactNode }) {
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

export function CanvasCollabProvider({
  children,
  isolated = false,
}: {
  children: ReactNode;
  isolated?: boolean;
}) {
  const existing = useContext(CanvasCollabContext);
  if (!isolated && existing?.isGlobalBridge) return <>{children}</>;
  return <IsolatedCanvasCollabProvider>{children}</IsolatedCanvasCollabProvider>;
}
