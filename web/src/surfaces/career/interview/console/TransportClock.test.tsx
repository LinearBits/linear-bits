/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import type { TimerState } from '@/lib/session';
import { __resetSoloTimerForTests, getSoloTimer } from './soloTimerStore';
import { TransportClock } from './TransportClock';

const mocks = vi.hoisted(() => {
  const collab = {
    isCollaborating: false,
    isHost: false,
    room: null as string | null,
    self: null as { id: string; name: string; role: string } | null,
    players: [] as Array<{ id: string; name: string; role: string }>,
    session: { kind: 'solo' } as Record<string, unknown>,
    startTimer: vi.fn(),
    pauseTimer: vi.fn(),
    resumeTimer: vi.fn(),
    resetTimer: vi.fn(),
  };
  return {
    collab,
    launchConfig: null as { durationMinutes: number } | null,
    launchRoom: null as string | null,
    prepDurationMinutes: 45,
    record: vi.fn(),
    toggle: vi.fn(),
  };
});

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => mocks.collab,
}));

vi.mock('./studioStore', () => ({
  useStudioStore: () => ({ launchConfig: mocks.launchConfig, launchRoom: mocks.launchRoom }),
  useStudioField: (key: string) =>
    key === 'launchConfig'
      ? mocks.launchConfig
      : key === 'launchRoom'
        ? mocks.launchRoom
        : undefined,
  useStudioLaunchDurationMinutes: () =>
    mocks.launchConfig ? mocks.launchConfig.durationMinutes : null,
}));

vi.mock('@/store/interview/prepDraftStore', () => ({
  usePrepConfigField: (key: string) =>
    key === 'durationMinutes' ? mocks.prepDurationMinutes : undefined,
}));

vi.mock('../interviewControls', () => ({
  DEFAULT_TIMER_MS: 45 * 60_000,
  toggleSessionTimer: (...args: unknown[]) => mocks.toggle(...args),
}));

vi.mock('./sessionTimeline', () => ({ recordEvent: mocks.record }));

const armedTimer = (minutes: number): TimerState => ({
  durationMs: minutes * 60_000,
  running: false,
  endsAt: null,
  remainingMs: minutes * 60_000,
});

const host = { id: 'h1', name: 'Host', role: 'host' };
const guest = { id: 'g1', name: 'Ada', role: 'guest' };

function goLive(roomCode: string, timer: TimerState) {
  mocks.collab.isCollaborating = true;
  mocks.collab.isHost = true;
  mocks.collab.room = roomCode;
  mocks.collab.self = host;
  mocks.collab.players = [host];
  mocks.collab.session = { kind: 'interview', interviewRuntime: { timer } };
}

let runtime: AppRuntime;
const wrap = (ui: React.ReactElement) => <RuntimeProvider runtime={runtime}>{ui}</RuntimeProvider>;

beforeEach(() => {
  runtime = createTestRuntime();
  window.sessionStorage.clear();
  __resetSoloTimerForTests(runtime);
  mocks.collab.isCollaborating = false;
  mocks.collab.isHost = false;
  mocks.collab.room = null;
  mocks.collab.self = null;
  mocks.collab.players = [];
  mocks.collab.session = { kind: 'solo' };
  mocks.collab.resumeTimer.mockReset();
  mocks.launchConfig = null;
  mocks.launchRoom = null;
  mocks.prepDurationMinutes = 45;
  mocks.record.mockReset();
});

describe('TransportClock prep rehearsal duration', () => {
  it('reads the configured duration from the prep draft', () => {
    mocks.prepDurationMinutes = 60;
    render(wrap(<TransportClock />));
    expect(screen.getByTestId('studio-transport-clock').textContent).toContain('60:00/ 60:00');
  });

  it('falls back to the default only when the draft has no usable duration', () => {
    mocks.prepDurationMinutes = 0;
    render(wrap(<TransportClock />));
    expect(screen.getByTestId('studio-transport-clock').textContent).toContain('45:00/ 45:00');
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('TransportClock solo countdown', () => {
  it('drives the shared solo store so pacing surfaces can read it', () => {
    vi.useFakeTimers();
    mocks.prepDurationMinutes = 1;
    render(wrap(<TransportClock />));
    expect(getSoloTimer(runtime)).toMatchObject({
      durationMs: 60_000,
      running: false,
      expired: false,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Start the interview clock' }));
    expect(getSoloTimer(runtime).running).toBe(true);
    expect(getSoloTimer(runtime).endsAt).toBe(Date.now() + 60_000);

    fireEvent.click(screen.getByRole('button', { name: 'Pause the interview clock' }));
    expect(getSoloTimer(runtime).running).toBe(false);
    expect(mocks.record).toHaveBeenCalledWith('session', 'Timer paused', undefined, runtime);
  });

  it('keeps the time-up pulse at 0:00 after the countdown stops itself, until reset', () => {
    vi.useFakeTimers();
    mocks.prepDurationMinutes = 1;
    render(wrap(<TransportClock />));
    fireEvent.click(screen.getByRole('button', { name: 'Start the interview clock' }));

    act(() => {
      vi.advanceTimersByTime(60_001);
    });
    expect(getSoloTimer(runtime)).toMatchObject({
      running: false,
      remainingMs: 0,
      expired: true,
    });
    expect(mocks.record).toHaveBeenCalledWith('session', 'Time up', undefined, runtime);
    const face = screen
      .getByTestId('studio-transport-clock')
      .querySelector('.interview-transport__time')!;
    expect(face.textContent).toBe('0:00');
    expect(face.className).toContain('text-bad');

    fireEvent.click(screen.getByRole('button', { name: 'Reset timer' }));
    expect(getSoloTimer(runtime)).toMatchObject({
      running: false,
      remainingMs: 60_000,
      expired: false,
    });
    expect(face.className).not.toContain('text-bad');
  });

  it('goes idle once the last transport clock unmounts', () => {
    mocks.prepDurationMinutes = 1;
    const view = render(wrap(<TransportClock />));
    expect(getSoloTimer(runtime).durationMs).toBe(60_000);
    view.unmount();
    expect(getSoloTimer(runtime).durationMs).toBe(0);
  });
});

describe('TransportClock lobby', () => {
  it('shows the waiting face while the armed clock has no candidate', () => {
    goLive('AAAA', armedTimer(60));
    render(wrap(<TransportClock />));
    expect(screen.getByTestId('studio-clock-waiting').textContent).toContain(
      'Waiting for candidate…',
    );
    expect(mocks.collab.resumeTimer).not.toHaveBeenCalled();
  });

  it('starts the armed clock once when the first candidate joins', () => {
    goLive('BBBB', armedTimer(60));
    const view = render(wrap(<TransportClock />));
    expect(mocks.collab.resumeTimer).not.toHaveBeenCalled();

    mocks.collab.players = [host, guest];
    view.rerender(wrap(<TransportClock />));
    expect(mocks.collab.resumeTimer).toHaveBeenCalledTimes(1);
    expect(mocks.record).toHaveBeenCalledWith(
      'session',
      'Clock started — candidate joined',
      undefined,
      runtime,
    );
    expect(screen.queryByTestId('studio-clock-waiting')).toBeNull();

    // Re-render (e.g. presence churn) never restarts the clock.
    mocks.collab.players = [host, { ...guest }];
    view.rerender(wrap(<TransportClock />));
    expect(mocks.collab.resumeTimer).toHaveBeenCalledTimes(1);
  });

  it('leaves a reset clock alone once a candidate has already joined', () => {
    goLive('CCCC', armedTimer(60));
    mocks.collab.players = [host, guest];
    const view = render(wrap(<TransportClock />));
    expect(mocks.collab.resumeTimer).toHaveBeenCalledTimes(1);

    // Host resets mid-interview — timer back to armed with the candidate seated.
    mocks.collab.session = { kind: 'interview', interviewRuntime: { timer: armedTimer(60) } };
    view.rerender(wrap(<TransportClock />));
    expect(mocks.collab.resumeTimer).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('studio-clock-waiting')).toBeNull();
  });

  it('never auto-starts for guests', () => {
    goLive('DDDD', armedTimer(60));
    mocks.collab.isHost = false;
    mocks.collab.self = guest;
    mocks.collab.players = [host, guest];
    render(wrap(<TransportClock />));
    expect(mocks.collab.resumeTimer).not.toHaveBeenCalled();
    expect(screen.queryByTestId('studio-clock-waiting')).toBeNull();
  });
});

describe('TransportClock live countdown at 0:00', () => {
  const runningTimer = (ms: number): TimerState => ({
    durationMs: 60_000,
    running: true,
    endsAt: Date.now() + ms,
    remainingMs: ms,
  });
  const timeUps = () => mocks.record.mock.calls.filter(([, label]) => label === 'Time up');

  it('records one "Time up" beat on the host and keeps the room clock running', () => {
    vi.useFakeTimers();
    goLive('EEEE', runningTimer(1_000));
    mocks.collab.players = [host, guest];
    const view = render(
      wrap(
        <>
          <TransportClock />
          <TransportClock compact />
        </>,
      ),
    );
    act(() => {
      vi.advanceTimersByTime(1_001);
    });
    expect(timeUps()).toHaveLength(1);
    expect(mocks.collab.pauseTimer).not.toHaveBeenCalled();
    view.rerender(wrap(<TransportClock />));
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(timeUps()).toHaveLength(1);
  });

  it('never records it for a guest, nor for a countdown that ran out before mounting', () => {
    vi.useFakeTimers();
    goLive('FFFF', runningTimer(1_000));
    mocks.collab.isHost = false;
    mocks.collab.self = guest;
    mocks.collab.players = [host, guest];
    const view = render(<TransportClock />);
    act(() => {
      vi.advanceTimersByTime(1_001);
    });
    view.unmount();
    goLive('GGGG', runningTimer(-1_000));
    mocks.collab.players = [host, guest];
    render(<TransportClock />);
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(timeUps()).toHaveLength(0);
  });
});

describe('TransportClock reset', () => {
  it('asks before resetting a shared clock that has started, not one still armed', () => {
    goLive('EEEE', {
      durationMs: 60_000,
      running: true,
      endsAt: Date.now() + 30_000,
      remainingMs: 30_000,
    });
    mocks.collab.resetTimer.mockReset();
    const view = render(<TransportClock />);
    fireEvent.click(screen.getByRole('button', { name: 'Reset timer' }));
    expect(mocks.collab.resetTimer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Confirm reset/ }));
    expect(mocks.collab.resetTimer).toHaveBeenCalledTimes(1);
    view.unmount();

    goLive('FFFF', armedTimer(60));
    render(<TransportClock />);
    fireEvent.click(screen.getByRole('button', { name: 'Reset timer' }));
    expect(mocks.collab.resetTimer).toHaveBeenCalledTimes(2);
  });
});
