/**
 * @vitest-environment happy-dom
 *
 * A reloaded host tab rejoins through `joinSession`. It used to come back as a
 * new interview: no durable `sessionId` (so notes/rubric saves, the admission
 * roster and the REST end all went quiet) and a default runtime, which it then
 * published over the room's — timer, lock and guest permissions reset, and the
 * envelope without a `sessionId` sent later guests to a different document.
 */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  defaultInterviewRuntime,
  defaultSession,
  interviewSession,
  type SessionMeta,
} from '@/lib/session';
import type { InterviewSummary } from '@/platform/api/interviewApi';
import type { Role } from '@/surfaces/collaboration/realtime';
import { clearInterviewHostRoom, markInterviewHostRoom } from '@/store/interview/hostRoom';
import {
  clearGuestInviteToken,
  getGuestInviteToken,
  latchGuestInviteToken,
} from '@/store/session/guestInviteToken';
import { isRoomEnvelope } from '@/surfaces/collaboration/realtime/roomState';
import {
  clearHostInterviewSessions,
  readHostInterviewSession,
  saveHostInterviewSession,
} from './hostSessionStore';
import { adoptRetainedHostSession, useSessionState } from './useSessionState';

const ROOM = 'ABCDEFGH';

interface Props {
  isHost: boolean;
  isCollaborating: boolean;
  role: Role | null;
  room: string | null;
  sharedState: unknown;
}

const OFFLINE: Props = {
  isHost: false,
  isCollaborating: false,
  role: null,
  room: null,
  sharedState: null,
};
const HOSTING: Props = {
  isHost: true,
  isCollaborating: true,
  role: 'host',
  room: ROOM,
  sharedState: null,
};

function mount(initial: Props = OFFLINE) {
  const connect = vi.fn();
  const publishState = vi.fn<(state: unknown) => boolean>(() => true);
  const sessionMetaRef = { current: defaultSession('solo') as SessionMeta };
  /** The session as each render left it in the ref the publish path reads. */
  const rendered: SessionMeta[] = [];
  const hook = renderHook(
    (props: Props) => {
      const state = useSessionState({
        ...props,
        selfName: 'Host',
        connect,
        disconnect: vi.fn(),
        publishState,
        onRemoteSubDocs: vi.fn(),
        sessionMetaRef,
      });
      rendered.push(sessionMetaRef.current);
      return state;
    },
    { initialProps: initial },
  );
  return { ...hook, connect, publishState, sessionMetaRef, rendered };
}

function summary(overrides: Partial<InterviewSummary> = {}): InterviewSummary {
  return {
    id: 'sess-1',
    title: 'Interview',
    brief: null,
    status: 'active',
    roomCode: ROOM,
    guestLinkEnabled: true,
    canvasLocked: false,
    updatedAt: '2026-10-13T00:00:00Z',
    ...overrides,
  } as InterviewSummary;
}

function lockedRuntime() {
  return {
    ...defaultInterviewRuntime(),
    locked: true,
    timer: {
      durationMs: 2_700_000,
      running: true,
      endsAt: 1_900_000_000_000,
      remainingMs: 2_700_000,
    },
  };
}

function envelope(session: SessionMeta) {
  return { v: 1, session };
}

beforeEach(() => {
  clearInterviewHostRoom();
  clearHostInterviewSessions();
  clearGuestInviteToken();
  window.history.replaceState(null, '', `/interview?room=${ROOM}&sessionKind=interview`);
});

describe('useSessionState host rejoin', () => {
  it('keeps this tab’s copy of the hosted session current', () => {
    const { result, rerender } = mount();
    act(() => result.current.resumeInterviewSession(summary()));
    rerender(HOSTING);
    act(() => result.current.setLocked(true));
    act(() => result.current.startTimer(60_000));

    const stored = readHostInterviewSession(ROOM);
    expect(stored?.sessionId).toBe('sess-1');
    expect(stored?.interviewRuntime?.locked).toBe(true);
    expect(stored?.interviewRuntime?.timer.running).toBe(true);
  });

  it('clears a prior guest invite when this tab resumes its own study board', () => {
    latchGuestInviteToken('stale-guest-invite');
    const { result } = mount();

    act(() =>
      result.current.resumeInterviewSession(
        summary({ purpose: 'study', title: 'Graph study group' }),
      ),
    );

    expect(getGuestInviteToken()).toBeNull();
    expect(result.current.sessionMeta.boardPurpose).toBe('study');
    expect(result.current.sessionMeta.sessionId).toBe('sess-1');
  });

  it('rejoins as the same session, with its runtime, after a reload', () => {
    markInterviewHostRoom(ROOM);
    saveHostInterviewSession(
      ROOM,
      interviewSession(
        'two-sum',
        { hideHints: true, hideSolutions: true, guestCanEditCode: false },
        { sessionId: 'sess-1', guestToken: 'invite-tok', runtime: lockedRuntime() },
      ),
    );
    // A new page load: nothing in memory, only what the tab stored.
    const { result, connect } = mount();

    act(() => result.current.joinSession(ROOM));

    expect(connect).toHaveBeenCalledWith(ROOM, 'Host', { capacity: 10 });
    const meta = result.current.sessionMeta;
    expect(meta.kind).toBe('interview');
    expect(meta.sessionId).toBe('sess-1');
    expect(meta.interview?.guestCanEditCode).toBe(false);
    expect(meta.interviewRuntime).toEqual(lockedRuntime());
    // The host's own "copy invite" control still has its token.
    expect(meta.guestToken).toBe('invite-tok');
  });

  it('uses an explicit guest invite despite a stale host marker', () => {
    markInterviewHostRoom(ROOM);
    saveHostInterviewSession(
      ROOM,
      interviewSession('two-sum', undefined, {
        sessionId: 'host-session',
        boardPurpose: 'interview',
      }),
    );
    latchGuestInviteToken('guest-invite');
    const { result } = mount();

    act(() =>
      result.current.joinSession(ROOM, 'Peer', {
        purpose: 'study',
        title: 'Graph board',
        sessionId: 'study-session',
      }),
    );

    expect(result.current.sessionMeta.boardPurpose).toBe('study');
    expect(result.current.sessionMeta.boardTitle).toBe('Graph board');
    expect(result.current.sessionMeta.guestToken).toBe('guest-invite');
    expect(result.current.sessionMeta.sessionId).toBe('study-session');
  });

  it('adopts the room’s retained envelope before its first publish when only the marker survived', () => {
    markInterviewHostRoom(ROOM);
    const { result, rerender, rendered } = mount();
    act(() => result.current.joinSession(ROOM));
    expect(result.current.sessionMeta.sessionId).toBeUndefined();

    // `welcome`: the role and the room's retained state land in one render.
    const before = rendered.length;
    rerender({
      ...HOSTING,
      sharedState: envelope(
        interviewSession(
          'two-sum',
          { hideHints: true, hideSolutions: true, guestCanEditBoard: false },
          { sessionId: 'sess-1', runtime: lockedRuntime() },
        ),
      ),
    });

    // Every render that knew the role already held the adopted session: the
    // publish effect, which commits before this hook's own effects, never sees
    // the default runtime.
    for (const meta of rendered.slice(before)) {
      expect(meta.sessionId).toBe('sess-1');
      expect(meta.interviewRuntime).toEqual(lockedRuntime());
    }
    expect(result.current.sessionMeta.interview?.guestCanEditBoard).toBe(false);
  });

  // The relay keeps an owned room's host seat for its owner, so a host who
  // reloads with the candidate still in the room comes back as host, to a room
  // that still holds the envelope it last published.
  it('restores fully when the host reloads with a candidate in the room', () => {
    const settings = { hideHints: true, hideSolutions: true, guestCanEditCode: false };
    const hosted = interviewSession('two-sum', settings, {
      sessionId: 'sess-1',
      guestToken: 'invite-tok',
      runtime: lockedRuntime(),
    });
    markInterviewHostRoom(ROOM);
    saveHostInterviewSession(ROOM, hosted);
    const { result, rerender, rendered, publishState } = mount();
    act(() => result.current.joinSession(ROOM));

    // `welcome`: host seat reclaimed, and the room's retained (public) envelope.
    const { guestToken: _token, ...published } = hosted;
    const before = rendered.length;
    rerender({ ...HOSTING, sharedState: envelope(published) });

    for (const meta of rendered.slice(before)) expect(meta).toEqual(hosted);
    expect(result.current.sessionMeta).toEqual(hosted);
    // Nothing was reset on the way in, and the host can still act on the session.
    act(() => result.current.setLocked(false));
    expect(result.current.sessionMeta.sessionId).toBe('sess-1');
    expect(result.current.sessionMeta.interviewRuntime?.timer).toEqual(lockedRuntime().timer);
    expect(readHostInterviewSession(ROOM)?.interviewRuntime?.locked).toBe(false);
    let delivered = false;
    act(() => {
      delivered = result.current.publishInterviewEnded();
    });
    expect(delivered).toBe(true);
    const sent = publishState.mock.calls.at(-1)?.[0] as { session: SessionMeta };
    expect(sent.session.sessionId).toBe('sess-1');
    expect(sent.session.interviewRuntime?.ended).toBe(true);
  });

  it('prefers this tab’s copy over the envelope and only fills what it lacks', () => {
    markInterviewHostRoom(ROOM);
    saveHostInterviewSession(
      ROOM,
      interviewSession('two-sum', undefined, { sessionId: 'sess-1', runtime: lockedRuntime() }),
    );
    const { result, rerender } = mount();
    act(() => result.current.joinSession(ROOM));

    rerender({
      ...HOSTING,
      sharedState: envelope(interviewSession('two-sum', undefined, { sessionId: 'sess-1' })),
    });

    expect(result.current.sessionMeta.interviewRuntime?.locked).toBe(true);
  });

  it('does not restore a host session for a guest of the room', () => {
    saveHostInterviewSession(ROOM, interviewSession('two-sum', undefined, { sessionId: 'sess-1' }));
    const { result } = mount();

    act(() => result.current.joinSession(ROOM));

    expect(result.current.sessionMeta.sessionId).toBeUndefined();
  });

  // Owned rooms no longer promote; an unowned collab room still does, and a
  // guest promoted there must not be mistaken for an interview host.
  it('does not store a session for a guest the relay promoted into the host seat', () => {
    const { rerender } = mount({
      isHost: false,
      isCollaborating: true,
      role: 'guest',
      room: ROOM,
      sharedState: envelope(interviewSession('two-sum', undefined, { sessionId: 'sess-1' })),
    });
    rerender({ ...HOSTING, sharedState: null });

    expect(readHostInterviewSession(ROOM)).toBeNull();
  });

  it('forgets the stored session when the host leaves', () => {
    const { result, rerender } = mount();
    act(() => result.current.resumeInterviewSession(summary()));
    rerender(HOSTING);
    expect(readHostInterviewSession(ROOM)).not.toBeNull();

    act(() => result.current.leaveSession());

    expect(readHostInterviewSession(ROOM)).toBeNull();
  });
});

describe('useSessionState collab host rejoin', () => {
  const SHARE = {
    guestAccess: 'view' as const,
    presence: true,
    hideInterviewCards: true,
    hiddenTools: [],
  };

  beforeEach(() => {
    window.history.replaceState(null, '', `/interview?room=${ROOM}`);
  });

  /** A collab room this tab hosted, locked and View-only, then a reload. */
  function hostThenReload() {
    const first = mount();
    act(() => first.result.current.joinSession(ROOM));
    first.rerender(HOSTING);
    act(() => first.result.current.setLocked(true));
    act(() => first.result.current.patchInterviewRuntime((r) => ({ ...r, boardShare: SHARE })));
    const published = first.result.current.sessionMeta;
    first.unmount();
    return { published, next: mount() };
  }

  it('keeps this tab’s copy of the collab room it hosts', () => {
    const { published } = hostThenReload();
    expect(published.kind).toBe('collab');
    expect(readHostInterviewSession(ROOM, 'collab')?.interviewRuntime?.boardShare).toEqual(SHARE);
  });

  it('comes back with the room’s lock and share policy, before its first publish', () => {
    const { published, next } = hostThenReload();
    act(() => next.result.current.joinSession(ROOM));
    expect(next.result.current.sessionMeta.interviewRuntime?.locked).toBe(true);

    const before = next.rendered.length;
    next.rerender({ ...HOSTING, sharedState: envelope(published) });
    for (const meta of next.rendered.slice(before)) {
      expect(meta.interviewRuntime?.locked).toBe(true);
      expect(meta.interviewRuntime?.boardShare).toEqual(SHARE);
    }
  });

  it('takes the room’s newer runtime over this tab’s copy', () => {
    const { published, next } = hostThenReload();
    act(() => next.result.current.joinSession(ROOM));
    // Another player held the seat meanwhile and unlocked the board.
    const runtime = { ...published.interviewRuntime!, locked: false };
    next.rerender({
      ...HOSTING,
      sharedState: envelope({ ...published, interviewRuntime: runtime }),
    });
    expect(next.result.current.sessionMeta.interviewRuntime?.locked).toBe(false);
  });

  it('adopts the retained envelope with no copy in this tab', () => {
    const { result, rerender } = mount();
    act(() => result.current.joinSession(ROOM));
    expect(result.current.sessionMeta).toEqual({ kind: 'collab' });
    rerender({
      ...HOSTING,
      sharedState: envelope({
        kind: 'collab',
        interviewRuntime: { ...defaultInterviewRuntime(), locked: true, boardShare: SHARE },
      }),
    });
    expect(result.current.sessionMeta.interviewRuntime?.boardShare).toEqual(SHARE);
  });
});

describe('useSessionState publishInterviewEnded', () => {
  it('hands the final envelope to the socket in the same call', () => {
    const { result, rerender, publishState } = mount();
    act(() => result.current.resumeInterviewSession(summary()));
    act(() => result.current.setSessionIdentity({ guestToken: 'invite-tok' }));
    rerender(HOSTING);

    let delivered = false;
    act(() => {
      delivered = result.current.publishInterviewEnded();
    });

    expect(delivered).toBe(true);
    expect(publishState).toHaveBeenCalledTimes(1);
    const sent = publishState.mock.calls[0]?.[0] as unknown;
    expect(isRoomEnvelope(sent)).toBe(true);
    const session = (sent as { session: SessionMeta }).session;
    expect(session.sessionId).toBe('sess-1');
    expect(session.interviewRuntime?.locked).toBe(true);
    expect(session.interviewRuntime?.ended).toBe(true);
    // The invite capability never rides the envelope.
    expect(session.guestToken).toBeUndefined();
    expect(JSON.stringify(sent)).not.toContain('invite-tok');
    expect(result.current.sessionMeta.interviewRuntime?.ended).toBe(true);
  });

  it('reports a publish the socket did not take', () => {
    const { result, rerender, publishState } = mount();
    publishState.mockReturnValue(false);
    act(() => result.current.resumeInterviewSession(summary()));
    rerender(HOSTING);

    let delivered = true;
    act(() => {
      delivered = result.current.publishInterviewEnded();
    });
    expect(delivered).toBe(false);
  });

  it('is refused for anyone but the host', () => {
    const { result, publishState } = mount({
      isHost: false,
      isCollaborating: true,
      role: 'guest',
      room: ROOM,
      sharedState: envelope(interviewSession('two-sum', undefined, { sessionId: 'sess-1' })),
    });

    expect(result.current.publishInterviewEnded()).toBe(false);
    expect(publishState).not.toHaveBeenCalled();
  });
});

describe('adoptRetainedHostSession', () => {
  const retained = interviewSession(
    'two-sum',
    { hideHints: true, hideSolutions: false },
    { sessionId: 'sess-1', runtime: lockedRuntime() },
  );

  it('takes identity, settings and runtime from the envelope for a bare rejoin', () => {
    const local = interviewSession('', undefined, { guestToken: 'invite-tok' });
    const adopted = adoptRetainedHostSession(local, retained, false);
    expect(adopted.sessionId).toBe('sess-1');
    expect(adopted.activeProblemId).toBe('two-sum');
    expect(adopted.interview?.hideSolutions).toBe(false);
    expect(adopted.interviewRuntime).toEqual(lockedRuntime());
    expect(adopted.guestToken).toBe('invite-tok');
  });

  it('leaves a session from another interview alone', () => {
    const local = interviewSession('two-sum', undefined, { sessionId: 'sess-2' });
    expect(adoptRetainedHostSession(local, retained, false)).toBe(local);
  });

  it('ignores an envelope that is not an interview', () => {
    const local = interviewSession('two-sum');
    expect(adoptRetainedHostSession(local, { kind: 'collab' }, false)).toBe(local);
    expect(adoptRetainedHostSession(local, defaultSession('solo'), false)).toBe(local);
  });

  it('adopts a collab room’s runtime for a collab host, and nothing for a solo board', () => {
    const runtime = lockedRuntime();
    const adopted = adoptRetainedHostSession(
      { kind: 'collab' },
      { kind: 'collab', interviewRuntime: runtime },
      false,
    );
    expect(adopted.interviewRuntime).toEqual(runtime);
    const solo = defaultSession('solo');
    expect(adoptRetainedHostSession(solo, solo, false)).toBe(solo);
  });
});
