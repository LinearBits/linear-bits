/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { IDLE_COLLAB_SUMMARY, useCollabBridgeStore } from '@/store/collab';
import { CanvasCollabContext, CanvasPresenceContext } from './canvasCollabContext';
import type { CanvasCollabApi, CanvasPresenceApi } from './state/collabTypes';
import { LiveStageMicroPill } from './LiveStageMicroPill';

function makeCollab(overrides: Partial<CanvasCollabApi> = {}): CanvasCollabApi {
  return {
    status: 'open',
    room: 'ROOM-1',
    role: 'host',
    self: { id: 'h1', name: 'Host', role: 'host' },
    players: [],
    spectators: [],
    error: null,
    seatReplaced: false,
    signInRefused: false,
    ended: false,
    isCollaborating: true,
    isHost: true,
    session: {
      kind: 'collab',
      interviewRuntime: {
        hostFollow: false,
        locked: false,
        hostFrameFollow: false,
        timer: { durationMs: 0, running: false, endsAt: null, remainingMs: 0 },
      },
    },
    getSessionMeta: () => ({ kind: 'collab' }),
    getPlayback: () => undefined,
    subscribePlayback: () => () => {},
    getRoomState: () => null,
    subscribeRoomState: () => () => {},
    publishRoomState: () => false,
    startSession: vi.fn(async () => null),
    startInterviewSession: vi.fn(async () => null),
    joinSession: vi.fn(),
    leaveSession: vi.fn(),
    updateInterviewSettings: vi.fn(),
    resumeInterviewSession: vi.fn(),
    startTimer: vi.fn(),
    pauseTimer: vi.fn(),
    resumeTimer: vi.fn(),
    resetTimer: vi.fn(),
    setLocked: vi.fn(),
    publishInterviewEnded: () => false,
    setHostFollow: vi.fn(),
    setHostFrameFollow: vi.fn(),
    patchInterviewRuntime: vi.fn(),
    setSessionIdentity: vi.fn(),
    retry: vi.fn(),
    backendDegraded: false,
    dismissBackendBanner: vi.fn(),
    broadcastCursor: vi.fn(),
    broadcastSelection: vi.fn(),
    broadcastViewport: vi.fn(),
    broadcastDrag: vi.fn(),
    broadcastPing: vi.fn(),
    broadcastChat: vi.fn(),
    broadcastReaction: vi.fn(),
    broadcastSummon: vi.fn(),
    comments: [],
    addComment: vi.fn(),
    replyComment: vi.fn(),
    resolveComment: vi.fn(),
    removeComment: vi.fn(),
    broadcastCandidateActivity: vi.fn(),
    subDocs: {},
    updateSubDocPayload: vi.fn(),
    emit: vi.fn(),
    setComments: vi.fn(),
    ...overrides,
  };
}

describe('LiveStageMicroPill', () => {
  beforeEach(() => {
    useCollabBridgeStore.setState({
      hubOpen: false,
      hubTab: 'room',
      summary: IDLE_COLLAB_SUMMARY,
    });
  });

  it('renders nothing outside an active collab session', () => {
    const { container } = render(
      <CanvasCollabContext.Provider value={makeCollab({ isCollaborating: false })}>
        <CanvasPresenceContext.Provider
          value={{
            peers: [],
            pings: [],
            followId: null,
            setFollowId: vi.fn(),
            broadcastPing: vi.fn(),
          }}
        >
          <LiveStageMicroPill />
        </CanvasPresenceContext.Provider>
      </CanvasCollabContext.Provider>,
    );
    expect(container.firstChild).toBeNull();
  });

  it('sends cursor chat, emoji reactions, Follow me toggle, and opens Comments in Hub', () => {
    const collab = makeCollab();
    const presence: CanvasPresenceApi = {
      peers: [],
      pings: [],
      followId: null,
      setFollowId: vi.fn(),
      broadcastPing: vi.fn(),
    };

    render(
      <CanvasCollabContext.Provider value={collab}>
        <CanvasPresenceContext.Provider value={presence}>
          <LiveStageMicroPill />
        </CanvasPresenceContext.Provider>
      </CanvasCollabContext.Provider>,
    );

    fireEvent.click(screen.getByText('Follow me'));
    expect(collab.setHostFollow).toHaveBeenCalledWith(true);
    expect(collab.broadcastSummon).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByTitle('Cursor chat (/)'));
    const input = screen.getByLabelText('Cursor chat');
    fireEvent.change(input, { target: { value: 'Look here' } });
    expect(collab.broadcastChat).toHaveBeenCalledWith('Look here');

    fireEvent.click(screen.getByRole('button', { name: 'React' }));
    fireEvent.click(screen.getByRole('button', { name: 'React 🎉' }));
    expect(collab.broadcastReaction).toHaveBeenCalledWith('🎉', 0, 0);

    fireEvent.click(screen.getByTitle('Open comments'));
    expect(useCollabBridgeStore.getState().hubOpen).toBe(true);
    expect(useCollabBridgeStore.getState().hubTab).toBe('comments');
  });
});
