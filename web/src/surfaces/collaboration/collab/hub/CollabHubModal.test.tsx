/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { IDLE_COLLAB_SUMMARY, useCollabBridgeStore } from '@/store/collab';
import {
  CanvasCollabContext,
  CanvasHostActivityContext,
  CanvasPresenceContext,
} from '../canvasCollabContext';
import type { CanvasCollabApi, CanvasPresenceApi } from '../state/collabTypes';
import { CollabHubModal } from './CollabHubModal';

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => ({ userId: 'u1', isAnonymous: false, impersonating: false }),
}));
vi.mock('@/shell/ToastProvider', () => ({
  useToast: () => ({ push: vi.fn() }),
}));
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ activeItemId: 'two-sum' }),
}));
vi.mock('../SavedCanvasesWidget', () => ({
  SAVED_CANVASES_WIDGET: { Body: () => <div data-testid="saved-canvases-stub" /> },
}));
vi.mock('qrcode.react', () => ({
  QRCodeSVG: () => <div data-testid="qr-stub" />,
}));

function makeCollab(overrides: Partial<CanvasCollabApi> = {}): CanvasCollabApi {
  return {
    status: 'open',
    room: 'ROOM-9999',
    role: 'host',
    self: { id: 'p1', name: 'Host', role: 'host' },
    players: [
      { id: 'p1', name: 'Host', role: 'host' },
      { id: 'p2', name: 'Ada Lovelace', role: 'guest' },
    ],
    spectators: [],
    error: null,
    seatReplaced: false,
    signInRefused: false,
    ended: false,
    isCollaborating: true,
    isHost: true,
    session: { kind: 'interview', boardPurpose: 'study', activeProblemId: 'two-sum' },
    getSessionMeta: () => ({ kind: 'interview' }),
    getPlayback: () => undefined,
    subscribePlayback: () => () => {},
    getRoomState: () => null,
    subscribeRoomState: () => () => {},
    publishRoomState: () => false,
    startSession: vi.fn(async () => 'ROOM-NEW'),
    startInterviewSession: vi.fn(async () => 'INT-NEW'),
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
    comments: [
      {
        id: 'c1',
        x: 10,
        y: 20,
        authorName: 'Host',
        authorId: 'p1',
        text: 'Check complexity',
        resolved: false,
        replies: [],
        at: 1,
      },
    ],
    addComment: vi.fn(),
    replyComment: vi.fn(),
    resolveComment: vi.fn(),
    removeComment: vi.fn(),
    broadcastCandidateActivity: vi.fn(),
    subDocs: {},
    updateSubDocPayload: vi.fn(),
    emit: vi.fn(),
    setComments: vi.fn(),
    comms: {
      messages: [],
      reactions: [],
      readyIds: new Set(),
      ready: false,
      sendChat: vi.fn(),
      sendReaction: vi.fn(),
      setReady: vi.fn(),
      selfAuthorKey: 'p1',
    },
    ...overrides,
  };
}

describe('CollabHubModal', () => {
  beforeEach(() => {
    useCollabBridgeStore.setState({
      runtimeRequested: true,
      runtimeReady: true,
      hubOpen: true,
      hubTab: 'room',
      commentsDrawerOpen: false,
      readMessageCount: 0,
      surface: { surface: 'problem', title: 'Two Sum', url: '/learn/problems/two-sum' },
      summary: {
        ...IDLE_COLLAB_SUMMARY,
        isCollaborating: true,
        room: 'ROOM-9999',
        peers: [
          { id: 'p1', name: 'Host', color: '#10b981', role: 'host', isSelf: true },
          { id: 'p2', name: 'Ada Lovelace', color: '#3b82f6', role: 'guest' },
        ],
        openCommentCount: 1,
      },
      liveActions: null,
      pendingCommands: [],
      toolkitPanelLoader: null,
      quickActionError: null,
    });
  });

  it('navigates all 8 unified sections, supports @mentions in chat, and posts comments', async () => {
    const sendChat = vi.fn();
    const addComment = vi.fn();
    useCollabBridgeStore.setState({
      toolkitPanelLoader: async () => ({
        default: () => <div data-testid="toolkit-stub" />,
        OverviewPanel: () => <div data-testid="overview-stub" />,
        BoardsPanel: () => <div data-testid="boards-stub" />,
        SchedulingPanel: () => <div data-testid="scheduling-stub" />,
      }),
    });
    const collab = makeCollab({
      addComment,
      comms: {
        messages: [],
        reactions: [],
        readyIds: new Set(),
        ready: false,
        sendChat,
        sendReaction: vi.fn(),
        setReady: vi.fn(),
        selfAuthorKey: 'p1',
      },
    });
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
          <CanvasHostActivityContext.Provider value={{ hostCandidateActivity: [] }}>
            <CollabHubModal />
          </CanvasHostActivityContext.Provider>
        </CanvasPresenceContext.Provider>
      </CanvasCollabContext.Provider>,
    );

    expect(screen.getByText('Collaboration')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Overview/ }));
    expect(await screen.findByTestId('overview-stub')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Boards & rooms/ }));
    expect(await screen.findByTestId('boards-stub')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Scheduling/ }));
    expect(await screen.findByTestId('scheduling-stub')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /People & access/ }));
    expect(screen.getByText('Pull everyone to me')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Chat & feed/ }));
    const chatInput = screen.getByLabelText('Message room');
    fireEvent.change(chatInput, { target: { value: 'Hi @Ada' } });
    fireEvent.mouseDown(screen.getByRole('option', { name: '@Ada Lovelace' }));
    fireEvent.keyDown(chatInput, { key: 'Enter' });
    expect(sendChat).toHaveBeenCalledWith('Hi @Ada Lovelace');

    fireEvent.click(screen.getByRole('tab', { name: /Comments/ }));
    const commentInput = screen.getByLabelText('New comment');
    fireEvent.change(commentInput, { target: { value: 'Great O(n) pass' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post' }));
    expect(addComment).toHaveBeenCalledWith(120, 120, 'Great O(n) pass');

    fireEvent.click(screen.getByRole('tab', { name: /Toolkit & saved/ }));
    expect(screen.getByTestId('saved-canvases-stub')).toBeTruthy();
  });
});
