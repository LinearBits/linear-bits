/**
 * @vitest-environment happy-dom
 *
 * The Yjs document used to be keyed on the relay socket being `open`: a blip
 * (status `connecting`, seat kept) dropped the room id, the hook destroyed the
 * Y.Doc, and the reconnect began from an empty document that the host's panels
 * re-seeded over the live one. The room id is now held for as long as the relay
 * is still retrying the same room.
 */
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import {
  CanvasCollabProvider,
  SYNC_OFFLINE_GRACE_MS,
  isSeatReplacedError,
  useCanvasCollab,
} from './CanvasCollabProvider';
import { CONNECTION_LOST_ERROR, KICKED_ERROR, SIGN_IN_REQUIRED_ERROR } from '@linearbits/realtime';
import type { CanvasCollabApi } from './state/collabTypes';

const HOST = { id: 'me', name: 'Host', role: 'host' };

const mocks = vi.hoisted(() => ({
  relayStatus: 'open' as string,
  room: 'ROOM' as string | null,
  self: { id: 'me', name: 'Host', role: 'host' } as {
    id: string;
    name: string;
    role: string;
  } | null,
  role: 'host' as string | null,
  sharedState: null as unknown,
  yjsStatus: 'connected' as string,
  lockPending: false,
  kicked: false,
  ended: false,
  admissionPending: false,
  relayError: null as string | null,
  retryRelay: vi.fn(),
  retryYjs: vi.fn(),
  calls: [] as { roomId: string | null; isCollaborating: boolean; locked?: boolean }[],
  players: [{ id: 'me', name: 'Host', role: 'host' }],
  spectators: [] as { id: string; name: string; role: string }[],
  send: vi.fn(),
  connect: vi.fn(),
  disconnect: vi.fn(),
  publishState: vi.fn(() => true),
  subscribe: vi.fn(() => () => {}),
}));

vi.mock('@/surfaces/collaboration/realtime', () => ({
  GameRoomProvider: ({ children }: { children: ReactNode }) => children,
  RoomCommsProvider: ({ children }: { children: ReactNode }) => children,
  RealtimeProfileBridge: ({ children }: { children: ReactNode }) => children,
  useGameRoom: () => ({
    status: mocks.relayStatus,
    room: mocks.room,
    role: mocks.role,
    self: mocks.self,
    players: mocks.players,
    spectators: mocks.spectators,
    send: mocks.send,
    connect: mocks.connect,
    disconnect: mocks.disconnect,
    publishState: mocks.publishState,
    sharedState: mocks.sharedState,
    subscribe: mocks.subscribe,
    retry: mocks.retryRelay,
    error: mocks.relayError,
  }),
  fetchNewRoomCode: vi.fn(async () => null),
  makeRoomCode: () => 'ROOM',
  normalizeRoomCode: (c: string) => c.toUpperCase(),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => ({ profile: null }),
}));

const openAuthDialog = vi.hoisted(() => vi.fn());
vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog }));

const noop = vi.hoisted(() => vi.fn());

vi.mock('./yjs/useYjsCanvasCollab', () => ({
  useYjsCanvasCollab: (opts: {
    roomId: string | null;
    isCollaborating: boolean;
    locked?: boolean;
  }) => {
    mocks.calls.push({
      roomId: opts.roomId,
      isCollaborating: opts.isCollaborating,
      ...(opts.locked !== undefined ? { locked: opts.locked } : {}),
    });
    return {
      doc: null,
      mode: 'transport',
      status: mocks.yjsStatus,
      synced: false,
      admissionPending: mocks.admissionPending,
      lockPending: mocks.lockPending,
      kicked: mocks.kicked,
      ended: mocks.ended,
      persistenceError: null,
      retry: mocks.retryYjs,
      mirrorSnapshots: noop,
      writeGraph: noop,
    };
  },
}));

function interviewEnvelope(runtime?: Record<string, unknown>) {
  return {
    v: 1,
    session: {
      kind: 'interview',
      sessionId: 'sess-1',
      ...(runtime ? { interviewRuntime: runtime } : {}),
    },
  };
}

// A new element per render: React skips an element it has already rendered.
const tree = () => <CanvasCollabProvider>{null}</CanvasCollabProvider>;

function last() {
  return mocks.calls.at(-1)!;
}

describe('YjsCollabBridge across a relay reconnect', () => {
  beforeEach(() => {
    mocks.relayStatus = 'open';
    mocks.room = 'ROOM';
    mocks.self = HOST;
    mocks.role = 'host';
    mocks.sharedState = interviewEnvelope();
    mocks.yjsStatus = 'connected';
    mocks.lockPending = false;
    mocks.ended = false;
    mocks.relayError = null;
    mocks.calls = [];
  });

  it('holds the document room while the relay socket is retrying', () => {
    const { rerender } = render(tree());
    expect(last()).toMatchObject({ roomId: 'interview:sess-1', isCollaborating: true });

    // The socket dropped; the relay keeps the seat and retries.
    mocks.relayStatus = 'connecting';
    rerender(tree());
    expect(last()).toMatchObject({ roomId: 'interview:sess-1', isCollaborating: true });

    mocks.relayStatus = 'open';
    rerender(tree());
    expect(last()).toMatchObject({ roomId: 'interview:sess-1', isCollaborating: true });
    // One room id for the whole stretch: the hook never saw a reason to rebuild.
    expect(new Set(mocks.calls.map((c) => c.roomId))).toEqual(new Set(['interview:sess-1']));
  });

  // The automatic reconnects ran out (a relay outage longer than the backoff):
  // useRoom clears the seat and reports CONNECTION_LOST_ERROR, but the room was
  // not left. Destroying the document here dropped every edit it had not synced
  // yet, and the fresh one built on Reconnect replaced the board with the
  // room's copy, so what was done during the outage was lost too.
  it('keeps the document through a relay that gave up, and across Reconnect', () => {
    const { rerender } = render(tree());
    expect(last()).toMatchObject({ roomId: 'interview:sess-1', isCollaborating: true });

    mocks.relayStatus = 'error';
    mocks.relayError = CONNECTION_LOST_ERROR;
    mocks.self = null;
    mocks.role = null;
    rerender(tree());
    expect(last()).toMatchObject({ roomId: 'interview:sess-1', isCollaborating: true });

    // Reconnect: the relay dials the same room again, still without a seat.
    mocks.relayStatus = 'connecting';
    mocks.relayError = null;
    rerender(tree());
    expect(last()).toMatchObject({ roomId: 'interview:sess-1', isCollaborating: true });

    mocks.relayStatus = 'open';
    mocks.self = HOST;
    mocks.role = 'host';
    rerender(tree());
    expect(last()).toMatchObject({ roomId: 'interview:sess-1', isCollaborating: true });
    // One document for the whole outage: the hook never had a reason to rebuild.
    expect(new Set(mocks.calls.map((c) => c.roomId))).toEqual(new Set(['interview:sess-1']));
    expect(mocks.calls.every((c) => c.isCollaborating)).toBe(true);
  });

  it('lets the document go when the relay refuses the room', () => {
    const { rerender } = render(tree());
    mocks.relayStatus = 'error';
    mocks.relayError = 'The game server is at capacity. Try again in a moment.';
    mocks.self = null;
    mocks.role = null;
    rerender(tree());
    expect(last()).toMatchObject({ roomId: null, isCollaborating: false });
  });

  it('lets the document go when the host removes this seat', () => {
    const { rerender } = render(tree());
    mocks.relayStatus = 'closed';
    mocks.relayError = KICKED_ERROR;
    mocks.self = null;
    mocks.role = null;
    rerender(tree());
    expect(last()).toMatchObject({ roomId: null, isCollaborating: false });

    // A Reconnect click after that is a new join, not the room it held.
    mocks.relayStatus = 'connecting';
    rerender(tree());
    expect(last()).toMatchObject({ roomId: null, isCollaborating: false });
  });

  it('lets the document go when the session is left', () => {
    const { rerender } = render(tree());
    mocks.relayStatus = 'idle';
    mocks.room = null;
    mocks.self = null;
    mocks.sharedState = null;
    rerender(tree());
    expect(last()).toMatchObject({ roomId: null, isCollaborating: false });
  });

  it('does not treat a first connect as a room it already holds', () => {
    mocks.relayStatus = 'connecting';
    mocks.self = null;
    mocks.role = null;
    mocks.sharedState = null;
    render(tree());
    expect(mocks.calls.every((c) => c.roomId === null && !c.isCollaborating)).toBe(true);
  });

  it('does not carry one room’s document into another', () => {
    const { rerender } = render(tree());
    mocks.relayStatus = 'connecting';
    mocks.room = 'OTHER';
    rerender(tree());
    expect(last().roomId).toBeNull();
  });
});

describe('YjsCollabBridge board lock', () => {
  beforeEach(() => {
    mocks.relayStatus = 'open';
    mocks.room = 'ROOM';
    mocks.self = { id: 'me', name: 'Ada', role: 'guest' };
    mocks.role = 'guest';
    mocks.yjsStatus = 'connected';
    mocks.lockPending = false;
    mocks.calls = [];
  });

  it('tells the document hook when the host locks and unlocks a guest', () => {
    mocks.sharedState = interviewEnvelope({
      timer: { durationMs: 0, running: false, endsAt: null, remainingMs: 0 },
      locked: true,
      hostFollow: false,
      hostFrameFollow: false,
    });
    const { rerender } = render(tree());
    expect(last().locked).toBe(true);

    mocks.sharedState = interviewEnvelope({
      timer: { durationMs: 0, running: false, endsAt: null, remainingMs: 0 },
      locked: false,
      hostFollow: false,
      hostFrameFollow: false,
    });
    rerender(tree());
    expect(last().locked).toBe(false);
  });

  it('never reports the host as locked out', () => {
    mocks.self = HOST;
    mocks.role = 'host';
    mocks.sharedState = interviewEnvelope({
      timer: { durationMs: 0, running: false, endsAt: null, remainingMs: 0 },
      locked: true,
      hostFollow: false,
      hostFrameFollow: false,
    });
    render(tree());
    expect(mocks.calls.every((c) => c.locked === false)).toBe(true);
  });

  it('says the board is locked instead of "sync offline" while a guest waits for the unlock', () => {
    mocks.sharedState = interviewEnvelope();
    mocks.yjsStatus = 'disconnected';
    mocks.lockPending = true;
    render(tree());
    expect(screen.getByText(/Board locked/i)).toBeTruthy();
    expect(screen.getByText(/resume automatically when the host unlocks/i)).toBeTruthy();
    expect(screen.queryByText(/Live document sync is offline/i)).toBeNull();
  });
});

describe('CollabState relay reason and Reconnect', () => {
  let api: CanvasCollabApi | null = null;
  function Probe() {
    api = useCanvasCollab();
    return null;
  }
  const probeTree = () => (
    <CanvasCollabProvider>
      <Probe />
    </CanvasCollabProvider>
  );

  beforeEach(() => {
    api = null;
    mocks.relayStatus = 'open';
    mocks.room = 'ROOM';
    mocks.self = HOST;
    mocks.role = 'host';
    mocks.sharedState = interviewEnvelope();
    mocks.yjsStatus = 'connected';
    mocks.lockPending = false;
    mocks.kicked = false;
    mocks.admissionPending = false;
    mocks.relayError = null;
    mocks.spectators = [];
    mocks.retryRelay.mockReset();
    mocks.retryYjs.mockReset();
  });

  it('exposes the relay reason and names a seat taken by another tab', () => {
    mocks.relayStatus = 'closed';
    mocks.relayError = 'You joined this room from another device or tab.';
    render(probeTree());
    expect(api!.error).toBe('You joined this room from another device or tab.');
    expect(api!.seatReplaced).toBe(true);
    expect(isSeatReplacedError('Lost connection to the game server.')).toBe(false);
    expect(isSeatReplacedError(null)).toBe(false);
  });

  it('opens the sign-in prompt when the relay keeps a board to signed-in accounts', () => {
    openAuthDialog.mockReset();
    mocks.relayStatus = 'error';
    mocks.relayError = SIGN_IN_REQUIRED_ERROR;
    render(probeTree());
    expect(api!.signInRefused).toBe(true);
    expect(api!.seatReplaced).toBe(false);
    expect(openAuthDialog).toHaveBeenCalledTimes(1);
    expect(openAuthDialog).toHaveBeenCalledWith({ tab: 'signup', source: 'collab-go-live' });
  });

  it('lists spectators beside the players', () => {
    mocks.spectators = [{ id: 'w1', name: 'Watcher', role: 'spectator' }];
    render(probeTree());
    expect(api!.spectators).toEqual([{ id: 'w1', name: 'Watcher', role: 'spectator' }]);
  });

  it('retries the relay alone while the document transport is healthy', () => {
    render(probeTree());
    act(() => api!.retry());
    expect(mocks.retryRelay).toHaveBeenCalledTimes(1);
    expect(mocks.retryYjs).not.toHaveBeenCalled();
  });

  it('retries both transports when the document one has stopped too', () => {
    mocks.yjsStatus = 'disconnected';
    render(probeTree());
    act(() => api!.retry());
    expect(mocks.retryRelay).toHaveBeenCalledTimes(1);
    expect(mocks.retryYjs).toHaveBeenCalledTimes(1);
  });
});

describe('CollabState sync-offline banner', () => {
  beforeEach(() => {
    mocks.relayStatus = 'open';
    mocks.room = 'ROOM';
    mocks.self = { id: 'me', name: 'Ada', role: 'guest' };
    mocks.role = 'guest';
    mocks.sharedState = interviewEnvelope();
    mocks.yjsStatus = 'connected';
    mocks.lockPending = false;
    mocks.kicked = false;
    mocks.ended = false;
    mocks.admissionPending = false;
    mocks.relayError = null;
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('gives a dropped document socket a grace period before reporting it offline', () => {
    const { rerender } = render(tree());
    mocks.yjsStatus = 'disconnected';
    rerender(tree());
    expect(screen.queryByText(/Live document sync is offline/i)).toBeNull();

    act(() => vi.advanceTimersByTime(SYNC_OFFLINE_GRACE_MS - 1));
    expect(screen.queryByText(/Live document sync is offline/i)).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByText(/Live document sync is offline/i)).toBeTruthy();
    expect(screen.getByText(/merged into the room when the connection returns/i)).toBeTruthy();
  });

  it('never reports a drop the socket recovered from within the grace', () => {
    const { rerender } = render(tree());
    mocks.yjsStatus = 'disconnected';
    rerender(tree());
    act(() => vi.advanceTimersByTime(SYNC_OFFLINE_GRACE_MS - 500));
    mocks.yjsStatus = 'connecting';
    rerender(tree());
    act(() => vi.advanceTimersByTime(SYNC_OFFLINE_GRACE_MS));
    expect(screen.queryByText(/Live document sync is offline/i)).toBeNull();
  });

  it('reports a failed setup at once', () => {
    mocks.yjsStatus = 'failed';
    render(tree());
    expect(screen.getByText(/Live document sync is offline/i)).toBeTruthy();
  });

  it('tells a removed guest so, with no auto-join promise and no retry', () => {
    mocks.yjsStatus = 'disconnected';
    mocks.kicked = true;
    render(tree());
    expect(screen.getByText(/Removed from the interview/i)).toBeTruthy();
    expect(screen.queryByText(/join automatically/i)).toBeNull();
    expect(screen.queryByText(/Waiting for the host/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /retry/i })).toBeNull();
  });

  // A collab (or Video Creatives) room is no interview: its host removing a
  // player read "Removed from the interview".
  it('names a collab room as a room when its host removes a player', () => {
    mocks.sharedState = { v: 1, session: { kind: 'collab' } };
    mocks.yjsStatus = 'disconnected';
    mocks.kicked = true;
    render(tree());
    expect(screen.getByText(/Removed from the room/i)).toBeTruthy();
    expect(screen.queryByText(/interview/i)).toBeNull();
  });

  it('tells a waiting guest their edits are kept for admission', () => {
    mocks.yjsStatus = 'disconnected';
    mocks.admissionPending = true;
    render(tree());
    expect(screen.getByText(/Waiting for the host/i)).toBeTruthy();
    expect(screen.getByText(/sent to the room once they let you in/i)).toBeTruthy();
  });

  it('gives a guest an ended-interview banner without the host scoring copy', () => {
    mocks.self = { id: 'g1', name: 'Ada', role: 'player' };
    mocks.role = 'player';
    mocks.yjsStatus = 'disconnected';
    mocks.ended = true;
    render(tree());
    expect(screen.getByText(/invite link was closed/i)).toBeTruthy();
    expect(screen.queryByText(/Review and score/i)).toBeNull();
  });

  // The interview guest gate reads `ended` from this context; the provider used
  // to drop it, so the gate only ever saw the runtime envelope's copy.
  it('passes the relay ended state through to consumers', () => {
    let seen: boolean | undefined;
    function Probe() {
      seen = useCanvasCollab().ended;
      return null;
    }
    mocks.yjsStatus = 'disconnected';
    mocks.ended = true;
    render(
      <CanvasCollabProvider>
        <Probe />
      </CanvasCollabProvider>,
    );
    expect(seen).toBe(true);
  });
});
