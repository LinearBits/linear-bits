/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSession, interviewSession, type SessionMeta, type TimerState } from '@/lib/session';
import {
  clearGuestInviteToken,
  getGuestInviteToken,
  latchGuestInviteToken,
} from '@/store/session/guestInviteToken';
import {
  resetSessionSignalForTests,
  subscribeSessionUnauthorized,
} from '@/lib/session/sessionSignal';
import { isAnonymousHost } from '@/hooks/anonymousHost';
import {
  fetchHostRoomCode,
  isCollabAutoJoinHost,
  localizeSharedTimer,
  useSessionState,
} from './useSessionState';

const bootstrapMock = vi.hoisted(() => vi.fn());
const anonymousHostMocks = vi.hoisted(() => ({
  openGoLiveSignIn: vi.fn(),
  signedInHint: false,
}));

vi.mock('@/hooks/anonymousHost', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/anonymousHost')>();
  return { ...actual, openGoLiveSignIn: anonymousHostMocks.openGoLiveSignIn };
});
vi.mock('@/store/auth/signedInHint', () => ({
  canSpeculateSignedInSession: (auth: { loading: boolean }) =>
    auth.loading === true && anonymousHostMocks.signedInHint,
}));

vi.mock('@/hooks/interviewSession', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/interviewSession')>();
  return { ...actual, bootstrapHostInterviewSession: bootstrapMock };
});

describe('isCollabAutoJoinHost', () => {
  it('allows studio and interview invite hosts', () => {
    expect(isCollabAutoJoinHost('/learn/studio')).toBe(true);
    expect(isCollabAutoJoinHost('/interview')).toBe(true);
    expect(isCollabAutoJoinHost('/workspace')).toBe(true);
  });

  it('rejects leftover room= on hub and account routes', () => {
    expect(isCollabAutoJoinHost('/learn')).toBe(false);
    expect(isCollabAutoJoinHost('/learn/memory-rooms')).toBe(false);
    expect(isCollabAutoJoinHost('/learn/plans')).toBe(false);
    expect(isCollabAutoJoinHost('/profile')).toBe(false);
    expect(isCollabAutoJoinHost('/pricing')).toBe(false);
  });
});

describe('useSessionState invite token', () => {
  const connect = vi.fn();

  function mount() {
    return renderHook(() =>
      useSessionState({
        isHost: false,
        isCollaborating: false,
        role: null,
        sharedState: null,
        selfName: 'You',
        connect,
        disconnect: vi.fn(),
        onRemoteSubDocs: vi.fn(),
        sessionMetaRef: { current: defaultSession('solo') },
      }),
    );
  }

  beforeEach(() => {
    connect.mockReset();
    clearGuestInviteToken();
    // The invite gate has already taken `#guestToken=` out of the address bar.
    window.history.replaceState(
      null,
      '',
      '/learn/studio?room=ABCD&sessionKind=interview&variant=interview',
    );
  });

  it('joins an interview with the latched invite token when the address bar no longer has it', () => {
    latchGuestInviteToken('tok-123');
    const { result } = mount();

    act(() => result.current.joinSession('ABCD', 'Ada'));

    expect(connect).toHaveBeenCalledWith('ABCD', 'Ada', { capacity: 10 });
    expect(result.current.sessionMeta.kind).toBe('interview');
    expect(result.current.sessionMeta.guestToken).toBe('tok-123');
  });

  it('prefers a token still in the address bar over an older latch', () => {
    latchGuestInviteToken('old-token');
    window.history.replaceState(
      null,
      '',
      '/learn/studio?room=ABCD&sessionKind=interview&variant=interview#guestToken=new-token',
    );
    const { result } = mount();

    act(() => result.current.joinSession('ABCD', 'Ada'));

    expect(result.current.sessionMeta.guestToken).toBe('new-token');
  });

  it('forgets the invite token when the guest leaves the session', () => {
    latchGuestInviteToken('tok-123');
    const { result } = mount();

    act(() => result.current.leaveSession());

    expect(getGuestInviteToken()).toBeNull();
  });
});

describe('useSessionState guest invite lock', () => {
  function mountGuest() {
    return renderHook(
      ({ sharedState }: { sharedState: unknown }) =>
        useSessionState({
          isHost: false,
          isCollaborating: true,
          role: 'guest',
          sharedState,
          selfName: 'Ada',
          connect: vi.fn(),
          disconnect: vi.fn(),
          onRemoteSubDocs: vi.fn(),
          sessionMetaRef: { current: defaultSession('solo') },
        }),
      {
        initialProps: {
          sharedState: { v: 1, session: { kind: 'interview', sessionId: 's1' } } as unknown,
        },
      },
    );
  }
  const runtime = (locked: boolean) => ({
    timer: { durationMs: 0, running: false, endsAt: null, remainingMs: 0 },
    locked,
    hostFollow: false,
    hostFrameFollow: false,
  });
  const envelope = (locked: boolean) => ({
    v: 1,
    session: { kind: 'interview', sessionId: 's1', interviewRuntime: runtime(locked) },
  });

  it('drops the invite probe lock as soon as the host says the board is unlocked', () => {
    const { result, rerender } = mountGuest();
    // The invite probe said `canvasLocked`; the guest applies it locally.
    act(() => result.current.setLocked(true));
    expect(result.current.sessionForConsumers.interviewRuntime?.locked).toBe(true);

    // The room was unlocked before this guest ever saw it locked: the probe's
    // flag used to stick for the whole session here.
    rerender({ sharedState: envelope(false) });
    expect(result.current.sessionForConsumers.interviewRuntime?.locked).toBe(false);
    expect(result.current.sessionMeta.interviewRuntime?.locked).toBe(false);
  });

  it('keeps the invite lock while the host envelope says nothing about the lock', () => {
    const { result, rerender } = mountGuest();
    act(() => result.current.setLocked(true));
    rerender({ sharedState: { v: 1, session: { kind: 'interview', sessionId: 's1' } } });
    expect(result.current.sessionForConsumers.interviewRuntime?.locked).toBe(true);
  });

  it('still follows a host lock and the later unlock', () => {
    const { result, rerender } = mountGuest();
    act(() => result.current.setLocked(true));
    rerender({ sharedState: envelope(true) });
    expect(result.current.sessionForConsumers.interviewRuntime?.locked).toBe(true);
    rerender({ sharedState: envelope(false) });
    expect(result.current.sessionForConsumers.interviewRuntime?.locked).toBe(false);
  });
});

describe('useSessionState host start', () => {
  const connect = vi.fn();

  function mountHost() {
    return renderHook(() =>
      useSessionState({
        isHost: false,
        isCollaborating: false,
        role: null,
        sharedState: null,
        selfName: 'Host',
        connect,
        disconnect: vi.fn(),
        onRemoteSubDocs: vi.fn(),
        sessionMetaRef: { current: defaultSession('solo') },
      }),
    );
  }

  beforeEach(() => {
    connect.mockReset();
    bootstrapMock.mockReset();
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify({ code: 'abcdefghjkmn' }), { status: 200 })),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('retries the bind once on the reserved code before giving the mint up', async () => {
    const hosted = { kind: 'interview', activeProblemId: 'two-sum' } as never;
    bootstrapMock
      .mockRejectedValueOnce(new Error('update session failed'))
      .mockResolvedValueOnce({ sessionMeta: hosted, backendDegraded: false });
    const { result } = mountHost();

    await act(async () => {
      await expect(result.current.startInterviewSession('two-sum')).resolves.toBe('ABCDEFGHJKMN');
    });

    // One mint, two binds on the same code: the reservation is not thrown away
    // on the first transient failure.
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
    expect(bootstrapMock).toHaveBeenCalledTimes(2);
    expect(bootstrapMock.mock.calls.map((c) => c[1])).toEqual(['ABCDEFGHJKMN', 'ABCDEFGHJKMN']);
    expect(connect).toHaveBeenCalledWith('ABCDEFGHJKMN', 'Host', { capacity: 10 });
  });

  it('surfaces the first failure when the retry fails too', async () => {
    bootstrapMock
      .mockRejectedValueOnce(new Error('first failure'))
      .mockRejectedValueOnce(new Error('second failure'));
    const { result } = mountHost();
    await act(async () => {
      await expect(result.current.startInterviewSession('two-sum')).rejects.toThrow(
        'first failure',
      );
    });
    expect(bootstrapMock).toHaveBeenCalledTimes(2);
    expect(connect).not.toHaveBeenCalled();
  });

  it('does not retry a code the server says is bound elsewhere', async () => {
    const { InterviewRoomConflictError } = await import('@/hooks/interviewSession');
    bootstrapMock.mockRejectedValueOnce(new InterviewRoomConflictError());
    const { result } = mountHost();
    await act(async () => {
      await expect(result.current.startInterviewSession('two-sum')).rejects.toBeInstanceOf(
        InterviewRoomConflictError,
      );
    });
    expect(bootstrapMock).toHaveBeenCalledTimes(1);
  });
});

describe('useSessionState guest mirror', () => {
  it('keeps validated invite metadata while an empty relay room has no host envelope', () => {
    latchGuestInviteToken('study-invite');
    window.history.replaceState(null, '', '/learn/studio?room=ABCD&sessionKind=interview');
    const { result, rerender } = renderHook(
      ({ collaborating }: { collaborating: boolean }) =>
        useSessionState({
          isHost: false,
          isCollaborating: collaborating,
          role: collaborating ? 'guest' : null,
          sharedState: null,
          selfName: 'Peer',
          connect: vi.fn(),
          disconnect: vi.fn(),
          onRemoteSubDocs: vi.fn(),
          sessionMetaRef: { current: defaultSession('solo') },
        }),
      { initialProps: { collaborating: false } },
    );
    act(() =>
      result.current.joinSession('ABCD', 'Peer', {
        purpose: 'study',
        title: 'Graph board',
        sessionId: 'study-1',
      }),
    );
    rerender({ collaborating: true });
    expect(result.current.sessionMeta.kind).toBe('interview');
    expect(result.current.sessionMeta.boardPurpose).toBe('study');
    expect(result.current.sessionMeta.sessionId).toBe('study-1');
  });

  it('keeps the session identity across republished envelopes that carry the same meta', () => {
    const envelope = () => ({ v: 1, session: { kind: 'collab' } });
    const onRemoteSubDocs = vi.fn();
    const { result, rerender } = renderHook(
      ({ sharedState }: { sharedState: unknown }) =>
        useSessionState({
          isHost: false,
          isCollaborating: true,
          role: 'guest',
          sharedState,
          selfName: 'You',
          connect: vi.fn(),
          disconnect: vi.fn(),
          onRemoteSubDocs,
          sessionMetaRef: { current: defaultSession('solo') },
        }),
      { initialProps: { sharedState: envelope() as unknown } },
    );
    const first = result.current.sessionMeta;
    expect(first.kind).toBe('collab');

    rerender({ sharedState: envelope() });
    expect(result.current.sessionMeta).toBe(first);
    expect(onRemoteSubDocs).toHaveBeenCalledTimes(2);

    rerender({ sharedState: { v: 1, session: { kind: 'collab', activeProblemId: 'p1' } } });
    expect(result.current.sessionMeta).not.toBe(first);
    expect(result.current.sessionMeta.activeProblemId).toBe('p1');
  });

  // The host's scrubber position changed the session, and so re-rendered every
  // collab consumer, up to 5 times a second. Consumers read it from its store.
  it('keeps the consumer session across host playback steps and reports them apart', () => {
    const runtime = (index: number) => ({
      timer: { durationMs: 0, running: false, endsAt: null, remainingMs: 0 },
      locked: false,
      hostFollow: false,
      hostFrameFollow: true,
      playback: { nodeId: 'viz-1', index, playing: true },
    });
    const envelope = (index: number) => ({
      v: 1,
      session: { kind: 'interview', interviewRuntime: runtime(index) },
    });
    const sessionMetaRef = { current: defaultSession('solo') };
    const { result, rerender } = renderHook(
      ({ sharedState }: { sharedState: unknown }) =>
        useSessionState({
          isHost: false,
          isCollaborating: true,
          role: 'guest',
          sharedState,
          selfName: 'You',
          connect: vi.fn(),
          disconnect: vi.fn(),
          onRemoteSubDocs: vi.fn(),
          sessionMetaRef,
        }),
      { initialProps: { sharedState: envelope(1) as unknown } },
    );
    const view = result.current.sessionForConsumers;
    expect(view.interviewRuntime?.hostFrameFollow).toBe(true);
    expect(view.interviewRuntime?.playback).toBeUndefined();
    expect(result.current.getPlayback()).toEqual({ nodeId: 'viz-1', index: 1, playing: true });

    const heard = vi.fn();
    const stop = result.current.subscribePlayback(heard);
    rerender({ sharedState: envelope(2) });
    expect(result.current.sessionForConsumers).toBe(view);
    expect(result.current.getPlayback()).toMatchObject({ index: 2 });
    // The envelope a host would publish still carries it.
    expect(result.current.getSessionMeta().interviewRuntime?.playback).toMatchObject({ index: 2 });
    expect(heard).toHaveBeenCalledTimes(1);
    stop();
  });
});

describe('useSessionState auto-join', () => {
  const connect = vi.fn();

  function mount(anonymousHost: boolean) {
    return renderHook(() =>
      useSessionState({
        isHost: false,
        isCollaborating: false,
        role: null,
        sharedState: null,
        selfName: 'You',
        connect,
        disconnect: vi.fn(),
        onRemoteSubDocs: vi.fn(),
        sessionMetaRef: { current: defaultSession('solo') },
        anonymousHost,
      }),
    );
  }

  beforeEach(() => {
    connect.mockReset();
    clearGuestInviteToken();
  });

  it('joins a freeform room link for a signed-in learner', () => {
    window.history.replaceState(null, '', '/learn/studio?room=ABCD&sessionKind=collab');
    const { result } = mount(false);
    // A collaboration board: the relay seats signed-in accounts only.
    expect(connect).toHaveBeenCalledWith('ABCD', 'You', { capacity: 10, membersOnly: true });
    expect(result.current.sessionMeta.kind).toBe('collab');
  });

  it('leaves a freeform room link alone without an account, until identity settles', () => {
    window.history.replaceState(null, '', '/learn/studio?room=ABCD&sessionKind=collab');
    const { result, rerender } = renderHook(
      ({ anonymousHost }: { anonymousHost: boolean }) =>
        useSessionState({
          isHost: false,
          isCollaborating: false,
          role: null,
          sharedState: null,
          selfName: 'You',
          connect,
          disconnect: vi.fn(),
          onRemoteSubDocs: vi.fn(),
          sessionMetaRef: { current: defaultSession('solo') },
          anonymousHost,
        }),
      { initialProps: { anonymousHost: true } },
    );
    // The relay refuses an anonymous document-token mint: no join, no session.
    expect(connect).not.toHaveBeenCalled();
    expect(result.current.sessionMeta.kind).toBe('solo');

    rerender({ anonymousHost: false });
    expect(connect).toHaveBeenCalledWith('ABCD', 'You', { capacity: 10, membersOnly: true });
  });

  it('still leaves an interview invite link to the guest gate', () => {
    window.history.replaceState(null, '', '/learn/studio?room=ABCD&sessionKind=interview');
    mount(true);
    expect(connect).not.toHaveBeenCalled();
    mount(false);
    expect(connect).not.toHaveBeenCalled();
  });
});

describe('fetchHostRoomCode', () => {
  it('mints with the session cookie so the code is reserved to the host', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ code: 'abcdefghjkmn' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    try {
      await expect(fetchHostRoomCode()).resolves.toBe('ABCDEFGHJKMN');
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toMatch(/\/new$/);
      expect(init.credentials).toBe('include');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('publishes the session-unauthorized signal on a 401 and still fails the mint', async () => {
    const onUnauthorized = vi.fn();
    subscribeSessionUnauthorized(onUnauthorized);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('nope', { status: 401 })));
    try {
      await expect(fetchHostRoomCode()).rejects.toThrow('Sign in to host a room.');
      expect(onUnauthorized).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
      resetSessionSignalForTests();
    }
  });

  it('fails instead of inventing a code the server would refuse to bind', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('busy', { status: 503 })));
    try {
      await expect(fetchHostRoomCode()).rejects.toThrow('Could not reach the room server.');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('useSessionState without an account', () => {
  const connect = vi.fn();
  const fetchMock = vi.fn();

  function mountHost(anonymousHost: boolean) {
    return renderHook(() =>
      useSessionState({
        isHost: false,
        isCollaborating: false,
        role: null,
        sharedState: null,
        selfName: 'You',
        connect,
        disconnect: vi.fn(),
        onRemoteSubDocs: vi.fn(),
        sessionMetaRef: { current: defaultSession('solo') },
        anonymousHost,
      }),
    );
  }

  beforeEach(() => {
    connect.mockReset();
    fetchMock.mockReset();
    anonymousHostMocks.openGoLiveSignIn.mockReset();
    anonymousHostMocks.signedInHint = false;
    // A signed-out learner never reserves a live board or a room code.
    vi.stubGlobal('fetch', fetchMock);
    window.history.replaceState(null, '', '/learn/studio');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('offers sign-in instead of opening a live study board', async () => {
    const { result } = mountHost(true);

    let code: string | null = 'unset';
    await act(async () => {
      code = await result.current.startSession('Ada');
    });

    expect(code).toBeNull();
    expect(anonymousHostMocks.openGoLiveSignIn).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(connect).not.toHaveBeenCalled();
    expect(result.current.sessionMeta.kind).toBe('solo');
  });

  it('offers sign-in instead of reserving an interview room code', async () => {
    const { result } = mountHost(true);

    let code: string | null = 'unset';
    await act(async () => {
      code = await result.current.startInterviewSession('two-sum', 'Ada');
    });

    expect(code).toBeNull();
    expect(anonymousHostMocks.openGoLiveSignIn).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(bootstrapMock).not.toHaveBeenCalled();
    expect(connect).not.toHaveBeenCalled();
  });

  it('gates a cold visitor while identity loads, and lets a hinted returning host through', async () => {
    // The provider derives the option from `isAnonymousHost(auth)`: during
    // `/api/auth/me` the cookie hint is the only thing that tells the two apart.
    const loading = { loading: true, isAnonymous: true, authUnavailable: false };
    expect(isAnonymousHost(loading)).toBe(true);
    const cold = mountHost(isAnonymousHost(loading));
    await act(async () => {
      await cold.result.current.startSession();
    });
    expect(anonymousHostMocks.openGoLiveSignIn).toHaveBeenCalledTimes(1);
    expect(connect).not.toHaveBeenCalled();

    anonymousHostMocks.signedInHint = true;
    expect(isAnonymousHost(loading)).toBe(false);
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ code: 'ABCDEFGHJKLM' }) });
    bootstrapMock.mockResolvedValueOnce({
      sessionMeta: interviewSession('', undefined, { boardPurpose: 'study', sessionId: 'study-1' }),
      backendDegraded: false,
    });
    const returning = mountHost(isAnonymousHost(loading));
    await act(async () => {
      await returning.result.current.startSession();
    });
    expect(anonymousHostMocks.openGoLiveSignIn).toHaveBeenCalledTimes(1);
    expect(connect).toHaveBeenCalledTimes(1);
    expect(bootstrapMock).toHaveBeenCalledWith('', 'ABCDEFGHJKLM', undefined, {
      purpose: 'study',
      title: 'Study board',
    });
    expect(returning.result.current.sessionMeta).toMatchObject({
      kind: 'interview',
      boardPurpose: 'study',
      sessionId: 'study-1',
    });
    expect(connect).toHaveBeenCalledWith('ABCDEFGHJKLM', expect.any(String), {
      capacity: 10,
    });
  });
});

type ClockedTimer = TimerState & { serverEndsAt?: number | null };

function timerOf(session: SessionMeta): ClockedTimer {
  return session.interviewRuntime!.timer as ClockedTimer;
}

function timedSession(timer: ClockedTimer): SessionMeta {
  return {
    kind: 'collab',
    interviewRuntime: { timer, locked: false, hostFollow: false, hostFrameFollow: false },
  };
}

// Every device counted down to the host's `endsAt` on its own clock, so clocks
// that disagreed showed different times left. The host also publishes the end
// on the room server's clock, and each guest reads it with its own offset.
describe('useSessionState shared timer clock', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('publishes the host timer end on the server clock beside its own', async () => {
    window.history.replaceState(null, '', '/');
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify({ code: 'abcdefghjkmn' }), { status: 200 })),
    );
    bootstrapMock.mockResolvedValueOnce({
      sessionMeta: interviewSession('', undefined, { boardPurpose: 'study', sessionId: 'study-1' }),
      backendDegraded: false,
    });
    let offset: number | null = 60_000;
    const { result } = renderHook(() =>
      useSessionState({
        isHost: true,
        isCollaborating: true,
        role: 'host',
        sharedState: null,
        selfName: 'Host',
        connect: vi.fn(),
        disconnect: vi.fn(),
        onRemoteSubDocs: vi.fn(),
        sessionMetaRef: { current: defaultSession('solo') },
        serverClockOffset: () => offset,
      }),
    );
    await act(async () => {
      await result.current.startSession();
    });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000_000);

    act(() => result.current.startTimer(300_000));
    let timer = timerOf(result.current.sessionMeta);
    expect(timer.endsAt).toBe(1_300_000);
    expect(timer.serverEndsAt).toBe(1_360_000);

    vi.setSystemTime(1_100_000);
    act(() => result.current.pauseTimer());
    timer = timerOf(result.current.sessionMeta);
    expect(timer).toMatchObject({ running: false, endsAt: null, remainingMs: 200_000 });
    expect(timer.serverEndsAt).toBeNull();

    // A server that stamps no clock: the host's own end is all there is.
    offset = null;
    act(() => result.current.resumeTimer());
    timer = timerOf(result.current.sessionMeta);
    expect(timer.endsAt).toBe(1_300_000);
    expect(timer.serverEndsAt).toBeNull();
  });

  it("counts a guest down to the host's instant on the guest's own clock", () => {
    const envelope = (serverEndsAt?: number) => ({
      v: 1,
      session: timedSession({
        durationMs: 600_000,
        running: true,
        endsAt: 9_999_999,
        remainingMs: 600_000,
        ...(serverEndsAt !== undefined ? { serverEndsAt } : {}),
      }),
    });
    // This device runs 30s ahead of the server.
    let offset: number | null = -30_000;
    const { result, rerender } = renderHook(
      ({ sharedState }: { sharedState: unknown }) =>
        useSessionState({
          isHost: false,
          isCollaborating: true,
          role: 'guest',
          sharedState,
          selfName: 'Guest',
          connect: vi.fn(),
          disconnect: vi.fn(),
          onRemoteSubDocs: vi.fn(),
          sessionMetaRef: { current: defaultSession('solo') },
          serverClockOffset: () => offset,
        }),
      { initialProps: { sharedState: envelope(5_000_000) as unknown } },
    );
    expect(timerOf(result.current.sessionMeta).endsAt).toBe(5_030_000);
    const first = result.current.sessionMeta;

    // A republish measured with a slightly different offset is the same countdown.
    offset = -30_040;
    rerender({ sharedState: envelope(5_000_000) });
    expect(result.current.sessionMeta).toBe(first);

    // An older host publishes no server instant: its own end stands.
    rerender({ sharedState: envelope() });
    expect(timerOf(result.current.sessionMeta).endsAt).toBe(9_999_999);

    // Nor can a guest whose server stamps no clock read one.
    offset = null;
    rerender({ sharedState: envelope(5_000_000) });
    expect(timerOf(result.current.sessionMeta).endsAt).toBe(9_999_999);
  });
});

describe('localizeSharedTimer', () => {
  const running = (extra: Partial<ClockedTimer> = {}) =>
    timedSession({ durationMs: 1, running: true, endsAt: 100, remainingMs: 1, ...extra });

  it('leaves paused timers, missing instants and an unknown offset alone', () => {
    const paused = timedSession({ durationMs: 1, running: false, endsAt: null, remainingMs: 1 });
    expect(localizeSharedTimer(paused, 10)).toBe(paused);
    const noInstant = running();
    expect(localizeSharedTimer(noInstant, 10)).toBe(noInstant);
    const bad = running({ serverEndsAt: Number.NaN });
    expect(localizeSharedTimer(bad, 10)).toBe(bad);
    const unknown = running({ serverEndsAt: 500 });
    expect(localizeSharedTimer(unknown, null)).toBe(unknown);
    expect(localizeSharedTimer(defaultSession('solo'), 10)).toEqual(defaultSession('solo'));
  });

  it('moves the end onto this clock, keeping the shown end within jitter', () => {
    const remote = running({ serverEndsAt: 10_000 });
    const local = localizeSharedTimer(remote, 2_000);
    expect(timerOf(local).endsAt).toBe(8_000);
    expect(timerOf(remote).endsAt).toBe(100);
    expect(timerOf(localizeSharedTimer(remote, 2_100, local)).endsAt).toBe(8_000);
    expect(timerOf(localizeSharedTimer(remote, 5_000, local)).endsAt).toBe(5_000);
  });
});
