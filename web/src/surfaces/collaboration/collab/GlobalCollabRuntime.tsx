import { Suspense, lazy, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { chatAuthorKey, useRoomComms } from '@/surfaces/collaboration/realtime';
import {
  useCollabBridgeStore,
  type CollabPeerSummary,
  type CollabPendingCommand,
  type CollabRuntimeSummary,
} from '@/store/collab';
import { CanvasCollabProvider } from './CanvasCollabProvider';
import {
  useCanvasCollab,
  useCanvasHostActivity,
  useCanvasPresence,
  useCanvasSubDocs,
  usePeerSelectionsOptional,
} from './canvasCollabContext';
import type { CollabBridgeSnapshot } from './collabBridgeTypes';
import type { CanvasCommsApi } from './state/collabTypes';
import { useYjsCollab } from './yjs/YjsCollabContext';

const CollabHubModal = lazy(() =>
  import('./hub/CollabHubModal').then((m) => ({ default: m.CollabHubModal })),
);

const EMPTY_SELECTIONS: CollabBridgeSnapshot['peerSelections'] = [];

export interface GlobalCollabRuntimeProps {
  syncSlot: <K extends keyof CollabBridgeSnapshot>(key: K, value: CollabBridgeSnapshot[K]) => void;
  resetAll: () => void;
}

function GlobalCollabBridgeInner({ syncSlot, resetAll }: GlobalCollabRuntimeProps) {
  const collab = useCanvasCollab();
  const presence = useCanvasPresence();
  const peerSelections = usePeerSelectionsOptional() ?? EMPTY_SELECTIONS;
  const subDocs = useCanvasSubDocs();
  const hostActivity = useCanvasHostActivity();
  const yjs = useYjsCollab();
  const comms = useRoomComms();
  const surface = useCollabBridgeStore((s) => s.surface);
  const hubOpen = useCollabBridgeStore((s) => s.hubOpen);

  const selfAuthorKey = collab.self ? chatAuthorKey(collab.self) : undefined;
  const commsApi = useMemo<CanvasCommsApi>(
    () => ({
      messages: comms.messages,
      reactions: comms.reactions,
      readyIds: comms.readyIds,
      ready: comms.ready,
      sendChat: comms.sendChat,
      sendReaction: comms.sendReaction,
      setReady: comms.setReady,
      ...(selfAuthorKey ? { selfAuthorKey } : {}),
    }),
    [
      comms.messages,
      comms.reactions,
      comms.readyIds,
      comms.ready,
      comms.sendChat,
      comms.sendReaction,
      comms.setReady,
      selfAuthorKey,
    ],
  );

  const bridgedCollab = useMemo(
    () => ({ ...collab, isGlobalBridge: true, comms: commsApi }),
    [collab, commsApi],
  );

  useLayoutEffect(() => {
    syncSlot('collab', bridgedCollab);
  }, [syncSlot, bridgedCollab]);

  useLayoutEffect(() => {
    syncSlot('presence', presence);
  }, [syncSlot, presence]);

  useLayoutEffect(() => {
    syncSlot('peerSelections', peerSelections);
  }, [syncSlot, peerSelections]);

  useLayoutEffect(() => {
    syncSlot('subDocs', subDocs);
  }, [syncSlot, subDocs]);

  useLayoutEffect(() => {
    syncSlot('hostActivity', hostActivity);
  }, [syncSlot, hostActivity]);

  useLayoutEffect(() => {
    syncSlot('yjs', yjs);
  }, [syncSlot, yjs]);

  // Publish lightweight summary into `store/collab` for AppHeader & chrome capsules.
  useEffect(() => {
    const presenceById = new Map(presence.peers.map((p) => [p.id, p]));
    const peers: CollabPeerSummary[] = [
      ...collab.players.map((p) => {
        const pres = presenceById.get(p.id);
        return {
          id: p.id,
          name: p.name,
          color: pres?.color ?? '#3b82f6',
          role: p.role,
          isSelf: p.id === collab.self?.id,
          ...(pres?.location ? { location: pres.location } : {}),
        };
      }),
      ...collab.spectators.map((p) => {
        const pres = presenceById.get(p.id);
        return {
          id: p.id,
          name: p.name,
          color: pres?.color ?? '#64748b',
          role: p.role,
          isSelf: p.id === collab.self?.id,
          ...(pres?.location ? { location: pres.location } : {}),
        };
      }),
    ];

    const runtime = collab.session.interviewRuntime;
    const openCommentCount = collab.comments.filter((c) => !c.resolved).length;
    const nextSummary: CollabRuntimeSummary = {
      isCollaborating: collab.isCollaborating,
      isConnecting: collab.status === 'connecting',
      isHost: collab.isHost,
      role: collab.role,
      room: collab.room,
      kind: collab.session.kind,
      ...(collab.session.boardPurpose ? { boardPurpose: collab.session.boardPurpose } : {}),
      locked: Boolean(runtime?.locked),
      hostFollow: Boolean(runtime?.hostFollow),
      hostFrameFollow: Boolean(runtime?.hostFrameFollow),
      followId: presence.followId,
      summonedBy: presence.summonedBy ?? null,
      timer: runtime?.timer ?? null,
      peers,
      openCommentCount,
      totalCommentCount: collab.comments.length,
      messageCount: comms.messages.length,
      syncError: yjs.status === 'failed' || Boolean(yjs.persistenceError),
      readOnly: collab.role === 'spectator' || (!collab.isHost && Boolean(runtime?.locked)),
      persistenceError: yjs.persistenceError ?? null,
    };
    useCollabBridgeStore.getState().setRuntimeSummary(nextSummary);
  }, [
    collab.isCollaborating,
    collab.status,
    collab.isHost,
    collab.role,
    collab.room,
    collab.session,
    collab.players,
    collab.spectators,
    collab.self?.id,
    collab.comments,
    presence.peers,
    presence.followId,
    presence.summonedBy,
    comms.messages.length,
    yjs.status,
    yjs.persistenceError,
  ]);

  // Bind live action handlers so chrome/header actions execute directly.
  const latestRef = useRef({ collab, presence, comms });
  latestRef.current = { collab, presence, comms };

  useEffect(() => {
    const store = useCollabBridgeStore.getState();
    store.setRuntimeReady(true);
    store.setLiveActions({
      startSession: (name) => latestRef.current.collab.startSession(name),
      startInterviewSession: (problemId, name, config, board) =>
        latestRef.current.collab.startInterviewSession(problemId, name, config, board),
      joinSession: (code, name, board) => latestRef.current.collab.joinSession(code, name, board),
      leaveSession: () => latestRef.current.collab.leaveSession(),
      setFollowId: (peerId) => latestRef.current.presence.setFollowId(peerId),
      setHostFollow: (on) => latestRef.current.collab.setHostFollow(on),
      setHostFrameFollow: (on) => latestRef.current.collab.setHostFrameFollow(on),
      setLocked: (locked) => latestRef.current.collab.setLocked(locked),
      broadcastSummon: (on) => latestRef.current.collab.broadcastSummon?.(on),
      broadcastChat: (text) => latestRef.current.collab.broadcastChat?.(text),
      sendRoomChat: (text) => latestRef.current.comms.sendChat(text),
      sendRoomReaction: (emoji) => latestRef.current.comms.sendReaction(emoji),
    });

    const runPending = (cmd: CollabPendingCommand) => {
      const { collab: c, presence: p, comms: m } = latestRef.current;
      switch (cmd.type) {
        case 'startSession':
          c.startSession(cmd.name).then(cmd.resolve, cmd.reject);
          break;
        case 'startInterviewSession':
          c.startInterviewSession(cmd.problemId, cmd.name, cmd.config, cmd.board).then(
            cmd.resolve,
            cmd.reject,
          );
          break;
        case 'joinSession':
          c.joinSession(cmd.code, cmd.name, cmd.board);
          break;
        case 'leaveSession':
          c.leaveSession();
          break;
        case 'setFollowId':
          p.setFollowId(cmd.peerId);
          break;
        case 'setHostFollow':
          c.setHostFollow(cmd.on);
          break;
        case 'setHostFrameFollow':
          c.setHostFrameFollow(cmd.on);
          break;
        case 'setLocked':
          c.setLocked(cmd.locked);
          break;
        case 'broadcastSummon':
          c.broadcastSummon?.(cmd.on);
          break;
        case 'sendRoomChat':
          m.sendChat(cmd.text);
          break;
        case 'sendRoomReaction':
          m.sendReaction(cmd.emoji);
          break;
      }
    };

    const queued = store.consumePendingCommands();
    for (const cmd of queued) runPending(cmd);

    return () => {
      store.setLiveActions(null);
      store.setRuntimeReady(false);
      resetAll();
    };
  }, [resetAll]);

  // Also drain any commands enqueued concurrently after mount.
  const pendingCount = useCollabBridgeStore((s) => s.pendingCommands.length);
  useEffect(() => {
    if (pendingCount === 0) return;
    const queued = useCollabBridgeStore.getState().consumePendingCommands();
    for (const cmd of queued) {
      switch (cmd.type) {
        case 'startSession':
          collab.startSession(cmd.name).then(cmd.resolve, cmd.reject);
          break;
        case 'startInterviewSession':
          collab
            .startInterviewSession(cmd.problemId, cmd.name, cmd.config, cmd.board)
            .then(cmd.resolve, cmd.reject);
          break;
        case 'joinSession':
          collab.joinSession(cmd.code, cmd.name, cmd.board);
          break;
        case 'leaveSession':
          collab.leaveSession();
          break;
        case 'setFollowId':
          presence.setFollowId(cmd.peerId);
          break;
        case 'setHostFollow':
          collab.setHostFollow(cmd.on);
          break;
        case 'setHostFrameFollow':
          collab.setHostFrameFollow(cmd.on);
          break;
        case 'setLocked':
          collab.setLocked(cmd.locked);
          break;
        case 'broadcastSummon':
          collab.broadcastSummon?.(cmd.on);
          break;
        case 'sendRoomChat':
          comms.sendChat(cmd.text);
          break;
        case 'sendRoomReaction':
          comms.sendReaction(cmd.emoji);
          break;
      }
    }
  }, [pendingCount, collab, presence, comms]);

  const { isCollaborating, broadcastLocation, room: collabRoom, players: collabPlayers } = collab;

  // Broadcast active LinearBits location whenever collaborating across surfaces/routes.
  useEffect(() => {
    if (!isCollaborating || !broadcastLocation) return;
    const loc = surface
      ? {
          url: surface.url,
          title: surface.title,
          surface: surface.surface,
          ...(surface.section ? { section: surface.section } : {}),
          ...(surface.itemId ? { itemId: surface.itemId } : {}),
        }
      : {
          url:
            typeof window !== 'undefined'
              ? `${window.location.pathname}${window.location.search}`
              : '/',
          title: typeof document !== 'undefined' ? document.title || 'Workspace' : 'Workspace',
          surface: 'other',
        };
    broadcastLocation(loc);
  }, [isCollaborating, broadcastLocation, collabRoom, collabPlayers.length, surface]);

  if (!hubOpen) return null;
  return (
    <Suspense fallback={null}>
      <CollabHubModal />
    </Suspense>
  );
}

export default function GlobalCollabRuntime(props: GlobalCollabRuntimeProps) {
  return (
    <CanvasCollabProvider isolated>
      <GlobalCollabBridgeInner {...props} />
    </CanvasCollabProvider>
  );
}
