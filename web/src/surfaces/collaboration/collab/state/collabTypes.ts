import type { Dispatch, SetStateAction } from 'react';
import type { Peer, Role, RoomStatus } from '@/surfaces/collaboration/realtime';
import type { InterviewRuntime, InterviewSettings, SessionMeta } from '@/lib/session';
import type { PlaybackState } from '@/lib/session/types';
import type { InterviewLaunchConfig } from '@/lib/interview/interviewLaunch';
import type { InterviewSummary } from '@/platform/api/interviewApi';
import type {
  CanvasComment,
  CanvasOp,
  PeerLocationPayload,
  PeerWire,
} from '../protocol/collabProtocol';
import type {
  SubDocKind,
  SubDocOp,
  SubDocPayload,
  SubDocSnapshot,
} from '../protocol/subdocProtocol';
import type {
  CandidateActivityKind,
  HostCandidateActivity,
} from '../protocol/candidateActivityProtocol';

/** Live, ephemeral state for one remote collaborator. */
export interface PeerPresence {
  id: string;
  name: string;
  color: string;
  cursor?: { x: number; y: number };
  selection: string[];
  /** Centre of their screen in world units, plus the visible world size when known. */
  viewport?: { x: number; y: number; zoom: number; w?: number; h?: number; page?: string };
  /** nodeId → live drag position + timestamp while a peer is dragging it. */
  drags: Record<string, { x: number; y: number; at: number }>;
  /** Cursor chat they are typing (cleared when they close it or it goes quiet). */
  chat?: { text: string; at: number };
  /** The card they are typing in, refreshed while they type. */
  editing?: { id: string; at: number };
  /** They asked everyone to follow their view. */
  summoning?: boolean;
  /** Laser pointer trail (ephemeral world points). */
  laser?: { points: { x: number; y: number; t: number }[]; at: number };
  /** The wire they are dragging out between panels, while they drag it. */
  connecting?: PeerWire & { at: number };
  /** Active LinearBits surface/route when collaborating across pages. */
  location?: PeerLocationPayload & { at: number };
  lastSeen: number;
}

/** An emoji reaction floating up from a world point. */
export interface CanvasReaction {
  id: string;
  peerId: string;
  name: string;
  color: string;
  emoji: string;
  x: number;
  y: number;
  createdAt: number;
}

/** The slice of a peer that panel headers draw: who has which nodes selected. */
export type PeerSelection = Pick<PeerPresence, 'id' | 'name' | 'color' | 'selection'>;

/** Ephemeral radar ping pulse on the canvas. */
export interface CanvasPing {
  id: string;
  peerId: string;
  name: string;
  color: string;
  x: number;
  y: number;
  text?: string | undefined;
  createdAt: number;
}

/** Ephemeral in-panel cursors keyed by node id → peer id. */
export type SubDocCursorPeers = Record<
  string,
  { name: string; color: string; x: number; y: number; line?: number; at: number }
>;
export type SubDocCursorMap = Record<string, SubDocCursorPeers>;

export interface CanvasCommsMessage {
  id: string;
  fromId: string;
  authorKey: string;
  name: string;
  text: string;
  at: number;
}

export interface CanvasCommsReaction {
  id: string;
  fromId: string;
  emoji: string;
  at: number;
}

export interface CanvasCommsApi {
  messages: readonly CanvasCommsMessage[];
  reactions: readonly CanvasCommsReaction[];
  readyIds: ReadonlySet<string>;
  ready: boolean;
  sendChat: (text: string) => void;
  sendReaction: (emoji: string) => void;
  setReady: (ready: boolean) => void;
  selfAuthorKey?: string;
}

export interface CanvasCollabApi {
  /** True when provided by the app-root global collab bridge. */
  isGlobalBridge?: boolean;
  /** Live room comms (chat/reactions) synced when global runtime is active. */
  comms?: CanvasCommsApi;
  // ---- session ----
  identityEpoch?: string;
  status: RoomStatus;
  room: string | null;
  role: Role | null;
  self: Peer | null;
  players: Peer[];
  /** Watch-only seats; not in `players`, but in the room all the same. */
  spectators: Peer[];
  /**
   * Why the relay is not open, in the relay's words (room full, replaced by a
   * reconnect from another tab, lost connection…). Null while nothing is wrong.
   */
  error: string | null;
  /**
   * This seat was taken over by a newer connection from another tab or device.
   * Reconnecting from here would evict that one in turn, so it is not offered.
   */
  seatReplaced: boolean;
  /**
   * The relay refused this collaboration board for want of an account (it
   * admits signed-in accounts only). Retrying cannot help; signing in does.
   */
  signInRefused: boolean;
  /** The relay reports the interview has ended: only the saved board remains. */
  ended: boolean;
  isCollaborating: boolean;
  isHost: boolean;
  /**
   * Active session metadata (solo when not in a room), without the host's
   * playback position: that one changes per scrubber step, and is read through
   * {@link getPlayback} / {@link subscribePlayback} instead.
   */
  session: SessionMeta;
  /**
   * The session as the room's envelope carries it, playback included — what a
   * host publishes. Absent outside the live provider (tests, embeds).
   */
  getSessionMeta?: () => SessionMeta;
  /** The host's playback position (classroom frame follow). Absent outside the live provider. */
  getPlayback?: () => PlaybackState | undefined;
  /** Notified when {@link getPlayback} changes. Absent outside the live provider. */
  subscribePlayback?: (listener: () => void) => () => void;
  /**
   * The room's shared state (the host's envelope and any tool state riding
   * with it), as a store. Read a slice of it with `useSyncExternalStore`
   * instead of the room context, which re-renders its reader on every relay
   * state frame. Absent outside the live provider (tests, embeds).
   */
  getRoomState?: () => unknown;
  /** Notified when {@link getRoomState} changes. Absent outside the live provider. */
  subscribeRoomState?: (listener: () => void) => () => void;
  /** Publish the room's shared state (GameRoomApi.publishState). Absent outside the live provider. */
  publishRoomState?: (state: unknown) => boolean;
  /** Mint a fresh room and host it. */
  startSession: (name?: string) => Promise<string | null>;
  /** Host an interview room with a shared problem. */
  startInterviewSession: (
    problemId: string,
    name?: string,
    config?: InterviewLaunchConfig,
    board?: { purpose: 'interview' | 'study'; title: string },
  ) => Promise<string | null>;
  /** Join an existing room by code. */
  joinSession: (
    code: string,
    name?: string,
    board?: { purpose?: 'interview' | 'study'; title?: string; sessionId?: string },
  ) => void;
  leaveSession: () => void;
  /** Host-only: update interview permission settings (publishes to guests). */
  updateInterviewSettings: (patch: Partial<InterviewSettings>) => void;
  /** Reconnect to a saved interview session (reuses its room + guest token). */
  resumeInterviewSession: (row: InterviewSummary, name?: string) => void;

  // ---- interview facilitation (host-only mutators; all clients read runtime) ----
  /** Start the shared countdown for `durationMs` (sets it as the full length). */
  startTimer: (durationMs: number) => void;
  pauseTimer: () => void;
  /** Resume a paused timer, preserving its original full duration. */
  resumeTimer: () => void;
  resetTimer: () => void;
  /** Lock the board — host broadcasts; guests may apply a local invite lock. */
  setLocked: (locked: boolean) => void;
  /**
   * Host-only: publish the interview's final envelope (board locked, ended)
   * straight to the relay socket, ahead of leaving. True when the socket took it.
   */
  publishInterviewEnded: () => boolean;
  /** Toggle "follow me" — guests mirror the host viewport. */
  setHostFollow: (on: boolean) => void;
  /** Classroom mode — guests mirror the host scrubber on viz panels. */
  setHostFrameFollow: (on: boolean) => void;
  /** Host-only: patch live interview runtime (timer/lock/follow/playback). */
  patchInterviewRuntime: (reduce: (r: InterviewRuntime) => InterviewRuntime) => void;
  /**
   * Restart the relay reconnect after its automatic attempts gave up, and the
   * document transport with it when that one is down too.
   */
  retry: () => void;
  /** True when interview cloud persistence is unavailable (relay-only fallback). */
  backendDegraded: boolean;
  dismissBackendBanner: () => void;
  /** Bind the live session to a durable REST session id / guest token. */
  setSessionIdentity: (p: { sessionId?: string; guestToken?: string }) => void;

  // ---- presence (peers/followId live on CanvasPresenceApi) ----
  /** Throttled local-presence broadcasters, called from the canvas pane. */
  broadcastCursor: (x: number, y: number) => void;
  broadcastSelection: (ids: string[]) => void;
  /** `page`: the board page they are on (boards with pages), so peers draw only same-page presence. */
  broadcastViewport: (v: {
    x: number;
    y: number;
    zoom: number;
    w?: number;
    h?: number;
    page?: string;
  }) => void;
  broadcastDrag: (id: string, x: number, y: number) => void;
  broadcastPing: (x: number, y: number, text?: string) => void;
  /** Cursor chat ('' closes it). Absent outside the live provider (tests, embeds). */
  broadcastChat?: (text: string) => void;
  /** An emoji reaction at a world point. */
  broadcastReaction?: (emoji: string, x: number, y: number) => void;
  /** The card this screen is typing in, or null. */
  broadcastEditing?: (id: string | null) => void;
  /** Spotlight: ask everyone to follow this screen (false releases them). */
  broadcastSummon?: (on: boolean) => void;
  /** Laser pointer trail points. */
  broadcastLaser?: (points: { x: number; y: number; t: number }[]) => void;
  /** The wire this screen is dragging out (null when it ends). */
  broadcastConnecting?: (wire: PeerWire | null) => void;
  /** Active surface/route breadcrumb for cross-surface Jump to Host / Follow. */
  broadcastLocation?: (loc: PeerLocationPayload) => void;

  // ---- comments ----
  comments: CanvasComment[];
  addComment: (x: number, y: number, text: string) => void;
  replyComment: (id: string, text: string) => void;
  resolveComment: (id: string, resolved: boolean) => void;
  removeComment: (id: string) => void;

  // ---- host activity (the candidate timeline lives on CanvasHostActivityApi) ----
  /** Guest-only, coalesced activity signal. Never includes typed or drawn content. */
  broadcastCandidateActivity: (kind: CandidateActivityKind, nodeId?: string) => void;

  // ---- sub-docs (subscriptions and the rest of the API live on CanvasSubDocsApi) ----
  /**
   * The shared panel interiors, as a live view: one object for the session
   * whose contents always match the store. Read it when acting (ending the
   * interview, sending a card to the board); it never re-renders anyone, so
   * anything that renders from sub-docs subscribes through useSubDocsSelector.
   */
  subDocs: Readonly<Record<string, SubDocSnapshot>>;
  /** Stable for the session; the same function as {@link CanvasSubDocsApi.updateSubDocPayload}. */
  updateSubDocPayload: UpdateSubDocPayload;

  // ---- internal wiring (used by the in-canvas doc-sync hook) ----
  /** Send a raw op over the relay (gated: hosts publish state instead of edit ops). */
  emit: (op: CanvasOp) => void;
  /** Comment state owned here but reconciled by the host doc snapshot. */
  setComments: Dispatch<SetStateAction<CanvasComment[]>>;
}

/**
 * Remote presence, split from {@link CanvasCollabApi} because it changes up to
 * once per animation frame while any peer moves — carrying it on the main
 * context re-rendered every collab consumer on every flush.
 */
export interface CanvasPresenceApi {
  peers: PeerPresence[];
  pings: CanvasPing[];
  followId: string | null;
  setFollowId: Dispatch<SetStateAction<string | null>>;
  broadcastPing: (x: number, y: number, text?: string) => void;
  /** Live emoji reactions (each lives a couple of seconds). */
  reactions?: CanvasReaction[];
  /** The peer whose spotlight this screen is following, if any. */
  summonedBy?: string | null;
}

/**
 * Write a sub-doc payload through whichever transport is live (Yjs map or
 * relay envelope) AND the local store, so the writer sees it immediately.
 */
type UpdateSubDocPayload = (
  nodeId: string,
  kind: SubDocKind,
  updater: (prev: SubDocPayload | null) => SubDocPayload,
) => void;

/**
 * Shared panel interiors (whiteboard scenes, collab editors, notes) keyed by
 * node id, split from {@link CanvasCollabApi} because they change on every
 * keystroke and every inbound patch. The value is stable for the session: the
 * snapshots sit in an external store that readers subscribe to by slice, so a
 * panel re-renders for its own node rather than for every edit in the room.
 */
export interface CanvasSubDocsApi {
  /** The current snapshots; subscribe with {@link subscribeSubDocs}. */
  getSubDocs: () => Readonly<Record<string, SubDocSnapshot>>;
  subscribeSubDocs: (listener: () => void) => () => void;
  setSubDocs: Dispatch<SetStateAction<Record<string, SubDocSnapshot>>>;
  updateSubDocPayload: UpdateSubDocPayload;
  /** Node-scoped cursor snapshots keep pointer traffic out of the whole provider tree. */
  getSubDocCursors: (nodeId: string) => SubDocCursorPeers;
  subscribeSubDocCursors: (nodeId: string, listener: () => void) => () => void;
  emitSubDoc: (op: SubDocOp) => void;
  /**
   * Register a panel's coalesced relay writes. Leaving the session flushes them
   * before it disconnects, so they still go out on the open socket.
   */
  registerRelayFlush: (flush: () => void) => () => void;
}

/**
 * The host's interview timeline, split from {@link CanvasCollabApi} so a
 * candidate-activity beat re-renders only its readers.
 */
export interface CanvasHostActivityApi {
  /** Privacy-safe candidate activity retained for the host's interview timeline. */
  hostCandidateActivity: HostCandidateActivity[];
}
