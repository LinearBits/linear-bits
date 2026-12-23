/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { SessionHealthStrip } from './SessionHealthStrip';
import { __resetSoloTimerForTests, configureSoloTimer, startSoloTimer } from './soloTimerStore';

const mocks = vi.hoisted(() => {
  const collab = {
    isCollaborating: true,
    isHost: true,
    status: 'open',
    room: 'AAAA' as string | null,
    backendDegraded: false,
    self: null as { id: string; name: string; role: string } | null,
    players: [] as Array<{ id: string; name: string; role: string }>,
    session: { kind: 'interview' } as Record<string, unknown>,
  };
  return {
    collab,
    studio: {
      lastSavedAt: null as number | null,
      saveError: null as string | null,
      boardSaveError: null as string | null,
      debriefMode: false,
      stageMode: false,
    },
    studioSession: {
      questions: [] as Array<Record<string, unknown>>,
      rubric: [] as Array<Record<string, unknown>>,
      brief: null as Record<string, unknown> | null,
    },
  };
});

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => mocks.collab,
}));

vi.mock('./studioStore', () => ({
  useStudioStore: () => mocks.studio,
  useStudioField: (key: keyof typeof mocks.studio) => mocks.studio[key],
}));

vi.mock('./StudioSessionProvider', () => ({
  useStudioSession: () => mocks.studioSession,
  useStudioSessionData: () => mocks.studioSession,
}));

vi.mock('./consoleConfig', () => ({ useFeatureEnabled: () => true }));

vi.mock('./TransportClock', () => ({ useClockTick: () => undefined }));

const host = { id: 'h1', name: 'Host', role: 'host' };
const guest = { id: 'g1', name: 'Ada', role: 'guest' };

let runtime: AppRuntime;
beforeEach(() => {
  runtime = createTestRuntime();
  mocks.collab.isCollaborating = true;
  mocks.collab.isHost = true;
  mocks.collab.status = 'open';
  mocks.collab.room = 'AAAA';
  mocks.collab.backendDegraded = false;
  mocks.collab.self = host;
  mocks.collab.players = [host];
  mocks.collab.session = { kind: 'interview' };
  mocks.studio.lastSavedAt = null;
  mocks.studio.saveError = null;
  mocks.studio.boardSaveError = null;
  mocks.studioSession.questions = [];
  mocks.studioSession.rubric = [];
  mocks.studioSession.brief = null;
});

afterEach(() => {
  vi.useRealTimers();
  __resetSoloTimerForTests(runtime);
});

describe('practice pacing', () => {
  it('paces the agenda and nudges coverage from the solo clock when there is no room', () => {
    vi.useFakeTimers();
    mocks.collab.isCollaborating = false;
    mocks.collab.room = null;
    mocks.collab.session = { kind: 'solo' };
    mocks.studioSession.brief = {
      agenda: [
        { id: 'a', label: 'Intro', detail: 'Warm up', minutes: 1 },
        { id: 'b', label: 'Coding', detail: 'Main problem', minutes: 1 },
      ],
    };
    mocks.studioSession.questions = [
      { id: 'q1', prompt: 'Big-O of lookup?', category: 'algorithms', asked: false },
    ];
    // A 100s practice run, 80s in: second section, past the 70% mark.
    configureSoloTimer(100_000, runtime);
    startSoloTimer(Date.now() - 80_000, runtime);

    render(
      <RuntimeProvider runtime={runtime}>
        <SessionHealthStrip always />
      </RuntimeProvider>,
    );
    expect(screen.getByTestId('studio-agenda-pacer').textContent).toContain('Coding');
    expect(screen.getByTestId('studio-coverage-nudge').textContent).toContain(
      'algorithms not covered yet',
    );
  });
});

describe('join notice', () => {
  it('shows a transient chip when a candidate joins, then clears it', () => {
    vi.useFakeTimers();
    const view = render(<SessionHealthStrip always />);
    expect(screen.queryByTestId('studio-join-notice')).toBeNull();

    mocks.collab.players = [host, guest];
    view.rerender(<SessionHealthStrip always />);
    expect(screen.getByTestId('studio-join-notice').textContent).toContain('Ada joined');

    act(() => {
      vi.advanceTimersByTime(6001);
    });
    expect(screen.queryByTestId('studio-join-notice')).toBeNull();
  });

  it('does not announce candidates already seated on first render (host reload)', () => {
    mocks.collab.players = [host, guest];
    render(<SessionHealthStrip always />);
    expect(screen.queryByTestId('studio-join-notice')).toBeNull();
  });

  it('stays silent on guest clients', () => {
    mocks.collab.isHost = false;
    mocks.collab.self = guest;
    const view = render(<SessionHealthStrip always />);
    mocks.collab.players = [host, guest, { id: 'g2', name: 'Grace', role: 'player' }];
    view.rerender(<SessionHealthStrip always />);
    expect(screen.queryByTestId('studio-join-notice')).toBeNull();
  });
});

describe('screen-reader announcer', () => {
  it('flips to the drop alert when the relay closes', () => {
    const view = render(<SessionHealthStrip always />);
    expect(screen.getByTestId('studio-health-alert').textContent).toBe('');

    mocks.collab.status = 'closed';
    view.rerender(<SessionHealthStrip always />);
    expect(screen.getByTestId('studio-health-alert').textContent).toBe('Live connection lost');
  });

  it('announces the connecting state politely', () => {
    mocks.collab.status = 'connecting';
    mocks.collab.self = null;
    render(<SessionHealthStrip always />);
    expect(screen.getByTestId('studio-health-status').textContent).toContain('Connecting');
  });

  it('calls winning back a seat this tab held reconnecting', () => {
    mocks.collab.status = 'connecting';
    mocks.collab.isCollaborating = false;
    render(<SessionHealthStrip always />);
    expect(screen.getByTestId('studio-health-status').textContent).toContain('Reconnecting');
    expect(screen.getByText('Reconnecting…')).toBeTruthy();
  });

  it('shows a relay that gave up as offline, though the room is no longer collaborating', () => {
    mocks.collab.status = 'error';
    mocks.collab.isCollaborating = false;
    render(<SessionHealthStrip />);
    expect(screen.getByTestId('studio-health-alert').textContent).toBe('Live connection lost');
    expect(screen.getByText('Offline')).toBeTruthy();
  });

  it('stays mounted when the visible row hides itself', () => {
    mocks.collab.isCollaborating = false;
    render(<SessionHealthStrip />);
    expect(screen.queryByTestId('studio-health-strip')).toBeNull();
    expect(screen.getByTestId('studio-health-status')).toBeTruthy();
    expect(screen.getByTestId('studio-health-alert')).toBeTruthy();
  });
});

describe('board save error', () => {
  it('renders beside a session save error instead of replacing it', () => {
    mocks.studio.saveError = 'Couldn’t save';
    mocks.studio.boardSaveError = 'Whiteboard not saved — check your connection';
    render(<SessionHealthStrip always />);
    const strip = screen.getByTestId('studio-health-strip');
    expect(strip.textContent).toContain('Couldn’t save');
    expect(strip.textContent).toContain('Whiteboard not saved');
  });

  it('shows the strip on its own, even in an idle prep session', () => {
    mocks.collab.isCollaborating = false;
    mocks.studio.boardSaveError = 'Whiteboard not saved — check your connection';
    render(<SessionHealthStrip />);
    expect(screen.getByTestId('studio-health-strip').textContent).toContain('Whiteboard not saved');
  });
});

describe('coverage nudge', () => {
  const lateTimer = {
    durationMs: 100_000,
    running: false,
    endsAt: null,
    remainingMs: 20_000,
  };

  beforeEach(() => {
    mocks.collab.session = { kind: 'interview', interviewRuntime: { timer: lateTimer } };
    mocks.studioSession.questions = [
      { id: 'q1', prompt: 'Big-O of lookup?', category: 'algorithms', asked: false },
    ];
  });

  it('reminds late in the session and resets its dismissal for the next room', () => {
    const view = render(<SessionHealthStrip always />);
    expect(screen.getByTestId('studio-coverage-nudge').textContent).toContain(
      'algorithms not covered yet',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss coverage reminder' }));
    expect(screen.queryByTestId('studio-coverage-nudge')).toBeNull();

    // A new room is a new session — the nudge is live again.
    mocks.collab.room = 'BBBB';
    view.rerender(<SessionHealthStrip always />);
    expect(screen.getByTestId('studio-coverage-nudge')).toBeTruthy();
  });

  it('appears when a running clock crosses 70% without a per-tick re-render', () => {
    vi.useFakeTimers();
    const now = Date.now();
    // 100s session, 40s left: the 70% mark (30s left) is 10s away.
    mocks.collab.session = {
      kind: 'interview',
      interviewRuntime: {
        timer: { durationMs: 100_000, running: true, endsAt: now + 40_000, remainingMs: null },
      },
    };
    render(<SessionHealthStrip always />);
    expect(screen.queryByTestId('studio-coverage-nudge')).toBeNull();

    act(() => {
      vi.advanceTimersByTime(9_000);
    });
    expect(screen.queryByTestId('studio-coverage-nudge')).toBeNull();

    act(() => {
      vi.advanceTimersByTime(1_100);
    });
    expect(screen.getByTestId('studio-coverage-nudge')).toBeTruthy();
  });
});
