/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { defaultInterviewRuntime } from '@/lib/session';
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

function renderHub(collab: CanvasCollabApi, overrides: Partial<CanvasPresenceApi> = {}) {
  const presence: CanvasPresenceApi = {
    peers: [],
    pings: [],
    followId: null,
    setFollowId: vi.fn(),
    broadcastPing: vi.fn(),
    ...overrides,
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
  return presence;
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
    renderHub(collab);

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

  it('filters chat by author or message and clears search after sending', () => {
    const collab = makeCollab();
    const comms = collab.comms!;
    comms.messages = [
      { id: 'a', name: 'Ada', text: 'Hello', authorKey: 'p2', fromId: 'p2', at: 1000 },
      { id: 'b', name: 'Host', text: 'Welcome', authorKey: 'p1', fromId: 'p1', at: 2000 },
    ];
    renderHub(collab);
    fireEvent.click(screen.getByRole('tab', { name: /Chat & feed/ }));
    const search = screen.getByLabelText('Search room chat');
    fireEvent.change(search, { target: { value: 'ADA' } });
    expect(screen.queryByText('Welcome')).toBeNull();
    expect(screen.getByText('1 of 2')).toBeTruthy();
    fireEvent.change(search, { target: { value: 'welcome' } });
    expect(screen.queryByText('Hello')).toBeNull();
    const draft = screen.getByLabelText('Message room');
    fireEvent.change(draft, { target: { value: 'Hi' } });
    expect(screen.getByText('2 / 240 characters')).toBeTruthy();
    fireEvent.keyDown(draft, { key: 'Enter' });
    expect(comms.sendChat).toHaveBeenCalledWith('Hi');
    expect(screen.getByText('Hello')).toBeTruthy();
  });

  it('finds reply authors and orders threads by the most recent reply', () => {
    const collab = makeCollab();
    collab.comments.push({
      ...collab.comments[0]!,
      id: 'c2',
      text: 'Second thread',
      authorId: 'p2',
      authorName: 'Ada',
      at: 2,
      replies: [{ id: 'r1', text: 'Yes', authorId: 'p1', authorName: 'Host', at: 3 }],
    });
    renderHub(collab);
    fireEvent.click(screen.getByRole('tab', { name: /Comments/ }));
    fireEvent.click(screen.getByRole('button', { name: 'My threads' }));
    fireEvent.change(screen.getByLabelText('Search comments and replies'), {
      target: { value: 'host' },
    });
    expect(screen.getByText('2 threads')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Sort threads'), { target: { value: 'recent' } });
    expect(
      screen.getAllByLabelText('Reply to comment')[0]?.closest('.collab-hub__card')?.textContent,
    ).toContain('Second thread');
  });

  it('filters participants by page and lets a follower stop even when the peer is filtered out', () => {
    const { summary } = useCollabBridgeStore.getState();
    const peers = summary.peers.map((peer) =>
      peer.isSelf
        ? peer
        : {
            ...peer,
            location: { url: '/learn/dojo', title: 'Dojo', surface: 'dojo', at: 1 },
          },
    );
    useCollabBridgeStore.setState({ summary: { ...summary, peers } });
    const presence = renderHub(makeCollab(), { followId: 'p2' });
    fireEvent.click(screen.getByRole('tab', { name: /People & access/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Other pages' }));
    expect(screen.queryByText('Host (you)')).toBeNull();
    expect(screen.getByText('Ada Lovelace')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search participants'), { target: { value: 'host' } });
    expect(screen.queryByText('Ada Lovelace')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Stop following' }));
    expect(presence.setFollowId).toHaveBeenCalledWith(null);
  });

  it('validates pasted invites without URL.parse and refuses to discard interview credentials', () => {
    const collab = makeCollab({ isCollaborating: false, room: null });
    renderHub(collab);
    const input = screen.getByLabelText('Room code');
    const join = screen.getByRole('button', { name: 'Join room' });
    const submit = (value: string) => {
      fireEvent.change(input, { target: { value } });
      fireEvent.click(join);
    };
    const LegacyURL = class extends URL {};
    Object.defineProperty(LegacyURL, 'parse', { value: undefined });
    vi.stubGlobal('URL', LegacyURL);
    try {
      for (const value of ['https://[invalid/?room=ABCD', 'https://example.org/?room=ABCD']) {
        submit(value);
        expect(
          screen.getByText('Use an invite link from this site or enter the room code.'),
        ).toBeTruthy();
      }
      submit('/learn?room=ABCD#guestToken=sample');
      expect(
        screen.getByText('Open the interview invite in your browser to join with its guest token.'),
      ).toBeTruthy();
      expect(collab.joinSession).not.toHaveBeenCalled();
      submit('/learn?room=ABCD');
      expect(collab.joinSession).toHaveBeenCalledWith('ABCD');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('shows the last minute and starts a validated custom session timer', () => {
    const collab = makeCollab();
    collab.session.interviewRuntime = {
      ...defaultInterviewRuntime(),
      timer: { durationMs: 300000, remainingMs: 300000, running: true, endsAt: Date.now() + 30000 },
    };
    renderHub(collab);
    fireEvent.click(screen.getByRole('tab', { name: /Toolkit & saved/ }));
    expect(screen.getByText('Last minute')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Time remaining' })).toBeTruthy();
    const input = screen.getByLabelText('Custom timer in minutes');
    const start = screen.getByRole('button', { name: 'Start custom timer' });
    fireEvent.change(input, { target: { value: '181' } });
    fireEvent.click(start);
    expect(collab.startTimer).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: '12' } });
    fireEvent.click(start);
    expect(collab.startTimer).toHaveBeenCalledWith(720000);
  });
});
