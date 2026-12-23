/**
 * @vitest-environment happy-dom
 *
 * The invite flow against the real share-state module. The sibling suites mock
 * `readShareFromUrl` / `consumeGuestTokenFromUrl` with a static object, so the
 * token never leaves their "URL" — and leaving the URL is exactly what the gate
 * does once an invite checks out (the candidate's address bar must not keep a
 * live capability). Everything that re-read the stripped address bar afterwards
 * broke: the gate flipped to "Interview closed", the account gate swapped the
 * room for a sign-in wall, and the join and the collab-token mint went out
 * without the token the server requires.
 */
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { buildInterviewInviteUrl, consumeGuestTokenFromUrl } from '@/store/navigation/shareState';
import { GuestNameGate } from './GuestNameGate';
import { InterviewAccountGate } from './InterviewAccountGate';
import type { PublicSessionProbe } from './guestGateProbe';
import { clearGuestInviteToken } from '@/store/session/guestInviteToken';
import { clearGuestSessionContext } from '@/store/session/guestSessionStore';
import { useInterviewGuestGate } from './useInterviewGuestGate';

const mocks = vi.hoisted(() => ({
  probe: vi.fn<(token: string) => Promise<PublicSessionProbe>>(),
  joinSession: vi.fn(),
  setLocked: vi.fn(),
  requestAdmission: vi.fn(),
  auth: {} as Record<string, unknown>,
}));

vi.mock('@/platform/api/interviewApi', () => ({
  requestInterviewAdmission: (...args: unknown[]) => mocks.requestAdmission(...args),
}));

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    joinSession: mocks.joinSession,
    isCollaborating: false,
    status: 'idle',
    setLocked: mocks.setLocked,
  }),
}));

vi.mock('@/store/interview/hostRoom', () => ({ isPersistedInterviewHostRoom: () => false }));

vi.mock('./guestGateProbe', () => ({
  probePublicInterviewSession: (token: string) => mocks.probe(token),
}));

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => mocks.auth }));

const ROOM = 'ABCD';
const TOKEN = 'tok-123';

const activeSession = {
  id: 's1',
  title: 'Frontend loop',
  status: 'active' as const,
  canvasLocked: false,
  roomCode: ROOM,
};

/** The address bar a candidate lands on: room + interview markers in the query, token in the hash. */
function openInvite() {
  const url = new URL(buildInterviewInviteUrl({}, ROOM, TOKEN), 'http://localhost');
  window.history.replaceState(null, '', url.pathname + url.search + url.hash);
}

function anonymousGuest(extra: Record<string, unknown> = {}) {
  return {
    loading: false,
    configured: true,
    isAnonymous: true,
    profile: { id: 'g1', is_anonymous: true, ...extra },
  };
}

const settle = (ms = 50) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });

beforeEach(() => {
  mocks.probe.mockReset();
  mocks.probe.mockResolvedValue({ kind: 'ok', session: activeSession });
  mocks.joinSession.mockReset();
  mocks.setLocked.mockReset();
  mocks.requestAdmission.mockReset();
  mocks.requestAdmission.mockResolvedValue({
    ok: true,
    status: 200,
    data: { profileId: 'p1', role: 'guest', admissionStatus: 'pending', displayName: 'Ada' },
  });
  mocks.auth = anonymousGuest();
  clearGuestSessionContext(createTestRuntime());
  clearGuestInviteToken();
  openInvite();
});

describe('guest gate on a real invite URL', () => {
  it('stays on the name prompt once the probe succeeds and the token has left the address bar', async () => {
    const phases: string[] = [];
    const { result } = renderHook(() => {
      const gate = useInterviewGuestGate();
      phases.push(gate.phase);
      return gate;
    });
    await waitFor(() => expect(result.current.phase).not.toBe('loading'));
    // The bug was a second pass over the URL the gate had just rewritten.
    await settle();

    expect(phases.filter((phase, i) => phase !== phases[i - 1])).toEqual(['loading', 'name']);
    expect(window.location.hash).not.toContain('guestToken');
    expect(window.location.search).toContain('sessionKind=interview');
  });

  it('admits and joins with the invite token the address bar no longer carries', async () => {
    const { result } = renderHook(() => useInterviewGuestGate());
    await waitFor(() => expect(result.current.phase).toBe('name'));
    await settle();
    expect(result.current.phase).toBe('name');
    expect(window.location.hash).not.toContain('guestToken');

    await act(async () => result.current.submit('Ada'));
    expect(mocks.requestAdmission).toHaveBeenCalledWith(TOKEN, 'Ada');
    await waitFor(() =>
      expect(mocks.joinSession).toHaveBeenCalledWith(ROOM, 'Ada', {
        purpose: 'interview',
        title: 'Frontend loop',
        sessionId: 's1',
      }),
    );
  });

  it('re-validates the invite when the gate remounts after the token left the address bar', async () => {
    const first = renderHook(() => useInterviewGuestGate());
    await waitFor(() => expect(first.result.current.phase).toBe('name'));
    await settle();
    first.unmount();
    expect(window.location.hash).not.toContain('guestToken');

    // A new realtime identity re-keys the canvas subtree, so the gate can remount
    // between the probe and the candidate typing a name.
    const second = renderHook(() => useInterviewGuestGate());
    await waitFor(() => expect(second.result.current.phase).toBe('name'));
    await settle();
    expect(second.result.current.phase).toBe('name');
    expect(mocks.probe).toHaveBeenLastCalledWith(TOKEN);
  });

  it('still closes a durable interview link that never carried a token', async () => {
    window.history.replaceState(null, '', '/learn/studio?room=ZZZZ&sessionKind=interview');
    const { result } = renderHook(() => useInterviewGuestGate());
    await waitFor(() => expect(result.current.phase).toBe('closed'));
    expect(mocks.probe).not.toHaveBeenCalled();
  });

  it('keeps the closed verdict when the server says the invite is gone', async () => {
    mocks.probe.mockResolvedValue({ kind: 'closed' });
    const { result } = renderHook(() => useInterviewGuestGate());
    await waitFor(() => expect(result.current.phase).toBe('closed'));
    // Nothing was validated, so the link is left exactly as it arrived.
    expect(window.location.hash).toContain(`guestToken=${TOKEN}`);
  });
});

describe('GuestNameGate on a real invite URL', () => {
  it('gives the invited candidate a name field and keeps it', async () => {
    render(<GuestNameGate />);
    expect(await screen.findByLabelText('Your name')).toBeTruthy();
    await settle(150);

    expect(screen.getByLabelText('Your name')).toBeTruthy();
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toBe('Join “Frontend loop”');
    expect(screen.queryByText('Interview closed')).toBeNull();
  });
});

describe('InterviewAccountGate on a real invite URL', () => {
  const room = () => (
    <InterviewAccountGate>
      <div data-testid="room">room</div>
      <GuestNameGate />
    </InterviewAccountGate>
  );

  it('keeps the invited guest in the room after the gate strips the token and auth re-renders', async () => {
    const { rerender } = render(room());
    expect(screen.getByTestId('room')).toBeTruthy();
    await screen.findByLabelText('Your name');
    expect(window.location.hash).not.toContain('guestToken');

    mocks.auth = anonymousGuest({ display_name: 'Guest' });
    rerender(room());
    await settle();

    expect(screen.getByTestId('room')).toBeTruthy();
    expect(screen.queryByText('Sign in free to create a board.')).toBeNull();
    expect(screen.getByLabelText('Your name')).toBeTruthy();
  });

  it('remembers the invite it saw, whoever strips the address bar afterwards', async () => {
    const bare = () => (
      <InterviewAccountGate>
        <div data-testid="room">room</div>
      </InterviewAccountGate>
    );
    const { rerender } = render(bare());
    expect(screen.getByTestId('room')).toBeTruthy();

    consumeGuestTokenFromUrl();
    mocks.auth = anonymousGuest({ display_name: 'Guest' });
    rerender(bare());

    expect(screen.getByTestId('room')).toBeTruthy();
  });

  it('keeps the stage once the invite is forgotten: the tool is open without an account', async () => {
    const bare = () => (
      <InterviewAccountGate>
        <div data-testid="room">room</div>
      </InterviewAccountGate>
    );
    const { rerender } = render(bare());
    consumeGuestTokenFromUrl();
    clearGuestInviteToken();
    rerender(bare());

    expect(screen.queryByText('Sign in free to create a board.')).toBeNull();
    expect(screen.getByTestId('room')).toBeTruthy();
  });
});
