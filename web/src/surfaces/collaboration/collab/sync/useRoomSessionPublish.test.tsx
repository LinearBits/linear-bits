/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSession } from '@/lib/session/types';
import { IDLE_COLLAB_SUMMARY, useCollabBridgeStore } from '@/store/collab';
import { CanvasCollabProvider } from '../CanvasCollabProvider';
import { CanvasCollabContext } from '../canvasCollabContext';
import { RootCollabBridgeProvider } from '../RootCollabBridgeProvider';
import type { CanvasCollabApi } from '../state/collabTypes';
import { useRoomSessionPublish } from './useRoomSessionPublish';

vi.mock('../GlobalCollabRuntime', () => ({
  default: () => null,
}));

function makeCollabStub(overrides: Partial<CanvasCollabApi> = {}): CanvasCollabApi {
  const session = defaultSession('interview');
  return {
    status: 'idle',
    room: null,
    role: null,
    self: null,
    players: [],
    spectators: [],
    error: null,
    seatReplaced: false,
    signInRefused: false,
    ended: false,
    isCollaborating: false,
    isHost: false,
    session,
    getSessionMeta: () => session,
    publishRoomState: () => false,
    startSession: async () => null,
    startInterviewSession: async () => null,
    joinSession: () => {},
    leaveSession: () => {},
    updateInterviewSettings: () => {},
    resumeInterviewSession: () => {},
    startTimer: () => {},
    pauseTimer: () => {},
    resumeTimer: () => {},
    resetTimer: () => {},
    setLocked: () => {},
    publishInterviewEnded: () => false,
    setHostFollow: () => {},
    setHostFrameFollow: () => {},
    patchInterviewRuntime: () => {},
    retry: () => {},
    backendDegraded: false,
    dismissBackendBanner: () => {},
    setSessionIdentity: () => {},
    broadcastCursor: () => {},
    broadcastSelection: () => {},
    broadcastViewport: () => {},
    broadcastDrag: () => {},
    broadcastPing: () => {},
    comments: [],
    addComment: () => {},
    replyComment: () => {},
    resolveComment: () => {},
    removeComment: () => {},
    broadcastCandidateActivity: () => {},
    subDocs: {},
    updateSubDocPayload: () => {},
    emit: () => {},
    setComments: () => {},
    ...overrides,
  };
}

describe('useRoomSessionPublish', () => {
  beforeEach(() => {
    useCollabBridgeStore.setState({
      runtimeRequested: false,
      runtimeReady: false,
      hubOpen: false,
      hubTab: 'room',
      commentsDrawerOpen: false,
      readMessageCount: 0,
      surface: null,
      summary: IDLE_COLLAB_SUMMARY,
      liveActions: null,
      pendingCommands: [],
      toolkitPanelLoader: null,
      quickActionError: null,
    });
  });

  it('mounts inside RootCollabBridgeProvider + CanvasCollabProvider without requiring an ancestor GameRoomProvider', () => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <RootCollabBridgeProvider>
        <CanvasCollabProvider>{children}</CanvasCollabProvider>
      </RootCollabBridgeProvider>
    );

    expect(() => renderHook(() => useRoomSessionPublish(), { wrapper })).not.toThrow();
  });

  it('publishes session envelope via publishRoomState when collaborating as host, including playback steps', () => {
    const publishRoomState = vi.fn(() => true);
    let playbackListener: (() => void) | null = null;
    const subscribePlayback = vi.fn((listener: () => void) => {
      playbackListener = listener;
      return () => {
        playbackListener = null;
      };
    });
    const fullSession = {
      ...defaultSession('interview'),
      activeProblemId: 'two-sum',
    };

    const collab = makeCollabStub({
      role: 'host',
      isHost: true,
      isCollaborating: true,
      session: fullSession,
      getSessionMeta: () => fullSession,
      subscribePlayback,
      publishRoomState,
    });

    renderHook(() => useRoomSessionPublish(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <CanvasCollabContext.Provider value={collab}>{children}</CanvasCollabContext.Provider>
      ),
    });

    expect(publishRoomState).toHaveBeenCalledTimes(1);
    expect(publishRoomState).toHaveBeenCalledWith(
      expect.objectContaining({
        session: expect.objectContaining({
          kind: 'interview',
          activeProblemId: 'two-sum',
        }),
      }),
    );

    act(() => {
      playbackListener?.();
    });
    expect(publishRoomState).toHaveBeenCalledTimes(2);
  });

  it('does not publish when not collaborating as host', () => {
    const publishRoomState = vi.fn(() => true);
    const collab = makeCollabStub({
      role: 'guest',
      isHost: false,
      isCollaborating: true,
      publishRoomState,
    });

    renderHook(() => useRoomSessionPublish(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <CanvasCollabContext.Provider value={collab}>{children}</CanvasCollabContext.Provider>
      ),
    });

    expect(publishRoomState).not.toHaveBeenCalled();
  });
});
