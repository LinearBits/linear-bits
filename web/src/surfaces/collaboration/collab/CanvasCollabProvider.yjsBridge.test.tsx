/**
 * @vitest-environment happy-dom
 *
 * The relay reports `status: 'open'` on socket open — a commit before the
 * `welcome`/`state` frame — so the Yjs room id used to pin to the raw relay room
 * code and interview documents were never named `interview:<sessionId>`. The
 * server authorizes those two names very differently: a freeform code skips
 * every interview gate and rejects account-less candidates outright.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { clearGuestInviteToken, latchGuestInviteToken } from '@/store/session/guestInviteToken';
import {
  clearGuestSessionContext,
  setGuestSessionContext,
} from '@/store/session/guestSessionStore';
import {
  CanvasCollabProvider,
  SYNC_OFFLINE_GRACE_MS,
  useCanvasCollab,
} from './CanvasCollabProvider';

// Rosters and callbacks are hoisted, not rebuilt per render: a fresh array
// identity on every render re-runs the presence effects and never settles.
const mocks = vi.hoisted(() => ({
  sharedState: null as unknown,
  role: 'host' as string | null,
  status: 'connected' as string,
  admissionPending: false,
  persistenceError: null as string | null,
  roomIds: [] as (string | null)[],
  guestTokens: [] as (string | undefined)[],
  players: [{ id: 'me', name: 'Host', role: 'host' }],
  spectators: [] as { id: string; name: string; role: string }[],
  self: { id: 'me', name: 'Host', role: 'host' },
  send: vi.fn(),
  connect: vi.fn(),
  disconnect: vi.fn(),
  subscribe: vi.fn(() => () => {}),
}));

vi.mock('@/surfaces/collaboration/realtime', () => ({
  GameRoomProvider: ({ children }: { children: ReactNode }) => children,
  RoomCommsProvider: ({ children }: { children: ReactNode }) => children,
  RealtimeProfileBridge: ({ children }: { children: ReactNode }) => children,
  useGameRoom: () => ({
    status: 'open',
    room: 'ROOM',
    role: mocks.role,
    self: mocks.self,
    players: mocks.players,
    spectators: mocks.spectators,
    send: mocks.send,
    connect: mocks.connect,
    disconnect: mocks.disconnect,
    sharedState: mocks.sharedState,
    subscribe: mocks.subscribe,
  }),
  fetchNewRoomCode: vi.fn(async () => null),
  makeRoomCode: () => 'ROOM',
  normalizeRoomCode: (c: string) => c.toUpperCase(),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => ({ profile: null }),
}));

const noop = vi.hoisted(() => vi.fn());

vi.mock('./yjs/useYjsCanvasCollab', () => ({
  useYjsCanvasCollab: ({ roomId, guestToken }: { roomId: string | null; guestToken?: string }) => {
    if (mocks.roomIds.at(-1) !== roomId) mocks.roomIds.push(roomId);
    mocks.guestTokens.push(guestToken);
    return {
      doc: null,
      mode: 'transport',
      status: mocks.status,
      admissionPending: mocks.admissionPending,
      persistenceError: mocks.persistenceError,
      mirrorSnapshots: noop,
      writeGraph: noop,
    };
  },
}));

function envelope(session: Record<string, unknown>) {
  return { v: 1, session };
}

function renderBridge() {
  return render(<CanvasCollabProvider>{null}</CanvasCollabProvider>);
}

function JoinSavedBoard() {
  const { joinSession } = useCanvasCollab();
  return (
    <button
      tabIndex={0}
      onClick={() =>
        joinSession('ROOM', 'Peer', {
          purpose: 'study',
          title: 'Graph board',
          sessionId: 'study-1',
        })
      }
    >
      Join saved board
    </button>
  );
}

describe('YjsCollabBridge room id', () => {
  let runtime = createTestRuntime();
  beforeEach(() => {
    runtime = createTestRuntime();
    clearGuestSessionContext(runtime);
    mocks.sharedState = null;
    mocks.role = 'host';
    mocks.status = 'connected';
    mocks.admissionPending = false;
    mocks.persistenceError = null;
    mocks.roomIds = [];
  });

  it('creates no document before the session envelope lands', () => {
    renderBridge();
    expect(mocks.roomIds.every((id) => id === null)).toBe(true);
  });

  it('names an interview document after the durable session', () => {
    const { rerender } = renderBridge();
    mocks.sharedState = envelope({ kind: 'interview', sessionId: 'sess-1' });
    rerender(<CanvasCollabProvider>{null}</CanvasCollabProvider>);
    expect(mocks.roomIds.at(-1)).toBe('interview:sess-1');
  });

  it('keeps using the relay code for a freeform collab room', () => {
    const { rerender } = renderBridge();
    mocks.sharedState = envelope({ kind: 'collab' });
    rerender(<CanvasCollabProvider>{null}</CanvasCollabProvider>);
    expect(mocks.roomIds.at(-1)).toBe('ROOM');
  });

  it('pins the interview name for a guest whose welcome carried the envelope', () => {
    mocks.role = 'guest';
    mocks.sharedState = envelope({ kind: 'interview', sessionId: 'sess-2' });
    renderBridge();
    expect(mocks.roomIds.at(-1)).toBe('interview:sess-2');
  });

  it('pins an invited guest to the durable document when no host envelope is present', () => {
    mocks.role = 'guest';
    latchGuestInviteToken('study-invite');
    setGuestSessionContext(
      { roomCode: 'ROOM', sessionId: 'study-1', title: 'Graph board' },
      runtime,
    );
    window.history.replaceState(null, '', '/learn/studio?room=ROOM&sessionKind=interview');
    render(
      <RuntimeProvider runtime={runtime}>
        <CanvasCollabProvider>
          <JoinSavedBoard />
        </CanvasCollabProvider>
      </RuntimeProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Join saved board' }));
    expect(mocks.roomIds.at(-1)).toBe('interview:study-1');
    clearGuestInviteToken();
  });

  it('tells the user when document sync is offline, once the drop has outlasted the grace', () => {
    vi.useFakeTimers();
    try {
      mocks.status = 'disconnected';
      renderBridge();
      expect(screen.queryByText(/Live document sync is offline/i)).toBeNull();
      act(() => vi.advanceTimersByTime(SYNC_OFFLINE_GRACE_MS));
      expect(screen.getByText(/Live document sync is offline/i)).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows no sync banner while the document is connected', () => {
    renderBridge();
    expect(screen.queryByText(/Live document sync is offline/i)).toBeNull();
  });

  it('warns the room when live collaboration is connected but persistence failed', () => {
    mocks.persistenceError = 'Cloud persistence is temporarily unavailable.';
    renderBridge();
    expect(screen.getByText(/Cloud persistence interrupted/i)).toBeTruthy();
    expect(screen.getByText(/temporarily unavailable/i)).toBeTruthy();
  });

  // A guest held in the interview waiting room was told sync had failed, which
  // reads as a bug to reload away rather than a host action they are waiting on.
  it('says the host has not admitted the guest yet instead of "sync offline"', () => {
    mocks.role = 'guest';
    mocks.status = 'disconnected';
    mocks.admissionPending = true;
    renderBridge();
    expect(screen.getByText(/has not admitted you yet/i)).toBeTruthy();
    expect(screen.getByText(/Waiting for the host/i)).toBeTruthy();
    expect(screen.queryByText(/Live document sync is offline/i)).toBeNull();
  });
});

// The collab-token mint refuses an anonymous candidate an interview document
// without the invite token. The relay envelope never carries it, and the guest
// gate takes it out of the address bar once the invite checks out, so the bridge
// has to read it from the latch the gate left behind.
describe('YjsCollabBridge invite token', () => {
  beforeEach(() => {
    mocks.sharedState = envelope({ kind: 'interview', sessionId: 'sess-3' });
    mocks.role = 'guest';
    mocks.status = 'connected';
    mocks.admissionPending = false;
    mocks.persistenceError = null;
    mocks.roomIds = [];
    mocks.guestTokens = [];
    clearGuestInviteToken();
    window.history.replaceState(null, '', '/learn/studio?room=ROOM&sessionKind=interview');
  });

  it('mints a guest document token with the latched invite token once the address bar lost it', () => {
    latchGuestInviteToken('tok-123');
    renderBridge();
    expect(mocks.guestTokens.at(-1)).toBe('tok-123');
    expect(mocks.guestTokens.every((token) => token === 'tok-123')).toBe(true);
  });

  it('prefers the invite token still in the address bar', () => {
    latchGuestInviteToken('old-token');
    window.history.replaceState(
      null,
      '',
      '/learn/studio?room=ROOM&sessionKind=interview#guestToken=new-token',
    );
    renderBridge();
    expect(mocks.guestTokens.at(-1)).toBe('new-token');
  });

  it('sends no invite token for a guest who never had one', () => {
    renderBridge();
    expect(mocks.guestTokens.every((token) => token === undefined)).toBe(true);
  });

  it('never hands the host an invite token', () => {
    mocks.role = 'host';
    latchGuestInviteToken('tok-123');
    renderBridge();
    expect(mocks.guestTokens.every((token) => token === undefined)).toBe(true);
  });

  it('keeps a latched invite off the host document when the relay role blips', () => {
    latchGuestInviteToken('tok-123');
    mocks.role = null;
    const view = renderBridge();
    expect(mocks.guestTokens.at(-1)).toBe('tok-123');

    mocks.role = 'host';
    view.rerender(<CanvasCollabProvider>{null}</CanvasCollabProvider>);
    expect(mocks.guestTokens.at(-1)).toBeUndefined();

    mocks.role = null;
    view.rerender(<CanvasCollabProvider>{null}</CanvasCollabProvider>);
    expect(mocks.guestTokens.at(-1)).toBeUndefined();
  });
});
