import type { ComponentType } from 'react';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import { create } from 'zustand';
import type { InterviewLaunchConfig } from '@/lib/interview/interviewLaunch';
import { parsePageFromPathname } from '@/lib/navigation/appRoute';
import { parseSearchString } from '@/lib/navigation/shareQuery';
import type { BoardPurpose, SessionKind, SessionRole, TimerState } from '@/lib/session/types';

export type CollabHubTab =
  'overview' | 'boards' | 'scheduling' | 'room' | 'people' | 'chat' | 'comments' | 'tools';

type CollabSurfaceKind =
  | 'home'
  | 'problem'
  | 'canvas'
  | 'interview'
  | 'study-board'
  | 'article'
  | 'room-3d'
  | 'scratch'
  | 'games'
  | 'other';

export interface CollabSurfaceDescriptor {
  surface: CollabSurfaceKind;
  title: string;
  url: string;
  itemId?: string;
  section?: string;
  /** Optional surface-specific action (e.g. open/add active problem or note to a board). */
  onAddToBoard?: (() => void) | undefined;
  addToBoardLabel?: string;
}

export interface CollabPeerSummary {
  id: string;
  name: string;
  color: string;
  role: SessionRole | 'player';
  isSelf?: boolean;
  location?: {
    url: string;
    title: string;
    surface: string;
    section?: string;
    itemId?: string;
    at: number;
  };
}

export interface CollabRuntimeSummary {
  isCollaborating: boolean;
  isConnecting: boolean;
  isHost: boolean;
  role: SessionRole | 'player' | null;
  room: string | null;
  kind: SessionKind;
  boardPurpose?: BoardPurpose;
  locked: boolean;
  hostFollow: boolean;
  hostFrameFollow: boolean;
  followId: string | null;
  summonedBy: string | null;
  timer: TimerState | null;
  peers: readonly CollabPeerSummary[];
  openCommentCount: number;
  totalCommentCount: number;
  messageCount: number;
  syncError?: boolean;
  readOnly?: boolean;
  persistenceError?: string | null;
}

export interface CollabToolkitPanelProps {
  onCloseHub: () => void;
}

export interface CollabHubSlotsModule {
  default: ComponentType<CollabToolkitPanelProps>;
  AdmissionQueue?: ComponentType<{ compact?: boolean }>;
  OverviewPanel?: ComponentType<CollabToolkitPanelProps>;
  BoardsPanel?: ComponentType<CollabToolkitPanelProps>;
  SchedulingPanel?: ComponentType<CollabToolkitPanelProps>;
}

interface CollabLiveActions {
  startSession: (name?: string) => Promise<string | null>;
  startInterviewSession: (
    problemId: string,
    name?: string,
    config?: InterviewLaunchConfig,
    board?: { purpose: BoardPurpose; title: string; problemId?: string },
  ) => Promise<string | null>;
  joinSession: (
    code: string,
    name?: string,
    board?: { purpose?: 'interview' | 'study'; title?: string; sessionId?: string },
  ) => void;
  leaveSession: () => void;
  setFollowId: (peerId: string | null) => void;
  setHostFollow: (on: boolean) => void;
  setHostFrameFollow: (on: boolean) => void;
  setLocked: (locked: boolean) => void;
  broadcastSummon: (on: boolean) => void;
  broadcastChat: (text: string) => void;
  sendRoomChat: (text: string) => void;
  sendRoomReaction: (emoji: string) => void;
}

export type CollabPendingCommand =
  | {
      type: 'startSession';
      name?: string;
      resolve: (code: string | null) => void;
      reject: (err: unknown) => void;
    }
  | {
      type: 'startInterviewSession';
      problemId: string;
      name?: string;
      config?: InterviewLaunchConfig;
      board?: { purpose: BoardPurpose; title: string; problemId?: string };
      resolve: (code: string | null) => void;
      reject: (err: unknown) => void;
    }
  | {
      type: 'joinSession';
      code: string;
      name?: string;
      board?: { purpose?: 'interview' | 'study'; title?: string; sessionId?: string };
    }
  | { type: 'leaveSession' }
  | { type: 'setFollowId'; peerId: string | null }
  | { type: 'setHostFollow'; on: boolean }
  | { type: 'setHostFrameFollow'; on: boolean }
  | { type: 'setLocked'; locked: boolean }
  | { type: 'broadcastSummon'; on: boolean }
  | { type: 'sendRoomChat'; text: string }
  | { type: 'sendRoomReaction'; emoji: string };

export const IDLE_COLLAB_SUMMARY: CollabRuntimeSummary = {
  isCollaborating: false,
  isConnecting: false,
  isHost: false,
  role: null,
  room: null,
  kind: 'solo',
  locked: false,
  hostFollow: false,
  hostFrameFollow: false,
  followId: null,
  summonedBy: null,
  timer: null,
  peers: [],
  openCommentCount: 0,
  totalCommentCount: 0,
  messageCount: 0,
};

const MAX_PENDING_COMMANDS = 24;

export function formatTimerCountdown(timer: TimerState | null, now = Date.now()): string | null {
  if (!timer || timer.durationMs <= 0) return null;
  const ms =
    timer.running && timer.endsAt != null
      ? Math.max(0, timer.endsAt - now)
      : Math.max(0, timer.remainingMs);
  if (!timer.running && ms === 0) return null;
  const totalSec = Math.ceil(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function detectAutoCollabFromLocation(): boolean {
  if (typeof window === 'undefined') return false;
  const page = parsePageFromPathname(window.location.pathname);
  if (page === 'interview') return true;
  const params = parseSearchString(window.location.search);
  return Boolean(
    params.get('room')?.trim() ||
    params.get('guestToken')?.trim() ||
    params.get('canvas')?.trim() ||
    params.get('poker')?.trim(),
  );
}

interface CollabBridgeState {
  runtimeRequested: boolean;
  runtimeReady: boolean;
  hubOpen: boolean;
  hubTab: CollabHubTab;
  commentsDrawerOpen: boolean;
  readMessageCount: number;
  surface: CollabSurfaceDescriptor | null;
  summary: CollabRuntimeSummary;
  liveActions: CollabLiveActions | null;
  pendingCommands: CollabPendingCommand[];
  toolkitPanelLoader: (() => Promise<CollabHubSlotsModule>) | null;
  /** Non-fatal notice shown in micro-pill / header when someone starts quick collab. */
  quickActionError: string | null;

  requestRuntime: () => void;
  setRuntimeReady: (ready: boolean) => void;
  openHub: (tab?: CollabHubTab) => void;
  closeHub: () => void;
  setHubTab: (tab: CollabHubTab) => void;
  setCommentsDrawerOpen: (open: boolean) => void;
  setSurface: (surface: CollabSurfaceDescriptor | null) => void;
  setRuntimeSummary: (summary: CollabRuntimeSummary) => void;
  setLiveActions: (actions: CollabLiveActions | null) => void;
  registerToolkitPanelLoader: (loader: () => Promise<CollabHubSlotsModule>) => void;
  clearQuickActionError: () => void;

  enqueueCommand: (cmd: CollabPendingCommand) => void;
  consumePendingCommands: () => CollabPendingCommand[];

  startSession: (name?: string) => Promise<string | null>;
  startInterviewSession: (
    problemId: string,
    name?: string,
    config?: InterviewLaunchConfig,
    board?: { purpose: BoardPurpose; title: string; problemId?: string },
  ) => Promise<string | null>;
  joinSession: (
    code: string,
    name?: string,
    board?: { purpose?: 'interview' | 'study'; title?: string; sessionId?: string },
  ) => void;
  leaveSession: () => void;
  toggleFollowPeer: (peerId: string) => void;
  setFollowPeer: (peerId: string | null) => void;
  setHostFollow: (on: boolean) => void;
  setHostFrameFollow: (on: boolean) => void;
  setLocked: (locked: boolean) => void;
  broadcastSummon: (on: boolean) => void;
  sendRoomChat: (text: string) => void;
  sendRoomReaction: (emoji: string) => void;
}

export const useCollabBridgeStore = create<CollabBridgeState>((set, get) => ({
  runtimeRequested: detectAutoCollabFromLocation(),
  runtimeReady: false,
  hubOpen: false,
  hubTab: 'overview',
  commentsDrawerOpen: false,
  readMessageCount: 0,
  surface: null,
  summary: IDLE_COLLAB_SUMMARY,
  liveActions: null,
  pendingCommands: [],
  toolkitPanelLoader: null,
  quickActionError: null,

  requestRuntime: () => {
    if (!get().runtimeRequested) set({ runtimeRequested: true });
  },

  setRuntimeReady: (ready) => set({ runtimeReady: ready }),

  openHub: (tab) => {
    const state = get();
    const defaultTab: CollabHubTab = state.summary.isCollaborating ? 'room' : 'overview';
    const nextTab = tab ?? defaultTab;
    set({
      runtimeRequested: true,
      hubOpen: true,
      hubTab: nextTab,
      ...(nextTab === 'chat' ? { readMessageCount: state.summary.messageCount } : {}),
    });
  },

  closeHub: () => set({ hubOpen: false }),

  setHubTab: (tab) =>
    set((state) => ({
      hubTab: tab,
      ...(tab === 'chat' ? { readMessageCount: state.summary.messageCount } : {}),
    })),

  setCommentsDrawerOpen: (open) => set({ runtimeRequested: true, commentsDrawerOpen: open }),

  setSurface: (surface) =>
    set((state) => {
      const prev = state.surface;
      if (
        prev?.surface === surface?.surface &&
        prev?.title === surface?.title &&
        prev?.url === surface?.url &&
        prev?.itemId === surface?.itemId &&
        prev?.section === surface?.section &&
        prev?.onAddToBoard === surface?.onAddToBoard &&
        prev?.addToBoardLabel === surface?.addToBoardLabel
      ) {
        return state;
      }
      return { surface };
    }),

  setRuntimeSummary: (summary) =>
    set((state) => ({
      summary,
      ...(state.hubOpen && state.hubTab === 'chat'
        ? { readMessageCount: summary.messageCount }
        : summary.messageCount < state.readMessageCount
          ? { readMessageCount: summary.messageCount }
          : {}),
    })),

  setLiveActions: (liveActions) => set({ liveActions }),

  registerToolkitPanelLoader: (loader) => {
    if (get().toolkitPanelLoader !== loader) {
      set({ toolkitPanelLoader: loader });
    }
  },

  clearQuickActionError: () => set({ quickActionError: null }),

  enqueueCommand: (cmd) =>
    set((state) => ({
      runtimeRequested: true,
      pendingCommands: [...state.pendingCommands, cmd].slice(-MAX_PENDING_COMMANDS),
    })),

  consumePendingCommands: () => {
    const queued = get().pendingCommands;
    if (queued.length === 0) return queued;
    set({ pendingCommands: [] });
    return queued;
  },

  startSession: (name) => {
    const { liveActions, enqueueCommand } = get();
    if (liveActions) {
      set({ runtimeRequested: true, quickActionError: null });
      return liveActions.startSession(name).catch((err) => {
        set({
          quickActionError: err instanceof Error ? err.message : 'Could not start collaboration.',
        });
        return null;
      });
    }
    return new Promise<string | null>((resolve, reject) => {
      enqueueCommand({
        type: 'startSession',
        ...(name !== undefined ? { name } : {}),
        resolve,
        reject,
      });
    });
  },

  startInterviewSession: (problemId, name, config, board) => {
    const { liveActions, enqueueCommand } = get();
    if (liveActions) {
      set({ runtimeRequested: true, quickActionError: null });
      return liveActions.startInterviewSession(problemId, name, config, board);
    }
    return new Promise<string | null>((resolve, reject) => {
      enqueueCommand({
        type: 'startInterviewSession',
        problemId,
        ...(name !== undefined ? { name } : {}),
        ...(config !== undefined ? { config } : {}),
        ...(board !== undefined ? { board } : {}),
        resolve,
        reject,
      });
    });
  },

  joinSession: (code, name, board) => {
    const { liveActions, enqueueCommand } = get();
    if (liveActions) {
      set({ runtimeRequested: true, quickActionError: null });
      liveActions.joinSession(code, name, board);
      return;
    }
    enqueueCommand({
      type: 'joinSession',
      code,
      ...(name !== undefined ? { name } : {}),
      ...(board !== undefined ? { board } : {}),
    });
  },

  leaveSession: () => {
    const { liveActions, enqueueCommand } = get();
    if (liveActions) {
      liveActions.leaveSession();
      return;
    }
    enqueueCommand({ type: 'leaveSession' });
  },

  toggleFollowPeer: (peerId) => {
    const { summary, liveActions, enqueueCommand } = get();
    const next = summary.followId === peerId ? null : peerId;
    if (liveActions) {
      liveActions.setFollowId(next);
      return;
    }
    enqueueCommand({ type: 'setFollowId', peerId: next });
  },

  setFollowPeer: (peerId) => {
    const { liveActions, enqueueCommand } = get();
    if (liveActions) liveActions.setFollowId(peerId);
    else enqueueCommand({ type: 'setFollowId', peerId });
  },

  setHostFollow: (on) => {
    const { liveActions, enqueueCommand } = get();
    if (liveActions) liveActions.setHostFollow(on);
    else enqueueCommand({ type: 'setHostFollow', on });
  },

  setHostFrameFollow: (on) => {
    const { liveActions, enqueueCommand } = get();
    if (liveActions) liveActions.setHostFrameFollow(on);
    else enqueueCommand({ type: 'setHostFrameFollow', on });
  },

  setLocked: (locked) => {
    const { liveActions, enqueueCommand } = get();
    if (liveActions) liveActions.setLocked(locked);
    else enqueueCommand({ type: 'setLocked', locked });
  },

  broadcastSummon: (on) => {
    const { liveActions, enqueueCommand } = get();
    if (liveActions) liveActions.broadcastSummon(on);
    else enqueueCommand({ type: 'broadcastSummon', on });
  },

  sendRoomChat: (text) => {
    const { liveActions, enqueueCommand } = get();
    if (liveActions) liveActions.sendRoomChat(text);
    else enqueueCommand({ type: 'sendRoomChat', text });
  },

  sendRoomReaction: (emoji) => {
    const { liveActions, enqueueCommand } = get();
    if (liveActions) liveActions.sendRoomReaction(emoji);
    else enqueueCommand({ type: 'sendRoomReaction', emoji });
  },
}));

/** Unread room chat count while Hub chat tab is closed. */
export function selectUnreadChatCount(state: CollabBridgeState): number {
  if (state.hubOpen && state.hubTab === 'chat') return 0;
  return Math.max(0, state.summary.messageCount - state.readMessageCount);
}

onAccountStateCleared(() => {
  useCollabBridgeStore.setState({
    hubOpen: false,
    hubTab: 'overview',
    commentsDrawerOpen: false,
    readMessageCount: 0,
    summary: IDLE_COLLAB_SUMMARY,
    pendingCommands: [],
    quickActionError: null,
  });
});
