/**
 * @vitest-environment happy-dom
 */
import { Profiler } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { CoverageBody } from './panels/CoveragePanel';
import { seedStudioSession } from './studioSessionSeed';
import type { InterviewSession, UpdateInterviewPatch } from '@/platform/api/interviewApi';
import { noteInterviewVersion } from '@/platform/api/interviewVersions';
import {
  StudioSessionProvider,
  useStudioSaveStatus,
  useStudioSession,
  useStudioSessionActions,
  useStudioSessionData,
  useStudioSessionMeta,
} from './StudioSessionProvider';

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  get: vi.fn(),
  sessionId: 'sess-1' as string | null,
  boardPurpose: 'interview' as 'interview' | 'study',
  timelineListener: null as (() => void) | null,
  timeline: [] as Array<{ id: string; at: number; kind: string; label: string }>,
  saveOpts: [] as unknown[],
  resetSaveState: vi.fn(),
  setDebriefMode: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('@/lib/hooks/toastBridge', () => ({
  pushAppToast: (...args: unknown[]) => mocks.toast(...args),
}));

vi.mock('@/platform/api/interviewApi', () => ({
  getInterviewSession: (...args: unknown[]) => mocks.get(...(args as [])),
  saveInterviewSessionPatch: (id: unknown, body: unknown, opts?: unknown) => {
    mocks.saveOpts.push(opts);
    return mocks.update(id, body);
  },
}));

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    room: 'ROOM1',
    isHost: true,
    isCollaborating: true,
    session: { sessionId: mocks.sessionId, boardPurpose: mocks.boardPurpose },
  }),
}));

vi.mock('./studioStore', () => ({
  useStudioStore: () => ({ launchConfig: null, launchRoom: null, debriefMode: false }),
  useStudioField: (key: string) => (key === 'debriefMode' ? false : null),
  markStudioSaveError: vi.fn(),
  markStudioSaved: vi.fn(),
  patchStudioLaunchConfig: vi.fn(),
  publishStudioRubric: vi.fn(),
  resetStudioSaveState: (...args: unknown[]) => mocks.resetSaveState(...args),
  scopeStudioLaunchConfig: vi.fn(),
  setActiveCue: vi.fn(),
  setDebriefMode: (...args: unknown[]) => mocks.setDebriefMode(...args),
}));

vi.mock('./sessionTimeline', () => ({
  hydrateTimeline: vi.fn(),
  getRecording: () => false,
  serializeTimeline: () => mocks.timeline,
  subscribeTimeline: (listener: () => void) => {
    mocks.timelineListener = listener;
    return () => {
      mocks.timelineListener = null;
    };
  },
}));

vi.mock('@/store/interview/debriefSession', () => ({
  retainDebriefSession: vi.fn(),
  useDebriefSessionId: () => null,
}));

function Harness() {
  const { patch, saveStatus, hydrated, loadError, notes } = useStudioSession();
  return (
    <button
      tabIndex={0}
      type="button"
      data-status={saveStatus}
      data-hydrated={String(hydrated)}
      data-loaderror={String(loadError)}
      data-notes={notes}
      onClick={() => patch({ notes: 'n' }, 0)}
    >
      save
    </button>
  );
}

async function mountAndSave() {
  render(
    <StudioSessionProvider>
      <Harness />
    </StudioSessionProvider>,
  );
  await act(async () => undefined);
  fireEvent.click(screen.getByRole('button', { name: 'save' }));
  await act(async () => undefined);
}

beforeEach(() => {
  // Real session data, not `data: null` — nothing is written to a session the
  // provider has not read back, so a hydrate that returns nothing now (rightly)
  // blocks every PATCH in these specs.
  mocks.get.mockResolvedValue({ ok: true, status: 200, data: { id: 'sess-1', notes: '' } });
  mocks.update.mockReset();
  mocks.get.mockClear();
  mocks.sessionId = 'sess-1';
  mocks.boardPurpose = 'interview';
  mocks.timeline = [];
  mocks.saveOpts = [];
  mocks.resetSaveState.mockClear();
  mocks.setDebriefMode.mockClear();
  mocks.toast.mockClear();
  vi.useFakeTimers();
});

afterEach(() => {
  act(() => {
    vi.runOnlyPendingTimers();
  });
  vi.useRealTimers();
});

describe('StudioSessionProvider', () => {
  // A reload of an ended interview's URL rejoined the hub as "Live · Host"
  // with the clock at full; only the end flow ever entered debrief.
  it('enters debrief when the host loads a session that has already ended', async () => {
    mocks.update.mockResolvedValue({ ok: true, status: 200, data: null });
    mocks.get.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'sess-1', notes: '', status: 'ended' },
    });
    await mountAndSave();
    expect(mocks.setDebriefMode).toHaveBeenCalledWith(true, expect.anything());
  });

  it('leaves a live session out of debrief', async () => {
    mocks.update.mockResolvedValue({ ok: true, status: 200, data: null });
    await mountAndSave();
    expect(mocks.setDebriefMode).not.toHaveBeenCalled();
  });

  it('does not hydrate or write interview notes for a study board', async () => {
    mocks.boardPurpose = 'study';
    await mountAndSave();
    expect(mocks.get).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('a Notes keystroke re-renders neither meta nor data consumers', async () => {
    mocks.update.mockResolvedValue({ ok: true, status: 200, data: null });
    const renders = { meta: 0, data: 0 };
    function MetaProbe() {
      useStudioSessionMeta();
      renders.meta += 1;
      return null;
    }
    function DataProbe() {
      useStudioSessionData();
      renders.data += 1;
      return null;
    }
    function Typist() {
      const { patch, notes } = useStudioSession();
      return (
        <button
          tabIndex={0}
          type="button"
          data-notes={notes}
          onClick={() => patch({ notes: 'typed' })}
        >
          type
        </button>
      );
    }
    render(
      <StudioSessionProvider>
        <MetaProbe />
        <DataProbe />
        <Typist />
      </StudioSessionProvider>,
    );
    await act(async () => undefined);
    const before = { ...renders };

    fireEvent.click(screen.getByRole('button', { name: 'type' }));

    expect(screen.getByRole('button', { name: 'type' }).dataset.notes).toBe('typed');
    expect(renders).toEqual(before);
  });

  it('a Notes keystroke does not re-render a panel that reads only questions', async () => {
    mocks.update.mockResolvedValue({ ok: true, status: 200, data: null });
    let commits = 0;
    function Typist() {
      const { patch } = useStudioSession();
      return (
        <button tabIndex={0} type="button" onClick={() => patch({ notes: 'typed' })}>
          type
        </button>
      );
    }
    render(
      <StudioSessionProvider>
        <Profiler id="coverage" onRender={() => (commits += 1)}>
          <CoverageBody />
        </Profiler>
        <Typist />
      </StudioSessionProvider>,
    );
    await act(async () => undefined);
    const before = commits;

    fireEvent.click(screen.getByRole('button', { name: 'type' }));

    expect(commits).toBe(before);
  });

  it('a timeline beat and its background save re-render no session consumer', async () => {
    mocks.update.mockResolvedValue({ ok: true, status: 200, data: null });
    const renders = { full: 0, actions: 0, meta: 0, data: 0, status: 0 };
    function Probes() {
      return (
        <>
          <FullProbe />
          <ActionsProbe />
          <MetaProbe />
          <DataProbe />
          <StatusProbe />
        </>
      );
    }
    function StatusProbe() {
      useStudioSaveStatus();
      renders.status += 1;
      return null;
    }
    function FullProbe() {
      useStudioSession();
      renders.full += 1;
      return null;
    }
    function ActionsProbe() {
      useStudioSessionActions();
      renders.actions += 1;
      return null;
    }
    function MetaProbe() {
      useStudioSessionMeta();
      renders.meta += 1;
      return null;
    }
    function DataProbe() {
      useStudioSessionData();
      renders.data += 1;
      return null;
    }
    render(
      <StudioSessionProvider>
        <Probes />
      </StudioSessionProvider>,
    );
    await act(async () => undefined);
    const before = { ...renders };

    mocks.timeline = [{ id: 'ev0', at: 1, kind: 'marker', label: 'Marker 1' }];
    act(() => mocks.timelineListener?.());

    expect(renders).toEqual(before);
    await act(async () => {
      vi.advanceTimersByTime(1200);
    });
    expect(mocks.update).toHaveBeenCalledWith('sess-1', { timeline: mocks.timeline });
    // A timeline-only save is background work: no saving/saved flip, so not
    // even the save-status readers re-render. ('idle' → 'idle' bails out.)
    expect(renders).toEqual(before);
  });

  it('throttles candidate-activity saves and flushes them on page hide', async () => {
    mocks.update.mockResolvedValue({ ok: true, status: 200, data: null });
    render(
      <StudioSessionProvider>
        <Harness />
      </StudioSessionProvider>,
    );
    await act(async () => undefined);

    for (let i = 0; i < 5; i++) {
      mocks.timeline = [
        ...mocks.timeline,
        { id: `ev${i}`, at: i, kind: 'candidate', label: 'Candidate edited code' },
      ];
      act(() => mocks.timelineListener?.());
      await act(async () => {
        vi.advanceTimersByTime(2000);
      });
    }
    // Five beats over 10s: none forced its own save.
    expect(mocks.update).not.toHaveBeenCalled();

    // A recording-flag emit with an unchanged log is not a new save either.
    act(() => mocks.timelineListener?.());

    await act(async () => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(mocks.update.mock.calls[0]?.[1]).toEqual({ timeline: mocks.timeline });
    expect(mocks.saveOpts[0]).toMatchObject({ keepalive: true });

    // Nothing left to send: the throttle timer was consumed by the flush.
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    expect(mocks.update).toHaveBeenCalledTimes(1);
  });

  it('saves throttled candidate activity within the background window', async () => {
    mocks.update.mockResolvedValue({ ok: true, status: 200, data: null });
    render(
      <StudioSessionProvider>
        <Harness />
      </StudioSessionProvider>,
    );
    await act(async () => undefined);

    mocks.timeline = [{ id: 'ev0', at: 0, kind: 'candidate', label: 'Candidate drew' }];
    act(() => mocks.timelineListener?.());
    await act(async () => {
      vi.advanceTimersByTime(19_000);
    });
    expect(mocks.update).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(1_000);
    });
    expect(mocks.update).toHaveBeenCalledTimes(1);
  });

  it('hydrates from a resume seed without refetching the session', async () => {
    const runtime = createTestRuntime();
    seedStudioSession({ id: 'sess-1', notes: 'seeded' } as InterviewSession, runtime);
    render(
      <RuntimeProvider runtime={runtime}>
        <StudioSessionProvider>
          <Harness />
        </StudioSessionProvider>
      </RuntimeProvider>,
    );
    await act(async () => undefined);

    expect(mocks.get).not.toHaveBeenCalled();
    const btn = screen.getByRole('button', { name: 'save' });
    expect(btn.dataset.notes).toBe('seeded');
    expect(btn.dataset.hydrated).toBe('true');
  });

  it('stops retrying a session PATCH the server permanently rejects', async () => {
    mocks.update.mockResolvedValue({ ok: false, status: 401, error: 'unauthorized' });
    await mountAndSave();

    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'save' }).dataset.status).toBe('error');

    for (let i = 0; i < 3; i++) {
      await act(async () => {
        vi.advanceTimersByTime(4000);
      });
    }

    expect(mocks.update).toHaveBeenCalledTimes(1);
  });

  it("does not leave the next session stuck on Saving… after the last one's save fails", async () => {
    let settle: (value: unknown) => void = () => {};
    mocks.update.mockReturnValue(
      new Promise((resolve) => {
        settle = resolve;
      }),
    );
    const view = render(
      <StudioSessionProvider>
        <Harness />
      </StudioSessionProvider>,
    );
    await act(async () => undefined);
    fireEvent.click(screen.getByRole('button', { name: 'save' }));
    await act(async () => undefined);
    expect(screen.getByRole('button', { name: 'save' }).dataset.status).toBe('saving');

    // The host opens another session before the first save answers.
    mocks.sessionId = 'sess-2';
    mocks.get.mockResolvedValue({ ok: true, status: 200, data: { id: 'sess-2', notes: '' } });
    view.rerender(
      <StudioSessionProvider>
        <Harness />
      </StudioSessionProvider>,
    );
    await act(async () => undefined);
    await act(async () => {
      settle({ ok: false, status: 503, error: 'unavailable' });
    });

    expect(screen.getByRole('button', { name: 'save' }).dataset.status).toBe('idle');
  });

  it('clears the save stamp and error, and exposes settings, per session', async () => {
    const SAVED = { hideHints: false, hideSolutions: true };
    mocks.get.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'sess-1', notes: '', settings: SAVED },
    });
    function Settings() {
      const { settings } = useStudioSessionData();
      return <output data-testid="settings">{JSON.stringify(settings)}</output>;
    }
    const view = render(
      <StudioSessionProvider>
        <Settings />
      </StudioSessionProvider>,
    );
    await act(async () => undefined);
    expect(mocks.resetSaveState).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('settings').textContent).toBe(JSON.stringify(SAVED));

    mocks.sessionId = 'sess-2';
    mocks.get.mockResolvedValue({ ok: true, status: 200, data: { id: 'sess-2', notes: '' } });
    view.rerender(
      <StudioSessionProvider>
        <Settings />
      </StudioSessionProvider>,
    );
    await act(async () => undefined);
    expect(mocks.resetSaveState).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('settings').textContent).toBe('null');
  });

  it('retries a transient session PATCH failure', async () => {
    mocks.update
      .mockResolvedValueOnce({ ok: false, status: 503, error: 'unavailable' })
      .mockResolvedValue({ ok: true, status: 200, data: null });
    await mountAndSave();

    expect(mocks.update).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(4000);
    });

    expect(mocks.update).toHaveBeenCalledTimes(2);
    expect(mocks.update.mock.calls[1]?.[1]).toEqual({ notes: 'n' });
    expect(screen.getByRole('button', { name: 'save' }).dataset.status).toBe('saved');
  });

  it('never PATCHes a session it could not read — the edit would overwrite it with emptiness', async () => {
    mocks.get.mockResolvedValue({ ok: false, status: 500, error: 'boom' });
    mocks.update.mockResolvedValue({ ok: true, status: 200, data: null });
    await mountAndSave();

    const btn = screen.getByRole('button', { name: 'save' });
    expect(btn.dataset.hydrated).toBe('false');
    expect(btn.dataset.loaderror).toBe('true');
    expect(mocks.update).not.toHaveBeenCalled();
    // The edit is still applied locally, so the host is not frozen out.
    expect(btn.dataset.notes).toBe('n');

    // A second edit against the still-unread session is also held, not sent.
    await act(async () => {
      fireEvent.click(btn);
    });
    expect(mocks.update).not.toHaveBeenCalled();
    // (The held batch reaching the server once a read succeeds is covered by
    // 'replays edits queued before hydration once the read lands'.)
  });

  it('never carries a queued edit across a session swap', async () => {
    // The queue is per-session: notes typed against interview A must never be
    // PATCHed into interview B when B hydrates. That would write one
    // candidate's evaluation onto another's session.
    let resolveGet: (v: unknown) => void = () => undefined;
    mocks.get.mockReturnValue(
      new Promise((resolve) => {
        resolveGet = resolve;
      }),
    );
    mocks.update.mockResolvedValue({ ok: true, status: 200, data: null });
    const view = render(
      <StudioSessionProvider>
        <Harness />
      </StudioSessionProvider>,
    );
    // Edit against sess-1 while its read is still in flight — the batch is held.
    fireEvent.click(screen.getByRole('button', { name: 'save' }));
    await act(async () => undefined);
    expect(mocks.update).not.toHaveBeenCalled();

    // Swap to a different interview, which hydrates cleanly.
    mocks.sessionId = 'sess-2';
    mocks.get.mockResolvedValue({ ok: true, status: 200, data: { id: 'sess-2', notes: 'other' } });
    await act(async () => {
      view.rerender(
        <StudioSessionProvider>
          <Harness />
        </StudioSessionProvider>,
      );
    });
    await act(async () => {
      resolveGet({ ok: true, status: 200, data: { id: 'sess-1', notes: 'first' } });
      vi.advanceTimersByTime(50);
    });

    // Nothing was written to sess-2, and the late sess-1 read did not apply.
    for (const call of mocks.update.mock.calls) expect(call[0]).not.toBe('sess-2');
    expect(screen.getByRole('button', { name: 'save' }).dataset.notes).toBe('other');
  });

  it("never shows, or builds an edit from, the last session's notes while the next one loads", async () => {
    mocks.get.mockResolvedValue({ ok: true, status: 200, data: { id: 'sess-1', notes: 'first' } });
    mocks.update.mockResolvedValue({ ok: true, status: 200, data: null });
    function Appender() {
      const { patch, notes } = useStudioSession();
      return (
        <button
          tabIndex={0}
          type="button"
          data-notes={notes}
          onClick={() => patch({ notes: `${notes}+x` }, 0)}
        >
          append
        </button>
      );
    }
    const view = render(
      <StudioSessionProvider>
        <Appender />
      </StudioSessionProvider>,
    );
    await act(async () => undefined);
    const btn = screen.getByRole('button', { name: 'append' });
    expect(btn.dataset.notes).toBe('first');

    // Swap to another candidate's session whose read is still in flight.
    let resolveGet: (v: unknown) => void = () => undefined;
    mocks.get.mockReturnValue(
      new Promise((resolve) => {
        resolveGet = resolve;
      }),
    );
    mocks.sessionId = 'sess-2';
    await act(async () => {
      view.rerender(
        <StudioSessionProvider>
          <Appender />
        </StudioSessionProvider>,
      );
    });
    expect(screen.getByRole('button', { name: 'append' }).dataset.notes).toBe('');

    fireEvent.click(screen.getByRole('button', { name: 'append' }));
    await act(async () => {
      resolveGet({ ok: true, status: 200, data: { id: 'sess-2', notes: 'other' } });
    });
    await act(async () => {
      vi.advanceTimersByTime(1);
    });

    for (const call of mocks.update.mock.calls) {
      if (call[0] === 'sess-2') expect(JSON.stringify(call[1])).not.toContain('first');
    }
  });

  it('flushes a debounced edit to the session it is leaving on a swap', async () => {
    mocks.update.mockResolvedValue({ ok: true, status: 200, data: null });
    function Typist() {
      const { patch } = useStudioSession();
      return (
        <button tabIndex={0} type="button" onClick={() => patch({ notes: 'typed' })}>
          type
        </button>
      );
    }
    const view = render(
      <StudioSessionProvider>
        <Typist />
      </StudioSessionProvider>,
    );
    await act(async () => undefined);
    fireEvent.click(screen.getByRole('button', { name: 'type' }));
    expect(mocks.update).not.toHaveBeenCalled();

    mocks.sessionId = 'sess-2';
    mocks.get.mockResolvedValue({ ok: true, status: 200, data: { id: 'sess-2', notes: '' } });
    await act(async () => {
      view.rerender(
        <StudioSessionProvider>
          <Typist />
        </StudioSessionProvider>,
      );
    });

    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(mocks.update).toHaveBeenCalledWith('sess-1', { notes: 'typed' });
  });

  it('rebases edits queued before hydration onto the session once the read lands', async () => {
    let resolveGet: (v: unknown) => void = () => undefined;
    mocks.get.mockReturnValue(
      new Promise((resolve) => {
        resolveGet = resolve;
      }),
    );
    mocks.update.mockResolvedValue({ ok: true, status: 200, data: null });
    render(
      <StudioSessionProvider>
        <Harness />
      </StudioSessionProvider>,
    );
    const btn = screen.getByRole('button', { name: 'save' });
    fireEvent.click(btn);
    await act(async () => undefined);
    expect(mocks.update).not.toHaveBeenCalled();

    await act(async () => {
      resolveGet({ ok: true, status: 200, data: { id: 'sess-1', notes: 'server' } });
    });
    await act(async () => {
      vi.advanceTimersByTime(1);
    });

    expect(mocks.update).toHaveBeenCalledTimes(1);
    // The edit was built on the empty pre-hydrate panel: replayed whole it
    // erased the session's notes. Rebased, it lands after them.
    expect(mocks.update.mock.calls[0]?.[1]).toEqual({ notes: 'server\nn' });
    expect(btn.dataset.notes).toBe('server\nn');
  });

  function Patcher({
    partial,
    debounceMs = 0,
  }: {
    partial: UpdateInterviewPatch;
    debounceMs?: number;
  }) {
    const { patch, notes, rubric } = useStudioSession();
    return (
      <button
        tabIndex={0}
        type="button"
        data-notes={notes}
        data-rubric={JSON.stringify(rubric)}
        onClick={() => patch(partial, debounceMs)}
      >
        patch
      </button>
    );
  }

  const crit = (id: string, score: number) => ({ id, label: id, score, comment: '' });
  const STALE = { ok: false, status: 409, error: 'session changed since it was loaded' };

  it('saves against the version it read, then against the one its last save returned', async () => {
    mocks.get.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'sess-1', notes: '', updatedAt: '2026-11-03T10:00:00.000001Z' },
    });
    mocks.update.mockResolvedValue({ ok: true, status: 200, data: { updatedAt: 'v2' } });
    await mountAndSave();
    expect(mocks.update).toHaveBeenLastCalledWith('sess-1', {
      notes: 'n',
      expectedUpdatedAt: '2026-11-03T10:00:00.000001Z',
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'save' }));
    });
    expect(mocks.update).toHaveBeenLastCalledWith('sess-1', {
      notes: 'n',
      expectedUpdatedAt: 'v2',
    });
  });

  it('flushes an unbroken typing burst after the max wait, not only once it pauses', async () => {
    mocks.update.mockResolvedValue({ ok: true, status: 200, data: {} });
    let typed = '';
    function Typist() {
      const { patch } = useStudioSessionActions();
      return (
        <button tabIndex={0} type="button" onClick={() => patch({ notes: (typed += 'x') })}>
          type
        </button>
      );
    }
    render(
      <StudioSessionProvider>
        <Typist />
      </StudioSessionProvider>,
    );
    await act(async () => undefined);
    // A keystroke every 500ms never leaves the 800ms debounce a gap.
    for (let i = 0; i < 12; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'type' }));
      await act(async () => {
        vi.advanceTimersByTime(500);
      });
    }
    expect(mocks.update).toHaveBeenCalled();
    expect(mocks.update.mock.calls[0]?.[1]).toMatchObject({ notes: expect.stringMatching(/^x+$/) });
  });

  it('refetches and merges when another tab or device saved first', async () => {
    mocks.get
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          id: 'sess-1',
          notes: 'Intro',
          rubric: [crit('a', 0), crit('b', 0)],
          updatedAt: 'v1',
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          id: 'sess-1',
          notes: 'Intro\ntheirs',
          rubric: [crit('a', 0), crit('b', 5)],
          updatedAt: 'v2',
        },
      });
    mocks.update
      .mockResolvedValueOnce(STALE)
      .mockResolvedValue({ ok: true, status: 200, data: { updatedAt: 'v3' } });
    render(
      <StudioSessionProvider>
        <Patcher partial={{ notes: 'Intro\nmine', rubric: [crit('a', 3), crit('b', 0)] }} />
      </StudioSessionProvider>,
    );
    await act(async () => undefined);
    fireEvent.click(screen.getByRole('button', { name: 'patch' }));
    await act(async () => undefined);
    await act(async () => {
      vi.advanceTimersByTime(1);
    });

    expect(mocks.get).toHaveBeenCalledTimes(2);
    expect(mocks.update).toHaveBeenCalledTimes(2);
    expect(mocks.update.mock.calls[0]?.[1]).toMatchObject({ expectedUpdatedAt: 'v1' });
    // Neither copy's notes nor scores are lost.
    expect(mocks.update.mock.calls[1]?.[1]).toEqual({
      notes: 'Intro\ntheirs\nmine',
      rubric: [crit('a', 3), crit('b', 5)],
      expectedUpdatedAt: 'v2',
    });
    const btn = screen.getByRole('button', { name: 'patch' });
    expect(btn.dataset.notes).toBe('Intro\ntheirs\nmine');
    expect(screen.getByRole('button', { name: 'patch' }).dataset.rubric).toBe(
      JSON.stringify([crit('a', 3), crit('b', 5)]),
    );
  });

  // The board autosave sends no version, but its ack advances the tab's: the
  // notes save after it used to be refused by our own board save and refetch
  // the whole session (canvas and all) on every round.
  it("a same-tab board save's ack lets the next notes save through without a refetch", async () => {
    const server = { updatedAt: '2026-11-03T10:00:00.000001Z' };
    mocks.get.mockImplementation(async () => ({
      ok: true,
      status: 200,
      data: { id: 'sess-1', notes: '', updatedAt: server.updatedAt },
    }));
    mocks.update.mockImplementation(async (_id: string, body: UpdateInterviewPatch) => {
      if (body.expectedUpdatedAt && body.expectedUpdatedAt !== server.updatedAt) return STALE;
      server.updatedAt = '2026-11-03T10:00:09.000003Z';
      return { ok: true, status: 200, data: { updatedAt: server.updatedAt } };
    });
    const runtime = createTestRuntime();
    render(
      <RuntimeProvider runtime={runtime}>
        <StudioSessionProvider>
          <Harness />
        </StudioSessionProvider>
      </RuntimeProvider>,
    );
    await act(async () => undefined);
    // The board autosave lands (saveInterviewSessionPatch records its ack).
    server.updatedAt = '2026-11-03T10:00:05.000002Z';
    noteInterviewVersion('sess-1', server.updatedAt, runtime);

    fireEvent.click(screen.getByRole('button', { name: 'save' }));
    await act(async () => undefined);

    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(mocks.update).toHaveBeenCalledWith('sess-1', {
      notes: 'n',
      expectedUpdatedAt: '2026-11-03T10:00:05.000002Z',
    });
    expect(mocks.get).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'save' }).dataset.status).toBe('saved');
  });

  it("does not let a verdict picked before the read lands erase the session's scores", async () => {
    let resolveGet: (v: unknown) => void = () => undefined;
    mocks.get.mockReturnValue(
      new Promise((resolve) => {
        resolveGet = resolve;
      }),
    );
    mocks.update.mockResolvedValue({ ok: true, status: 200, data: null });
    render(
      <StudioSessionProvider>
        <Patcher partial={{ rubric: [], recommendation: 'hire' }} />
      </StudioSessionProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'patch' }));
    await act(async () => {
      resolveGet({
        ok: true,
        status: 200,
        data: { id: 'sess-1', notes: '', rubric: [crit('a', 4), crit('b', 2)] },
      });
    });
    await act(async () => {
      vi.advanceTimersByTime(1);
    });

    expect(mocks.update.mock.calls[0]?.[1]).toEqual({
      rubric: [crit('a', 4), crit('b', 2)],
      recommendation: 'hire',
    });
  });

  it('holds a second save until the first one answers', async () => {
    let settle: (value: unknown) => void = () => {};
    mocks.get.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'sess-1', notes: '', updatedAt: 'v1' },
    });
    mocks.update
      .mockReturnValueOnce(
        new Promise((resolve) => {
          settle = resolve;
        }),
      )
      .mockResolvedValue({ ok: true, status: 200, data: { updatedAt: 'v3' } });
    await mountAndSave();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'save' }));
    });
    expect(mocks.update).toHaveBeenCalledTimes(1);

    await act(async () => {
      settle({ ok: true, status: 200, data: { updatedAt: 'v2' } });
    });
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(mocks.update).toHaveBeenCalledTimes(2);
    expect(mocks.update).toHaveBeenLastCalledWith('sess-1', {
      notes: 'n',
      expectedUpdatedAt: 'v2',
    });
  });

  it('keeps retrying edits for a session the host left, and says so when they are lost', async () => {
    mocks.update.mockResolvedValue({ ok: false, status: 503, error: 'unavailable' });
    const view = render(
      <StudioSessionProvider>
        <Patcher partial={{ notes: 'typed' }} debounceMs={800} />
      </StudioSessionProvider>,
    );
    await act(async () => undefined);
    fireEvent.click(screen.getByRole('button', { name: 'patch' }));

    mocks.sessionId = 'sess-2';
    mocks.get.mockResolvedValue({ ok: true, status: 200, data: { id: 'sess-2', notes: '' } });
    await act(async () => {
      view.rerender(
        <StudioSessionProvider>
          <Patcher partial={{ notes: 'typed' }} debounceMs={800} />
        </StudioSessionProvider>,
      );
    });
    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(mocks.toast).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    const toLeft = mocks.update.mock.calls.filter((call) => call[0] === 'sess-1');
    expect(toLeft.length).toBeGreaterThan(2);
    for (const call of toLeft) expect(call[1]).toEqual({ notes: 'typed' });
    expect(mocks.toast).toHaveBeenCalledTimes(1);
  });

  it('rebases edits typed during a slow first read onto that session when the host leaves it', async () => {
    mocks.get
      .mockImplementationOnce(() => new Promise(() => undefined))
      .mockImplementation(async (id: string) => ({
        ok: true,
        status: 200,
        data:
          id === 'sess-1'
            ? { id: 'sess-1', notes: 'server', updatedAt: 'v1' }
            : { id: 'sess-2', notes: '' },
      }));
    mocks.update.mockResolvedValue({ ok: true, status: 200, data: null });
    const view = render(
      <StudioSessionProvider>
        <Harness />
      </StudioSessionProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'save' }));
    await act(async () => undefined);
    expect(mocks.update).not.toHaveBeenCalled();

    mocks.sessionId = 'sess-2';
    await act(async () => {
      view.rerender(
        <StudioSessionProvider>
          <Harness />
        </StudioSessionProvider>,
      );
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });

    expect(mocks.update).toHaveBeenCalledWith('sess-1', {
      notes: 'server\nn',
      expectedUpdatedAt: 'v1',
    });
    expect(mocks.toast).not.toHaveBeenCalled();
  });

  // While the `interview` flag drains, the server still writes the debrief but
  // answers 503 for a PATCH carrying any other field — and the batch always
  // carries the beat timeline after End. Re-queued whole, the notes never landed.
  it('sends the debrief on its own when a draining server refuses the batch', async () => {
    const draining = (_id: unknown, body: Record<string, unknown>) => {
      const keys = Object.keys(body).filter((k) => k !== 'expectedUpdatedAt');
      const debrief = keys.every((k) => ['notes', 'rubric', 'recommendation'].includes(k));
      return Promise.resolve(
        debrief
          ? { ok: true, status: 200, data: { updatedAt: 'v2' } }
          : { ok: false, status: 503, error: 'unavailable' },
      );
    };
    mocks.update.mockImplementation(draining);
    render(
      <StudioSessionProvider>
        <Patcher partial={{ notes: 'debrief', canvasLocked: true }} />
      </StudioSessionProvider>,
    );
    await act(async () => undefined);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'patch' }));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    const bodies = () => mocks.update.mock.calls.map((call) => call[1] as Record<string, unknown>);
    expect(bodies()).toHaveLength(2);
    expect(bodies()[0]).toMatchObject({ notes: 'debrief', canvasLocked: true });
    expect(bodies()[1]).toEqual({ notes: 'debrief' });

    // The refused field waits apart instead of re-sinking a save every 4 s...
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(bodies()).toHaveLength(2);
    // ...and is offered again on the drain's own cadence, without the debrief.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(31_000);
    });
    expect(bodies()).toHaveLength(3);
    expect(bodies()[2]).toEqual({ canvasLocked: true, expectedUpdatedAt: 'v2' });
  });

  // A 503 cannot be told apart from the release-flag drain (the API client
  // reports every 5xx alike), so the fields set aside beside the debrief must
  // still go once it lands — an ordinary API restart must not drop them.
  it('sends the set-aside fields after the debrief for a session the host left', async () => {
    const question = { id: 'q1', text: 'Two sum', category: 'coding' as const, asked: false };
    mocks.update
      .mockResolvedValueOnce({ ok: false, status: 503, error: 'unavailable' })
      .mockResolvedValue({ ok: true, status: 200, data: { updatedAt: 'v2' } });
    const view = render(
      <StudioSessionProvider>
        <Patcher partial={{ notes: 'typed', questions: [question] }} debounceMs={800} />
      </StudioSessionProvider>,
    );
    await act(async () => undefined);
    fireEvent.click(screen.getByRole('button', { name: 'patch' }));

    mocks.sessionId = 'sess-2';
    mocks.get.mockResolvedValue({ ok: true, status: 200, data: { id: 'sess-2', notes: '' } });
    await act(async () => {
      view.rerender(
        <StudioSessionProvider>
          <Patcher partial={{ notes: 'typed', questions: [question] }} debounceMs={800} />
        </StudioSessionProvider>,
      );
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    const toLeft = mocks.update.mock.calls
      .filter((call) => call[0] === 'sess-1')
      .map((call) => call[1] as Record<string, unknown>);
    expect(toLeft).toHaveLength(3);
    expect(toLeft[0]).toMatchObject({ notes: 'typed', questions: [question] });
    expect(toLeft[1]).toMatchObject({ notes: 'typed' });
    expect(toLeft[1]).not.toHaveProperty('questions');
    expect(toLeft[2]).toMatchObject({ questions: [question] });
    expect(toLeft[2]).not.toHaveProperty('notes');
    expect(mocks.toast).not.toHaveBeenCalled();
  });

  // Fields a 503 set aside wait up to a minute for their retry; closing the tab
  // in that window must still send them with the page-hide flush.
  it('flushes set-aside fields when the page goes away', async () => {
    mocks.update
      .mockResolvedValueOnce({ ok: false, status: 503, error: 'unavailable' })
      .mockResolvedValue({ ok: true, status: 200, data: { updatedAt: 'v2' } });
    render(
      <StudioSessionProvider>
        <Patcher partial={{ notes: 'n', canvasLocked: true }} />
      </StudioSessionProvider>,
    );
    await act(async () => undefined);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'patch' }));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(mocks.update).toHaveBeenCalledTimes(2);
    expect(mocks.update.mock.calls[1]?.[1]).not.toHaveProperty('canvasLocked');

    await act(async () => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(mocks.update).toHaveBeenCalledTimes(3);
    expect(mocks.update.mock.calls[2]?.[1]).toMatchObject({ canvasLocked: true });
    expect(mocks.saveOpts[2]).toMatchObject({ keepalive: true });

    // Sent: nothing is left for the minute-later retry to send again.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(61_000);
    });
    expect(mocks.update).toHaveBeenCalledTimes(3);
  });
});
