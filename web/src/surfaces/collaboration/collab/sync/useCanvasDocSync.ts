import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { Edge } from '@xyflow/react';
import { usePublishState, type Role } from '@/surfaces/collaboration/realtime';
import {
  buildRoomEnvelope,
  buildSessionRoomState,
  extractCanvasDoc,
  type RoomSharedEnvelope,
} from '@/surfaces/collaboration/realtime/roomState';
import { useCanvasCollab } from '../CanvasCollabProvider';
import { useCanvasSubDocs, useSubDocsSelector } from '../canvasCollabContext';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import type { CanvasDoc } from '../protocol/collabProtocol';
import {
  commentsSignature,
  docSignature,
  mergeRemoteEdges,
  mergeRemoteNodes,
  peerEdgeSelectionId,
  sharedEdge,
  sharedNode,
} from '../protocol/canvasDoc';
import { subDocSignature, type SubDocKind, type SubDocPayload } from '../protocol/subdocProtocol';
import { snapshotFromPayload } from '../protocol/subdocMerge';
import {
  observeCanvasDoc,
  readCanvasComments,
  readCanvasGraph,
  writeCanvasComments,
  writeCanvasDoc,
} from '../yjs/yjsCanvasBinding';
import { useYjsCollab } from '../yjs/YjsCollabContext';
import { yjsCanvasGraphEnabled, yjsSubdocsEnabled } from '../yjs/yjsConfig';
import { canWriteComments, commentsLockedIn } from '../state/useCommentState';
import { dedupeConsoleChannelNodes } from '@/lib/canvas/channelNodeDedupe';
import { channelFor } from '@/lib/canvas/consoleChannels';
import type { CanvasComment } from '../protocol/collabProtocol';
import { markRemoteCanvasGraph } from './remoteCanvasGraph';

/** Trailing debounce for relay-fallback content publishes (20 msg/s room budget).
 *  750ms cuts write amplification vs 300ms while staying responsive for interviews. */
const CONTENT_PUBLISH_MS = 750;

const SUBDOC_KINDS = new Set<string>(['whiteboard', 'collab-code', 'notes']);

const noRoomStateSubscription = () => () => undefined;

/** Collapse stacked interview channels from a prior unique-id Yjs union. */
function healConsoleChannels(nodes: PanelFlowNode[]): PanelFlowNode[] {
  if (!nodes.some((n) => channelFor(n.data?.kind))) return nodes;
  const healed = dedupeConsoleChannelNodes(nodes);
  return healed.length === nodes.length ? nodes : healed;
}

type SetNodes = (u: PanelFlowNode[] | ((prev: PanelFlowNode[]) => PanelFlowNode[])) => void;
type SetEdges = (u: Edge[] | ((prev: Edge[]) => Edge[])) => void;

interface DocSyncArgs {
  nodes: PanelFlowNode[];
  edges: Edge[];
  setNodes: SetNodes;
  setEdges: SetEdges;
  /** When false (a locked-out/restricted guest) local graph edits are not written to the shared doc. */
  canModifyCanvas?: boolean;
  /**
   * Comment-layer writes still sync when {@link canModifyCanvas} is false (a
   * guest without node moves still pins comments). Defaults from the seat's
   * role and the board lock (a spectator, or a guest on a locked board, is
   * read-only on the relay), so a caller that leaves it out is safe; passing
   * `true` cannot widen that.
   */
  canComment?: boolean;
}

/**
 * The comment-layer write permission the doc sync runs with. The role and the
 * board lock decide for a spectator or a locked-out guest; a caller's flag can
 * only narrow what a writing seat does.
 */
export function resolveCanComment(role: Role | null, requested?: boolean, locked = false): boolean {
  if (!canWriteComments(role, locked)) return false;
  return requested ?? true;
}

/**
 * Skip applying an empty remote graph over a non-empty local workspace until
 * this client has seeded the shared doc (host) or the host has published nodes
 * (guest). Prevents empty-room wipe races on both sides.
 */
export function shouldApplyInitialYjsGraph(input: {
  /** Kept for call-site clarity; hosts and guests share the same empty-room guard. */
  isHost: boolean;
  seeded: boolean;
  localNodeCount: number;
  remoteNodeCount: number;
}): boolean {
  return !(!input.seeded && input.localNodeCount > 0 && input.remoteNodeCount === 0);
}

/**
 * Graph writes must wait for Hocuspocus `onSynced` so a fresh local seed cannot
 * CRDT-union with the server's persisted node map (that race stacked duplicate
 * interview channels: three Boards, three Codes, …). Comment-layer writes also
 * wait for the first accepted graph seed/sync so an empty local comments array
 * is never published as an authoritative wipe.
 */
export function shouldWriteYjsAfterSeed(input: {
  /** Provider has finished the first document sync for this room. */
  synced: boolean;
  seeded: boolean;
  writeKind: 'full' | 'comments';
}): boolean {
  if (!input.synced) return false;
  if (input.seeded) return true;
  return input.writeKind === 'full';
}

/**
 * Pick the comment layer to publish. Until React has applied a Yjs observe into
 * comment state, an empty local array is the cold-boot default — publishing it
 * would delete every pin in the shared map on reconnect/refresh.
 */
export function resolveCommentsForYjsWrite(input: {
  local: CanvasComment[];
  remote: CanvasComment[];
  hydrated: boolean;
}): CanvasComment[] {
  if (!input.hydrated && input.local.length === 0 && input.remote.length > 0) {
    return input.remote;
  }
  return input.local;
}

/**
 * Binds the live canvas document to Yjs/Hocuspocus when that transport is on.
 * On the relay-only fallback (no Yjs) the host publishes the full room state
 * (session + canvas + subDocs) so guests still receive content changes.
 */
export function useCanvasDocSync({
  nodes,
  edges,
  setNodes,
  setEdges,
  canModifyCanvas = true,
  canComment: canCommentArg,
}: DocSyncArgs): void {
  const {
    role,
    isCollaborating,
    session,
    getSessionMeta,
    subscribePlayback,
    getRoomState,
    subscribeRoomState,
    publishRoomState,
    comments,
    setComments,
    broadcastSelection,
  } = useCanvasCollab();
  const canComment = resolveCanComment(role, canCommentArg, commentsLockedIn(session));
  const subDocsStore = useCanvasSubDocs();
  const { getSubDocs, setSubDocs } = subDocsStore;
  // Not the room context: its value changes with every relay state frame, and
  // this hook runs in the canvas stage, which re-rendered whole for frames that
  // never touched the board (a session republish, a toolkit or poker tool's
  // state). The room's state is read below, one slice, through a store.
  const { doc: yjsDoc, mode: yjsMode, synced: yjsDocSynced } = useYjsCollab();
  const yjsTransport = yjsCanvasGraphEnabled();
  // Set from the first Hocuspocus onSynced — the server doc is in the local
  // Y.Doc. Writing before that unions a freshly-minted local seed with whatever
  // the room already persisted (duplicate channel panels on interview rejoin).
  // It stays set while the connection is down: the document is kept across a
  // reconnect, so edits made offline merge when it returns. Holding them back
  // until then left them out of the document, and the first remote observe
  // after the resync replaced the local graph with the remote one.
  const yjsSynced = !!yjsDoc && yjsDocSynced === true;

  // The host stays the host of this document while the relay is down (`role` is
  // null until the next welcome, and stays null once the relay gives up while
  // the document is kept): its graph keeps writing into the document, as panel
  // interiors do (useLatchedHostRole), instead of waiting for the relay while a
  // peer's synced change could replace what it has not written yet.
  const hostLatch = useRef<{ doc: unknown; host: boolean }>({ doc: yjsDoc, host: false });
  if (hostLatch.current.doc !== yjsDoc) hostLatch.current = { doc: yjsDoc, host: false };
  if (role === 'host') hostLatch.current.host = true;
  const isHost = role === 'host' || (role == null && !!yjsDoc && hostLatch.current.host);
  const seededSubDocs = useRef(false);
  const seededYjsGraph = useRef(false);
  const applyingYjs = useRef(false);
  /** True after observe has copied the Yjs comment layer into React (via ref). */
  const commentsHydratedRef = useRef(false);

  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const edgesRef = useRef(edges);
  edgesRef.current = edges;
  const commentsRef = useRef(comments);
  commentsRef.current = comments;
  const sessionRef = useRef(session);
  sessionRef.current = session;
  // What the envelope carries: the full session, read when it is sent, so the
  // host's playback position is included (`session` is the consumer view,
  // which leaves it out, and this stage does not re-render per playback step).
  const getSessionMetaRef = useRef(getSessionMeta);
  getSessionMetaRef.current = getSessionMeta;
  const envelopeSession = () => getSessionMetaRef.current?.() ?? sessionRef.current;
  const isHostRef = useRef(isHost);
  isHostRef.current = isHost;

  useEffect(() => {
    if (!isHost || !isCollaborating || seededSubDocs.current) return;
    seededSubDocs.current = true;
    const initial: Record<string, ReturnType<typeof snapshotFromPayload>> = {};
    for (const n of nodesRef.current) {
      const kind = n.data?.kind;
      const sub = n.data?.subDoc;
      if (kind && SUBDOC_KINDS.has(kind) && sub?.payload) {
        initial[n.id] = snapshotFromPayload(
          n.id,
          kind as SubDocKind,
          sub.rev ?? 0,
          sub.payload as SubDocPayload,
        );
      }
    }
    if (Object.keys(initial).length > 0) {
      setSubDocs((prev) => ({ ...initial, ...prev }));
    }
  }, [isHost, isCollaborating, setSubDocs]);

  useEffect(() => {
    if (!isCollaborating) seededSubDocs.current = false;
  }, [isCollaborating]);

  const knownNodeIds = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!isCollaborating) {
      knownNodeIds.current = null;
      return;
    }
    const previous = knownNodeIds.current;
    if (previous?.size === nodes.length && nodes.every((node) => previous.has(node.id))) return;
    const current = new Set(nodes.map((node) => node.id));
    knownNodeIds.current = current;
    if (!previous) return;
    const removed = [...previous].filter((id) => !current.has(id));
    if (removed.length === 0) return;
    // Keep snapshots for remote panels that this graph has not seen yet.
    setSubDocs((docs) => {
      if (!removed.some((id) => Object.prototype.hasOwnProperty.call(docs, id))) return docs;
      const next = { ...docs };
      for (const id of removed) delete next[id];
      return next;
    });
  }, [isCollaborating, nodes, setSubDocs]);

  useEffect(() => {
    seededYjsGraph.current = false;
    commentsHydratedRef.current = false;
  }, [yjsDoc]);

  // After onSynced, the server doc is in the local Y.Doc. If it already has a
  // graph, mark seeded so comment-only writers (board-locked guests) are not
  // stuck when observeDeep stays quiet on an identical reconnect. Do NOT clear
  // seeded on disconnect — writes are already gated on `yjsSynced`, and clearing
  // stranded comment sync until the next graph mutation.
  useEffect(() => {
    if (!yjsSynced || !yjsDoc || seededYjsGraph.current) return;
    if (readCanvasGraph(yjsDoc).nodes.length > 0) seededYjsGraph.current = true;
  }, [yjsSynced, yjsDoc]);

  // Memoized: these ran on every render of a component that re-renders with the
  // collab context, i.e. on every inbound presence op.
  const interviewSig = useMemo(
    () => (session.interview ? JSON.stringify(session.interview) : ''),
    [session.interview],
  );
  const runtimeSig = useMemo(
    () => (session.interviewRuntime ? JSON.stringify(session.interviewRuntime) : ''),
    [session.interviewRuntime],
  );

  const sessionPublishKey = [session.kind, session.activeProblemId, interviewSig, runtimeSig].join(
    '|',
  );

  // Content channels that must ride the relay envelope because Yjs is off.
  const relayCanvas = !yjsCanvasGraphEnabled();
  const relaySubdocs = !yjsSubdocsEnabled();
  const relayContent = relayCanvas || relaySubdocs;

  const canvasRevRef = useRef(0);
  const buildEnvelope = (): RoomSharedEnvelope => {
    if (!relayContent) return buildSessionRoomState(envelopeSession());
    const canvas: CanvasDoc | undefined = relayCanvas
      ? {
          v: 1,
          rev: ++canvasRevRef.current,
          nodes: nodesRef.current.map(sharedNode),
          edges: edgesRef.current.map(sharedEdge),
          removedPanels: [],
          removedEdges: [],
          comments: commentsRef.current,
        }
      : undefined;
    return buildRoomEnvelope(envelopeSession(), {
      ...(relayCanvas && canvas ? { canvas } : {}),
      ...(relaySubdocs ? { subDocs: getSubDocs() } : {}),
    });
  };
  const publishRef = useRef(() => {});
  publishRef.current = () => {
    publishRoomState?.(buildEnvelope());
  };

  // Session metadata (timer/lock/follow) publishes immediately; in relay
  // fallback the envelope always carries content too so late joiners replay it.
  usePublishState(isHost && isCollaborating, [sessionPublishKey], () => {
    publishRef.current();
  });
  // Playback steps publish from the store, without re-rendering the stage.
  const publishesSession = isHost && isCollaborating;
  useEffect(() => {
    if (!publishesSession || !subscribePlayback) return;
    return subscribePlayback(() => publishRef.current());
  }, [publishesSession, subscribePlayback]);

  // Content changes (canvas graph, sub-docs) publish debounced on the fallback.
  // Only a collaborating host publishes, so nobody else pays for the
  // signatures — docSignature stringifies each node twice, on every nodes
  // change. The sub-doc store is only subscribed to while it rides the relay.
  const publishesContent = isHost && isCollaborating && relayContent;
  const subSig = useSubDocsSelector(
    publishesContent && relaySubdocs ? subDocsStore : null,
    subDocSignature,
  );
  const contentSig = useMemo(() => {
    if (!publishesContent) return '';
    const canvasSig = relayCanvas ? docSignature(nodes, edges, comments) : '';
    return `${canvasSig}~${subSig}`;
  }, [publishesContent, relayCanvas, nodes, edges, comments, subSig]);

  useEffect(() => {
    if (!publishesContent) return;
    const t = setTimeout(() => publishRef.current(), CONTENT_PUBLISH_MS);
    return () => clearTimeout(t);
  }, [contentSig, publishesContent]);

  // Guest side of the fallback: mirror the host's canvas doc from the envelope.
  // Selected from the room's state store: the stage re-renders when the host
  // publishes a new revision of the canvas, not for every frame (and never when
  // this client does not mirror the relay canvas at all). Every frame is parsed
  // afresh, and a tool republishing the envelope (`{ ...shared, toolkit }`)
  // repeats the canvas under a new identity, so a canvas at the revision
  // already selected, or a frame without one, keeps the selection — the effect
  // below skips a revision it applied either way.
  const mirrorsRelayCanvas = !isHost && isCollaborating && relayCanvas;
  const selectedCanvas = useRef<CanvasDoc | null>(null);
  const readRemoteCanvas = (): CanvasDoc | null => {
    if (!mirrorsRelayCanvas || !getRoomState) {
      selectedCanvas.current = null;
      return null;
    }
    const next = extractCanvasDoc(getRoomState());
    const last = selectedCanvas.current;
    if (!next || (last && last.rev === next.rev)) return last;
    selectedCanvas.current = next;
    return next;
  };
  const remoteCanvas = useSyncExternalStore(
    subscribeRoomState ?? noRoomStateSubscription,
    readRemoteCanvas,
    readRemoteCanvas,
  );
  const appliedCanvasRev = useRef(0);
  const mergedByRemoteRef = useRef<WeakMap<PanelFlowNode, PanelFlowNode> | null>(null);
  if (!mergedByRemoteRef.current) mergedByRemoteRef.current = new WeakMap();
  useEffect(() => {
    if (!isCollaborating) {
      appliedCanvasRev.current = 0;
      canvasRevRef.current = 0;
    }
  }, [isCollaborating]);

  useEffect(() => {
    if (isHost || !isCollaborating || !relayCanvas) return;
    const remote = remoteCanvas;
    if (!remote || remote.rev === appliedCanvasRev.current) return;
    // The relay delivers envelopes in order, so a lower rev is not a stale
    // frame: the host reconnected (or reloaded) and its counter restarted at 1.
    // Waiting for it to climb past the old rev froze the guest's board.
    appliedCanvasRev.current = remote.rev;
    const merged = healConsoleChannels(
      mergeRemoteNodes(nodesRef.current, remote.nodes, mergedByRemoteRef.current!),
    );
    const mergedEdges = mergeRemoteEdges(edgesRef.current, remote.edges);
    markRemoteCanvasGraph(merged, mergedEdges);
    setNodes(merged);
    setEdges(mergedEdges);
    setComments(remote.comments);
  }, [remoteCanvas, isHost, isCollaborating, relayCanvas, setNodes, setEdges, setComments]);

  // Keyed on the document, not on the relay being open: the document outlives a
  // relay-socket blip, and a graph that stopped following it for that long would
  // be written back over what peers changed meanwhile.
  useEffect(() => {
    if (!yjsTransport || yjsMode !== 'transport' || !yjsDoc) return;
    return observeCanvasDoc(yjsDoc, (live) => {
      if (applyingYjs.current) return;
      const local = nodesRef.current;
      if (
        !shouldApplyInitialYjsGraph({
          isHost,
          seeded: seededYjsGraph.current,
          localNodeCount: local.length,
          remoteNodeCount: live.nodes.length,
        })
      ) {
        return;
      }
      // First accepted remote observe counts as synced — unlock comment writes.
      seededYjsGraph.current = true;
      const merged = healConsoleChannels(
        mergeRemoteNodes(local, live.nodes, mergedByRemoteRef.current!),
      );
      // A remote update that lands mid-drag must not yank the node out from
      // under the pointer.
      const localById = new Map(local.map((n) => [n.id, n]));
      const applied = merged.map((n) => {
        const current = localById.get(n.id);
        return current?.dragging ? current : n;
      });
      // Keep the ref in lockstep before setState so a same-tick full-doc write
      // cannot publish the pre-hydrate empty comments array and wipe pins.
      commentsRef.current = live.comments;
      commentsHydratedRef.current = true;
      // A peer's change, not this user's: undo must not restore over it.
      const appliedEdges = mergeRemoteEdges(edgesRef.current, live.edges);
      markRemoteCanvasGraph(applied, appliedEdges);
      setNodes(applied);
      setEdges(appliedEdges);
      setComments(live.comments);
    });
  }, [yjsTransport, yjsMode, yjsDoc, isHost, setNodes, setEdges, setComments]);

  // Prefix distinguishes full-doc vs comments-only writes so a guest without
  // node-move rights can still sync pins without pushing node/edge mutations.
  const yjsWriteSig = useMemo(() => {
    if (!yjsTransport || yjsMode !== 'transport') return '';
    // A drag or resize ships once, when it settles — not on every pointer move.
    const midGesture = nodes.some((n) => n.dragging || n.resizing);
    if (canModifyCanvas) {
      if (midGesture) return '';
      return `full:${docSignature(nodes, edges, comments)}`;
    }
    if (!canComment) return '';
    return `comments:${commentsSignature(comments)}`;
  }, [yjsTransport, yjsMode, canModifyCanvas, canComment, nodes, edges, comments]);

  useEffect(() => {
    if (!yjsWriteSig || !yjsDoc || !yjsSynced) return;
    // While the relay is down nobody is treated as collaborating, so the caller's
    // permission flags read as a solo board's. Only the host, who needs none,
    // keeps writing through that; a guest's write waits for the relay (and for
    // the permissions it carries) and is made then.
    if (!isCollaborating && !isHost) return;
    const writeKind = yjsWriteSig.startsWith('comments:') ? 'comments' : 'full';
    if (
      !shouldWriteYjsAfterSeed({
        synced: yjsSynced,
        seeded: seededYjsGraph.current,
        writeKind,
      })
    )
      return;
    applyingYjs.current = true;
    // Observers may deliver the echo on a microtask — hold the guard until after that tick.
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      applyingYjs.current = false;
    };
    try {
      // Read through the refs and key the effect on the content signature alone. Listing the
      // raw arrays here defeated the `yjsWriteSig` gate entirely — React compares deps by
      // identity, so every selection, hover or remote `setNodes` handed us fresh arrays and
      // rewrote the whole shared doc, which each peer then echoed back.
      const commentsToWrite = resolveCommentsForYjsWrite({
        local: commentsRef.current,
        remote: readCanvasComments(yjsDoc),
        hydrated: commentsHydratedRef.current,
      });
      if (writeKind === 'comments') {
        // Skip no-op reconnect publishes that would only echo the remote layer.
        if (!commentsHydratedRef.current && commentsRef.current.length === 0) {
          release();
          return;
        }
        writeCanvasComments(yjsDoc, commentsToWrite);
      } else {
        const subdocTransport = yjsSubdocsEnabled();
        writeCanvasDoc(
          yjsDoc,
          { nodes: nodesRef.current, edges: edgesRef.current, comments: commentsToWrite },
          { omitSubDocs: subdocTransport, seedSubDocs: subdocTransport && isHostRef.current },
        );
        seededYjsGraph.current = true;
      }
    } catch {
      release();
      return;
    }
    queueMicrotask(release);
    const raf =
      typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => release()) : 0;
    return () => {
      if (raf) cancelAnimationFrame(raf);
      release();
    };
  }, [yjsWriteSig, yjsDoc, yjsSynced, isCollaborating, isHost]);

  // Selected edges ride the same list as `edge:<id>`: readers that look ids up
  // as nodes (halos, header avatars) find no such node and skip them.
  const selKey = useMemo(
    () =>
      [
        ...nodes.filter((n) => n.selected).map((n) => n.id),
        ...edges.filter((e) => e.selected).map((e) => peerEdgeSelectionId(e.id)),
      ]
        .sort()
        .join('\0'),
    [nodes, edges],
  );
  useEffect(() => {
    if (!isCollaborating) return;
    broadcastSelection(selKey ? selKey.split('\0') : []);
  }, [selKey, isCollaborating, broadcastSelection]);
}
