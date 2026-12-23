/**
 * @vitest-environment happy-dom
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import {
  useInterviewGuestGate,
  WAITING_ROOM_MAX_POLL_MS,
  WAITING_ROOM_POLL_MS,
} from './useInterviewGuestGate';
import {
  bindGuestInviteRoom,
  clearGuestInviteToken,
  latchGuestInviteToken,
} from '@/store/session/guestInviteToken';
import {
  clearGuestSessionContext,
  getGuestSessionContext,
} from '@/store/session/guestSessionStore';
import type { PublicSessionProbe } from './guestGateProbe';

const mocks = vi.hoisted(() => ({
  probe: vi.fn<() => Promise<PublicSessionProbe>>(),
  share: {} as Record<string, unknown> | null,
  joinSession: vi.fn(),
  resumeInterviewSession: vi.fn(),
  setSessionIdentity: vi.fn(),
  findActiveHostedInterview: vi.fn(),
  getInterviewSession: vi.fn(),
  readHostInterviewSession: vi.fn(),
  setLocked: vi.fn(),
  retryRoom: vi.fn(),
  isCollaborating: false,
  status: 'idle' as string,
  seatReplaced: false,
  ended: false,
  requestAdmission: vi.fn(),
  hostMarker: false,
}));

vi.mock('@/platform/api/interviewApi', () => ({
  requestInterviewAdmission: (...args: unknown[]) => mocks.requestAdmission(...args),
  getInterviewSession: (...args: unknown[]) => mocks.getInterviewSession(...args),
}));

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    joinSession: mocks.joinSession,
    resumeInterviewSession: mocks.resumeInterviewSession,
    setSessionIdentity: mocks.setSessionIdentity,
    isCollaborating: mocks.isCollaborating,
    status: mocks.status,
    seatReplaced: mocks.seatReplaced,
    ended: mocks.ended,
    setLocked: mocks.setLocked,
    retry: mocks.retryRoom,
  }),
}));

vi.mock('@/surfaces/collaboration/collab/state/hostSessionStore', () => ({
  readHostInterviewSession: (...args: unknown[]) => mocks.readHostInterviewSession(...args),
}));

vi.mock('@/hooks/interviewSession', () => ({
  findActiveHostedInterview: (...args: unknown[]) => mocks.findActiveHostedInterview(...args),
}));

vi.mock('@/store/navigation/shareState', () => ({
  readShareFromUrl: () => mocks.share,
  consumeGuestTokenFromUrl: () => mocks.share?.guestToken ?? null,
}));

vi.mock('@/store/interview/hostRoom', () => ({
  isPersistedInterviewHostRoom: () => mocks.hostMarker,
}));

vi.mock('./guestGateProbe', () => ({
  probePublicInterviewSession: (...args: unknown[]) => mocks.probe(...(args as [])),
}));

const activeSession = {
  id: 's1',
  title: 'Frontend loop',
  status: 'active' as const,
  canvasLocked: false,
  roomCode: 'ABCD',
};

let runtime = createTestRuntime();

beforeEach(() => {
  mocks.probe.mockReset();
  mocks.joinSession.mockReset();
  mocks.resumeInterviewSession.mockReset();
  mocks.setSessionIdentity.mockReset();
  mocks.findActiveHostedInterview.mockReset();
  mocks.getInterviewSession.mockReset();
  mocks.readHostInterviewSession.mockReset();
  mocks.setLocked.mockReset();
  mocks.retryRoom.mockReset();
  mocks.ended = false;
  mocks.requestAdmission.mockReset();
  mocks.requestAdmission.mockResolvedValue({
    ok: true,
    status: 200,
    data: { profileId: 'p1', role: 'guest', admissionStatus: 'pending', displayName: 'Ada' },
  });
  mocks.isCollaborating = false;
  mocks.status = 'idle';
  mocks.seatReplaced = false;
  mocks.hostMarker = false;
  mocks.findActiveHostedInterview.mockResolvedValue(null);
  mocks.getInterviewSession.mockResolvedValue({
    ok: true,
    status: 200,
    data: { ...activeSession, guestToken: 'saved-invite' },
  });
  mocks.share = { sessionKind: 'interview', guestToken: 'tok' };
  runtime = createTestRuntime();
  clearGuestSessionContext(runtime);
  clearGuestInviteToken(runtime);
});

describe('useInterviewGuestGate', () => {
  it('restores the saved session before a host rejoins from another tab', async () => {
    mocks.hostMarker = true;
    mocks.share = { sessionKind: 'interview', room: 'ABCD' };
    mocks.findActiveHostedInterview.mockResolvedValue({ ...activeSession, id: 'saved' });
    mocks.getInterviewSession.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...activeSession, id: 'saved', guestToken: 'saved-invite' },
    });
    renderHook(() => useInterviewGuestGate());

    await waitFor(() =>
      expect(mocks.resumeInterviewSession).toHaveBeenCalledWith({
        ...activeSession,
        id: 'saved',
      }),
    );
    expect(mocks.joinSession).not.toHaveBeenCalled();
    expect(mocks.setSessionIdentity).toHaveBeenCalledWith({ guestToken: 'saved-invite' });
  });

  it('does not join again after a newer connection replaces this tab', async () => {
    mocks.hostMarker = true;
    mocks.share = { sessionKind: 'interview', room: 'ABCD' };
    mocks.readHostInterviewSession.mockReturnValue({ kind: 'interview', sessionId: 'saved' });
    const { rerender } = renderHook(() => useInterviewGuestGate());

    await waitFor(() => expect(mocks.joinSession).toHaveBeenCalledTimes(1));

    mocks.status = 'connecting';
    rerender();
    mocks.isCollaborating = true;
    mocks.status = 'open';
    rerender();
    mocks.isCollaborating = false;
    mocks.status = 'closed';
    mocks.seatReplaced = true;
    rerender();

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mocks.joinSession).toHaveBeenCalledTimes(1);
  });

  it('does not join again when the relay closes after this tab already opened the room', async () => {
    mocks.hostMarker = true;
    mocks.share = { sessionKind: 'interview', room: 'ABCD' };
    mocks.readHostInterviewSession.mockReturnValue({ kind: 'interview', sessionId: 'saved' });
    const { rerender } = renderHook(() => useInterviewGuestGate());

    await waitFor(() => expect(mocks.joinSession).toHaveBeenCalledTimes(1));

    mocks.status = 'closed';
    rerender();

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mocks.joinSession).toHaveBeenCalledTimes(1);
  });

  it('uses the same-tab copy without fetching a saved session', async () => {
    mocks.hostMarker = true;
    mocks.share = { sessionKind: 'interview', room: 'ABCD' };
    mocks.readHostInterviewSession.mockReturnValue({ kind: 'interview', sessionId: 'saved' });
    renderHook(() => useInterviewGuestGate());

    await waitFor(() => expect(mocks.joinSession).toHaveBeenCalledWith('ABCD'));
    expect(mocks.findActiveHostedInterview).not.toHaveBeenCalled();
  });

  it('shows a retryable error rather than joining an empty room when saved data fails to load', async () => {
    mocks.hostMarker = true;
    mocks.share = { sessionKind: 'interview', room: 'ABCD' };
    mocks.findActiveHostedInterview.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useInterviewGuestGate());

    await waitFor(() => expect(result.current.phase).toBe('error'));
    expect(result.current.restoringHost).toBe(true);
    expect(mocks.joinSession).not.toHaveBeenCalled();
  });

  it('uses an explicit invite even when this browser has a stale host marker', async () => {
    mocks.hostMarker = true;
    mocks.share = { sessionKind: 'interview', guestToken: 'tok', room: 'ABCD' };
    mocks.probe.mockResolvedValue({ kind: 'ok', session: activeSession });
    const { result } = renderHook(() => useInterviewGuestGate());
    await waitFor(() => expect(result.current.phase).toBe('name'));
    expect(mocks.joinSession).not.toHaveBeenCalled();
  });

  it('shows a retryable error when the backend is unreachable, not "closed"', async () => {
    mocks.probe.mockResolvedValue({ kind: 'unreachable' });
    const { result } = renderHook(() => useInterviewGuestGate());
    expect(result.current.phase).toBe('loading');
    await waitFor(() => expect(result.current.phase).toBe('error'));
  });

  it('recovers to the name gate when retry succeeds', async () => {
    mocks.probe
      .mockResolvedValueOnce({ kind: 'unreachable' })
      .mockResolvedValueOnce({ kind: 'ok', session: activeSession });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(RuntimeProvider, { runtime, children });
    const { result } = renderHook(() => useInterviewGuestGate(), { wrapper });
    await waitFor(() => expect(result.current.phase).toBe('error'));

    act(() => result.current.retry());
    await waitFor(() => expect(result.current.phase).toBe('name'));
    expect(result.current.title).toBe('Frontend loop');
    expect(getGuestSessionContext(runtime)).toEqual({
      title: 'Frontend loop',
      roomCode: 'ABCD',
      sessionId: 's1',
    });

    await act(async () => result.current.submit('Ada'));
    await waitFor(() =>
      expect(mocks.joinSession).toHaveBeenCalledWith('ABCD', 'Ada', {
        purpose: 'interview',
        title: 'Frontend loop',
        sessionId: 's1',
      }),
    );
  });

  it('shows closed only when the server positively says so', async () => {
    mocks.probe.mockResolvedValue({ kind: 'closed' });
    const { result } = renderHook(() => useInterviewGuestGate());
    await waitFor(() => expect(result.current.phase).toBe('closed'));
  });

  it('rejects room-only durable interview links without a guest token', async () => {
    mocks.share = { sessionKind: 'interview', room: 'ZZZZ' };
    const { result } = renderHook(() => useInterviewGuestGate());
    await waitFor(() => expect(result.current.phase).toBe('closed'));
    expect(mocks.probe).not.toHaveBeenCalled();
    expect(mocks.joinSession).not.toHaveBeenCalled();
  });

  // The board's URL sync stamps `variant=interview` (the standalone layout) on
  // every canvas URL, so it is no interview marker: a copied collab room link
  // read "Interview closed" over a room that was open.
  it('leaves a collab room link alone though the URL sync stamped variant=interview', async () => {
    mocks.share = { sessionKind: 'collab', variant: 'interview', room: 'JCQGFQTY9RQU' };
    const { result } = renderHook(() => useInterviewGuestGate());
    await act(async () => {});
    expect(result.current.phase).toBe('inactive');
    expect(mocks.probe).not.toHaveBeenCalled();
  });

  it('treats a room link with only variant=interview as a plain room', async () => {
    mocks.share = { variant: 'interview', room: 'ROOM1' };
    const { result } = renderHook(() => useInterviewGuestGate());
    await act(async () => {});
    expect(result.current.phase).toBe('inactive');
  });

  it('does not let an earlier invite in this tab gate a collab room link', async () => {
    latchGuestInviteToken('stale-tok');
    mocks.share = { sessionKind: 'collab', room: 'JCQGFQTY9RQU' };
    const { result } = renderHook(() => useInterviewGuestGate());
    await act(async () => {});
    expect(result.current.phase).toBe('inactive');
    expect(mocks.probe).not.toHaveBeenCalled();
  });

  it('does not let an earlier invite in this tab gate a plain link to another room', async () => {
    latchGuestInviteToken('stale-tok');
    bindGuestInviteRoom('OLDROOM');
    mocks.share = { variant: 'interview', room: 'NEWROOM' };
    const { result } = renderHook(() => useInterviewGuestGate());
    await act(async () => {});
    expect(result.current.phase).toBe('inactive');
    expect(mocks.probe).not.toHaveBeenCalled();
  });

  it('binds the latched invite to the room the server says it opens', async () => {
    mocks.probe.mockResolvedValue({ kind: 'ok', session: activeSession });
    const { result } = renderHook(() => useInterviewGuestGate());
    await waitFor(() => expect(result.current.phase).toBe('name'));
    expect(sessionStorage.getItem('interview:guest-invite-room')).toBe('ABCD');
  });

  it('names no session kind on a link closed before the server described it', async () => {
    mocks.probe.mockResolvedValue({ kind: 'closed' });
    const { result } = renderHook(() => useInterviewGuestGate());
    await waitFor(() => expect(result.current.phase).toBe('closed'));
    expect(result.current.purpose).toBeNull();
  });

  it('prefers the server room code over a stale one in the link', async () => {
    mocks.share = { sessionKind: 'interview', guestToken: 'tok', room: 'OLDROOM' };
    mocks.probe.mockResolvedValue({ kind: 'ok', session: activeSession });
    const { result } = renderHook(() => useInterviewGuestGate());
    await waitFor(() => expect(result.current.phase).toBe('name'));

    await act(async () => result.current.submit('Ada'));
    await waitFor(() =>
      expect(mocks.joinSession).toHaveBeenCalledWith('ABCD', 'Ada', {
        purpose: 'interview',
        title: 'Frontend loop',
        sessionId: 's1',
      }),
    );
  });

  // Without this the collab document's admission gate 403s the guest forever:
  // the pending row it requires is only created by the join-request call.
  it('asks the host to admit the guest before joining the room', async () => {
    mocks.probe.mockResolvedValue({ kind: 'ok', session: activeSession });
    const { result } = renderHook(() => useInterviewGuestGate());
    await waitFor(() => expect(result.current.phase).toBe('name'));

    await act(async () => result.current.submit('Ada'));
    expect(mocks.requestAdmission).toHaveBeenCalledWith('tok', 'Ada');
    await waitFor(() =>
      expect(mocks.joinSession).toHaveBeenCalledWith('ABCD', 'Ada', {
        purpose: 'interview',
        title: 'Frontend loop',
        sessionId: 's1',
      }),
    );
  });

  it('opens a study invite with its board purpose and title', async () => {
    mocks.probe.mockResolvedValue({
      kind: 'ok',
      session: { ...activeSession, title: 'Graph study group', purpose: 'study' },
    });
    const { result } = renderHook(() => useInterviewGuestGate());
    await waitFor(() => expect(result.current.phase).toBe('name'));
    expect(result.current.purpose).toBe('study');
    await act(async () => result.current.submit('Ada'));
    expect(mocks.requestAdmission).toHaveBeenCalledWith('tok', 'Ada');
    expect(mocks.joinSession).toHaveBeenCalledWith('ABCD', 'Ada', {
      purpose: 'study',
      title: 'Graph study group',
      sessionId: 's1',
    });
  });

  // The pending row is what the host admits; joining without one strands the
  // candidate on "waiting for the host" against an empty roster.
  it('keeps the gate open and does not join when admission fails', async () => {
    mocks.probe.mockResolvedValue({ kind: 'ok', session: activeSession });
    mocks.requestAdmission.mockResolvedValue({ ok: false, status: 0, error: 'offline' });
    const { result } = renderHook(() => useInterviewGuestGate());
    await waitFor(() => expect(result.current.phase).toBe('name'));

    await act(async () => result.current.submit('Ada'));
    await waitFor(() => expect(result.current.submitError).toBeTruthy());
    expect(mocks.joinSession).not.toHaveBeenCalled();
    expect(result.current.phase).toBe('name');
  });

  // The server caps the waiting room so a leaked link cannot flood the host's
  // roster; the guest is told it is full, not that their invite is broken.
  it('says the waiting room is full on a 429 and keeps the gate open', async () => {
    mocks.probe.mockResolvedValue({ kind: 'ok', session: activeSession });
    mocks.requestAdmission.mockResolvedValue({
      ok: false,
      status: 429,
      error: 'the waiting room is full',
    });
    const { result } = renderHook(() => useInterviewGuestGate());
    await waitFor(() => expect(result.current.phase).toBe('name'));

    await act(async () => result.current.submit('Ada'));
    await waitFor(() => expect(result.current.submitError).toMatch(/waiting room is full/i));
    expect(mocks.joinSession).not.toHaveBeenCalled();
    expect(result.current.phase).toBe('name');
  });

  it('shows removed access instead of joining a kicked guest', async () => {
    mocks.probe.mockResolvedValue({ kind: 'ok', session: activeSession });
    mocks.requestAdmission.mockResolvedValue({
      ok: true,
      status: 200,
      data: { profileId: 'p1', role: 'guest', admissionStatus: 'kicked', displayName: 'Ada' },
    });
    const { result } = renderHook(() => useInterviewGuestGate());
    await waitFor(() => expect(result.current.phase).toBe('name'));
    await act(async () => result.current.submit('Ada'));
    await waitFor(() => expect(result.current.phase).toBe('denied'));
    expect(mocks.joinSession).not.toHaveBeenCalled();
  });

  it('closes the gate when the invite died between the probe and the join', async () => {
    mocks.probe.mockResolvedValue({ kind: 'ok', session: activeSession });
    mocks.requestAdmission.mockResolvedValue({ ok: false, status: 404, error: 'gone' });
    const { result } = renderHook(() => useInterviewGuestGate());
    await waitFor(() => expect(result.current.phase).toBe('name'));

    await act(async () => result.current.submit('Ada'));
    await waitFor(() => expect(result.current.phase).toBe('closed'));
    expect(mocks.joinSession).not.toHaveBeenCalled();
  });

  it('falls back to the link room when the server omits the code', async () => {
    mocks.share = { sessionKind: 'interview', guestToken: 'tok', room: 'LINKROOM' };
    mocks.probe.mockResolvedValue({
      kind: 'ok',
      session: { ...activeSession, roomCode: null },
    });
    const { result } = renderHook(() => useInterviewGuestGate());
    await waitFor(() => expect(result.current.phase).toBe('name'));

    await act(async () => result.current.submit('Ada'));
    await waitFor(() =>
      expect(mocks.joinSession).toHaveBeenCalledWith('LINKROOM', 'Ada', {
        purpose: 'interview',
        title: 'Frontend loop',
        sessionId: 's1',
      }),
    );
  });

  // The relay only ever answers "not yet" while the host decides, so a guest
  // kicked from the waiting room, or whose interview ended, waited forever.
  describe('waiting room', () => {
    let visibility: DocumentVisibilityState = 'visible';
    let restoreVisibility = () => {};

    beforeEach(() => {
      vi.useFakeTimers();
      visibility = 'visible';
      const spy = vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
      restoreVisibility = () => spy.mockRestore();
    });

    afterEach(() => {
      restoreVisibility();
      vi.useRealTimers();
    });

    /** Advance fake timers and let the admission promises (and their renders) settle. */
    async function flushTimers(ms: number) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
        await vi.advanceTimersByTimeAsync(0);
      });
    }

    function setVisibility(next: DocumentVisibilityState) {
      visibility = next;
      act(() => document.dispatchEvent(new Event('visibilitychange')));
    }

    function answer(admissionStatus: string) {
      return {
        ok: true,
        status: 200,
        data: { profileId: 'p1', role: 'guest', admissionStatus, displayName: 'Ada' },
      };
    }

    async function enterWaitingRoom() {
      mocks.probe.mockResolvedValue({ kind: 'ok', session: activeSession });
      const hook = renderHook(() => useInterviewGuestGate());
      await flushTimers(0);
      expect(hook.result.current.phase).toBe('name');
      await act(async () => hook.result.current.submit('Ada'));
      await flushTimers(0);
      expect(hook.result.current.phase).toBe('waiting');
      expect(mocks.requestAdmission).toHaveBeenCalledTimes(1);
      return hook;
    }

    /** Runs the clock to the next waiting-room probe, wherever the backoff put it. */
    async function poll() {
      const before = mocks.requestAdmission.mock.calls.length;
      for (let i = 0; i < 10 && mocks.requestAdmission.mock.calls.length === before; i += 1) {
        await act(async () => {
          await vi.advanceTimersToNextTimerAsync();
          await vi.advanceTimersByTimeAsync(0);
        });
      }
      expect(mocks.requestAdmission).toHaveBeenCalledTimes(before + 1);
    }

    /** Fake-clock times of each admission request, the submit's included. */
    function recordProbeTimes() {
      const times: number[] = [];
      mocks.requestAdmission.mockImplementation(async () => {
        times.push(Date.now());
        return answer('pending');
      });
      return times;
    }

    function gaps(times: number[]) {
      return times.slice(1).map((t, i) => t - times[i]!);
    }

    it('shows removed access when the host kicks a guest who is still waiting', async () => {
      const { result } = await enterWaitingRoom();
      mocks.requestAdmission.mockResolvedValue(answer('kicked'));
      await poll();
      expect(result.current.phase).toBe('denied');
      expect(mocks.requestAdmission).toHaveBeenLastCalledWith('tok', 'Ada');
    });

    it('recognizes approval while the relay is still connecting', async () => {
      const { result } = await enterWaitingRoom();
      mocks.requestAdmission.mockResolvedValue(answer('approved'));
      await poll();
      expect(result.current.phase).toBe('waiting');
      expect(result.current.admitted).toBe(true);
      await flushTimers(15_000);
      expect(result.current.connectionSlow).toBe(true);
      act(() => result.current.retryConnection());
      expect(mocks.retryRoom).toHaveBeenCalledTimes(1);
    });

    it('closes the gate when the interview ends while the guest is waiting', async () => {
      const { result } = await enterWaitingRoom();
      mocks.requestAdmission.mockResolvedValue({ ok: false, status: 404, error: 'gone' });
      await poll();
      expect(result.current.phase).toBe('closed');
    });

    // The relay reports `ended` when it refuses the room; the provider used to
    // drop that flag, so a joined guest who lost the room kept re-probing the
    // waiting room as if still waiting to be admitted.
    it('stops re-probing once the relay says the session has ended', async () => {
      const hook = await enterWaitingRoom();
      mocks.isCollaborating = true;
      hook.rerender();
      mocks.isCollaborating = false;
      mocks.ended = true;
      hook.rerender();
      const before = mocks.requestAdmission.mock.calls.length;
      await flushTimers(WAITING_ROOM_MAX_POLL_MS * 2);
      expect(mocks.requestAdmission.mock.calls.length).toBe(before);
      expect(hook.result.current.phase).toBe('inactive');
    });

    it('surfaces a kick that lands after the guest was admitted', async () => {
      const hook = await enterWaitingRoom();
      mocks.isCollaborating = true;
      hook.rerender();
      expect(hook.result.current.phase).toBe('inactive');
      // The hub drops the seat on kick; the relay reports a dead room and the
      // waiting-room re-probe resumes.
      mocks.isCollaborating = false;
      mocks.requestAdmission.mockResolvedValue(answer('kicked'));
      hook.rerender();
      await poll();
      expect(hook.result.current.phase).toBe('denied');
    });

    it('leaves the end-of-session summary alone and stops polling/retrying when the room closes after admission', async () => {
      const hook = await enterWaitingRoom();
      mocks.isCollaborating = true;
      hook.rerender();
      mocks.isCollaborating = false;
      mocks.status = 'closed';
      mocks.requestAdmission.mockResolvedValue({ ok: false, status: 404, error: 'gone' });
      hook.rerender();
      await poll();
      expect(hook.result.current.phase).toBe('inactive');
      const admissionCalls = mocks.requestAdmission.mock.calls.length;
      mocks.retryRoom.mockClear();
      await flushTimers(60_000);
      expect(hook.result.current.phase).toBe('inactive');
      expect(mocks.requestAdmission).toHaveBeenCalledTimes(admissionCalls);
      expect(mocks.retryRoom).not.toHaveBeenCalled();
    });

    it('keeps waiting through a still-pending answer and a blip', async () => {
      const { result } = await enterWaitingRoom();
      mocks.requestAdmission
        .mockResolvedValueOnce({ ok: false, status: 0, error: 'offline' })
        .mockResolvedValueOnce(answer('pending'));
      await poll();
      await poll();
      expect(mocks.requestAdmission).toHaveBeenCalledTimes(3);
      expect(result.current.phase).toBe('waiting');
    });

    // It used to POST every 5 s for as long as the tab stayed open.
    it('backs off while the answer stays the same, and caps the wait', async () => {
      const times = recordProbeTimes();
      await enterWaitingRoom();
      await flushTimers(5 * 60_000);
      const steps = gaps(times);
      expect(steps.slice(0, 6)).toEqual([
        WAITING_ROOM_POLL_MS,
        7_500,
        11_250,
        16_875,
        25_313,
        WAITING_ROOM_MAX_POLL_MS,
      ]);
      expect(new Set(steps.slice(5))).toEqual(new Set([WAITING_ROOM_MAX_POLL_MS]));
    });

    it('asks at the base cadence again once the answer changes', async () => {
      const times = recordProbeTimes();
      await enterWaitingRoom();
      await flushTimers(2 * 60_000);
      expect(gaps(times).at(-1)).toBe(WAITING_ROOM_MAX_POLL_MS);
      mocks.requestAdmission.mockImplementation(async () => {
        times.push(Date.now());
        return answer('approved');
      });
      const before = times.length;
      await poll();
      await poll();
      await poll();
      expect(gaps(times.slice(before - 1)).slice(1)).toEqual([WAITING_ROOM_POLL_MS, 7_500]);
    });

    it('does not probe from a hidden tab, and asks once when it is shown again', async () => {
      await enterWaitingRoom();
      setVisibility('hidden');
      await flushTimers(10 * 60_000);
      expect(mocks.requestAdmission).toHaveBeenCalledTimes(1);

      setVisibility('visible');
      await flushTimers(0);
      expect(mocks.requestAdmission).toHaveBeenCalledTimes(2);
      // …and the poll carries on from there.
      await flushTimers(7_500);
      expect(mocks.requestAdmission).toHaveBeenCalledTimes(3);
    });

    // No give-up: a host who admits the guest late must still get them in. The
    // load stays bounded by the 30 s cadence instead.
    it('keeps a visible tab asking every 30 s past half an hour, and lets a late approval in', async () => {
      const times = recordProbeTimes();
      const hook = await enterWaitingRoom();
      mocks.status = 'error';
      hook.rerender();
      await flushTimers(31 * 60_000);
      expect(hook.result.current.phase).toBe('waiting');
      expect(gaps(times).slice(-10)).toEqual(Array(10).fill(WAITING_ROOM_MAX_POLL_MS));
      // ~65 probes in 31 minutes, where the fixed 5 s poll sent 372.
      expect(times.length).toBeLessThan(70);

      mocks.requestAdmission.mockResolvedValue(answer('approved'));
      await poll();
      expect(hook.result.current.phase).toBe('waiting');
      expect(hook.result.current.admitted).toBe(true);
      // The relay is still being asked, so the approved seat can open.
      const relayRetries = mocks.retryRoom.mock.calls.length;
      await flushTimers(5_000);
      expect(mocks.retryRoom).toHaveBeenCalledTimes(relayRetries + 1);
      mocks.isCollaborating = true;
      mocks.status = 'open';
      hook.rerender();
      expect(hook.result.current.phase).toBe('inactive');
    });

    it('keeps a hidden tab silent past half an hour', async () => {
      const hook = await enterWaitingRoom();
      mocks.status = 'error';
      hook.rerender();
      setVisibility('hidden');
      await flushTimers(45 * 60_000);
      expect(mocks.requestAdmission).toHaveBeenCalledTimes(1);
      expect(mocks.retryRoom).not.toHaveBeenCalled();
      expect(hook.result.current.phase).toBe('waiting');
    });

    it('cleans up its timers and listener on unmount', async () => {
      const hook = await enterWaitingRoom();
      mocks.status = 'error';
      hook.rerender();
      hook.unmount();
      // Let TanStack Query's 0ms gc/notify micro-timers drain before asserting no poll timers remain.
      await flushTimers(0);
      expect(vi.getTimerCount()).toBe(0);
      setVisibility('hidden');
      setVisibility('visible');
      await flushTimers(10 * 60_000);
      expect(mocks.requestAdmission).toHaveBeenCalledTimes(1);
      expect(mocks.retryRoom).not.toHaveBeenCalled();
    });

    // The relay retry reaches only a relay that gave up. While it is reconnecting
    // or open the guest's document transport may be running its own bounded
    // admission poll, and the gate must not hand that a fresh budget.
    it('retries the relay only after it gave up, from a visible tab, for its own seat', async () => {
      const hook = await enterWaitingRoom();
      mocks.status = 'connecting';
      hook.rerender();
      await flushTimers(60_000);
      expect(mocks.retryRoom).not.toHaveBeenCalled();

      mocks.status = 'error';
      hook.rerender();
      await flushTimers(5_000);
      expect(mocks.retryRoom).toHaveBeenCalledTimes(1);

      setVisibility('hidden');
      await flushTimers(60_000);
      expect(mocks.retryRoom).toHaveBeenCalledTimes(1);
      setVisibility('visible');
      await flushTimers(5_000);
      expect(mocks.retryRoom).toHaveBeenCalledTimes(2);

      // A newer tab took the seat: retrying would evict it, and it would retry back.
      mocks.status = 'closed';
      mocks.seatReplaced = true;
      hook.rerender();
      await flushTimers(60_000);
      expect(mocks.retryRoom).toHaveBeenCalledTimes(2);
    });
  });

  it('keeps a waiting guest in the waiting room when the session refreshes', async () => {
    mocks.probe.mockResolvedValue({ kind: 'ok', session: activeSession });
    const own = createTestRuntime();
    const { result } = renderHook(() => useInterviewGuestGate(), {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(RuntimeProvider, { runtime: own, children }),
    });
    await waitFor(() => expect(result.current.phase).toBe('name'));
    await act(async () => result.current.submit('Ada'));
    await waitFor(() => expect(result.current.phase).toBe('waiting'));
    await act(async () => {
      own.refreshAccountState();
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect(result.current.phase).toBe('waiting');
    expect(mocks.probe).toHaveBeenCalledTimes(1);
  });

  it('stops loading when a newer tab takes the host seat during the lookup', async () => {
    mocks.hostMarker = true;
    mocks.share = { sessionKind: 'interview', room: 'ABCD' };
    mocks.findActiveHostedInterview.mockReturnValue(new Promise(() => {}));
    const { result, rerender } = renderHook(() => useInterviewGuestGate());
    await waitFor(() => expect(result.current.phase).toBe('loading'));
    mocks.seatReplaced = true;
    rerender();
    await waitFor(() => expect(result.current.phase).toBe('inactive'));
  });
});
