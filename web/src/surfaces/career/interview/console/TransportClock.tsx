import { useEffect, useState } from 'react';
import { createRuntimeToken } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { PauseIcon, PlayIcon, RotateCcwIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { formatClock } from '../clockFormat';
import { DEFAULT_TIMER_MS, toggleSessionTimer } from '../interviewControls';
import { useSharedTick } from '../useSharedTick';
import {
  candidatePeers,
  hasCandidateJoinedRoom,
  isClockWaiting,
  isTimerArmed,
  markCandidateJoinedRoom,
} from './logic/lobbyClock';
import { usePrepConfigField } from '@/store/interview/prepDraftStore';
import { recordEvent } from './sessionTimeline';
import {
  configureSoloTimer,
  expireSoloTimer,
  pauseSoloTimer,
  pickTimer,
  resetSoloTimer,
  retainSoloTimer,
  startSoloTimer,
  useSoloTimer,
} from './soloTimerStore';
import { useStudioField, useStudioLaunchDurationMinutes } from './studioStore';

/** The shared countdown (its `endsAt`) whose "Time up" beat is already recorded. */
const SHARED_TIME_UP_TOKEN = createRuntimeToken<{ endsAt: number | null }>(
  'career/transport-shared-time-up',
);
/** How long a first click on Reset waits for the confirming second click. */
const RESET_CONFIRM_MS = 4000;

/** Re-render every 500ms while a countdown is live so the clock ticks. */
export function useClockTick(active: boolean) {
  useSharedTick(500, active);
}

/** Tiny leaf that owns the 500ms tick so TransportClock chrome does not re-render. */
function TransportClockFace({
  running,
  endsAt,
  remainingMs,
  durationMs,
  expired,
  compact,
  waiting,
}: {
  running: boolean;
  endsAt: number | null | undefined;
  remainingMs: number;
  durationMs: number;
  /** The countdown ran out; `running` is already false by then. */
  expired: boolean;
  compact: boolean;
  waiting: boolean;
}) {
  useClockTick(running);
  const remaining = running && endsAt != null ? Math.max(0, endsAt - Date.now()) : remainingMs;
  const duration = durationMs > 0 ? durationMs : DEFAULT_TIMER_MS;
  const displayRemaining = !running && remainingMs === 0 && durationMs === 0 ? duration : remaining;
  // `running` alone never showed the red pulse: the clock stops itself the
  // moment it hits 0:00, so the only state where it mattered was unreachable.
  const timeUp = remaining === 0 && (running || expired);

  if (waiting) {
    return (
      <div className="leading-none" data-testid="studio-clock-waiting">
        <span className={cn('font-medium text-muted-foreground', chromeText.xs)}>
          Waiting for candidate…
        </span>
        <span className={cn('ml-1 font-mono tabular-nums text-muted-foreground', chromeText.xs)}>
          {formatClock(duration)}
        </span>
      </div>
    );
  }

  return (
    <div className="font-mono tabular-nums leading-none">
      <span
        className={cn(
          'font-semibold',
          'interview-transport__time',
          // Density-aware clock size: derived from the title token so the
          // ultra/compact/spacious setting reaches the transport display.
          compact ? 'text-[length:var(--fs)]' : 'text-[length:calc(var(--fs-title)+0.25rem)]',
          timeUp ? 'animate-pulse text-bad' : 'text-ink',
        )}
      >
        {formatClock(displayRemaining)}
      </span>
      <span className={cn('ml-1 text-muted-foreground', chromeText.xs)}>
        / {formatClock(duration)}
      </span>
    </div>
  );
}

/**
 * Shared Studio transport clock — DAW-style pill used by InterviewConsoleBar
 * and InterviewHud. Live host sessions drive the SHARED countdown; solo prep
 * runs a local countdown for rehearsal.
 */
export function TransportClock({ compact = false }: { compact?: boolean }) {
  const collab = useCanvasCollab();
  const launchDurationMinutes = useStudioLaunchDurationMinutes();
  const launchRoom = useStudioField('launchRoom');
  const prepDurationMinutes = usePrepConfigField('durationMinutes');
  const live = collab.isCollaborating && collab.session.kind === 'interview';
  const launchApplies =
    launchDurationMinutes != null && (!launchRoom || launchRoom === collab.room);
  const prepDurationMs =
    Number.isFinite(prepDurationMinutes) && prepDurationMinutes > 0
      ? Math.round(prepDurationMinutes * 60_000)
      : null;
  const configuredDurationMs = launchApplies
    ? Math.max(1, launchDurationMinutes) * 60_000
    : !live && prepDurationMs != null
      ? prepDurationMs
      : DEFAULT_TIMER_MS;
  const shared = collab.session.interviewRuntime?.timer;
  const hasSharedTimer = !!shared && shared.durationMs > 0;
  const candidateCount = candidatePeers(collab.players, collab.self?.id).length;
  const room = collab.room;
  // The join latch lives in sessionStorage; read it once per room rather than
  // on every render (this pill re-renders with every collab/store change).
  const [joinLatch, setJoinLatch] = useState(() => ({
    room,
    joined: hasCandidateJoinedRoom(room),
  }));
  if (joinLatch.room !== room) {
    setJoinLatch({ room, joined: hasCandidateJoinedRoom(room) });
  }
  const waiting = isClockWaiting({
    live,
    isHost: collab.isHost,
    timer: shared,
    candidateCount,
    candidateHasJoined: joinLatch.room === room ? joinLatch.joined : hasCandidateJoinedRoom(room),
  });
  const runtime = useAppRuntime();
  const solo = useSoloTimer();
  const t = live ? pickTimer(shared, solo) : solo;
  const running = !!t.running;
  const expired = t === solo ? solo.expired : t.durationMs > 0 && !t.running && t.remainingMs === 0;
  const canControl = !live || collab.isHost;

  useEffect(() => retainSoloTimer(runtime), [runtime]);

  // Lobby handoff — the first candidate join starts the armed clock, once per
  // room (latch), so a mid-interview reset never re-triggers it.
  const isHost = collab.isHost;
  const resumeTimer = collab.resumeTimer;
  useEffect(() => {
    if (!live || !isHost || !room || candidateCount === 0) return;
    if (hasCandidateJoinedRoom(room)) return;
    markCandidateJoinedRoom(room);
    setJoinLatch({ room, joined: true });
    if (isTimerArmed(shared)) {
      resumeTimer();
      recordEvent('session', 'Clock started — candidate joined', undefined, runtime);
    }
  }, [live, isHost, room, candidateCount, shared, resumeTimer, runtime]);

  useEffect(() => {
    if (live) pauseSoloTimer(Date.now(), runtime);
  }, [live, runtime]);

  useEffect(() => {
    if (hasSharedTimer) return;
    configureSoloTimer(configuredDurationMs, runtime);
  }, [configuredDurationMs, hasSharedTimer, runtime]);

  useEffect(() => {
    if (live || !solo.running || solo.endsAt == null) return;
    const ms = solo.endsAt - Date.now();
    if (ms <= 0) {
      expireSoloTimer(runtime);
      recordEvent('session', 'Time up', undefined, runtime);
      return;
    }
    const id = window.setTimeout(() => {
      expireSoloTimer(runtime);
      recordEvent('session', 'Time up', undefined, runtime);
    }, ms);
    return () => window.clearTimeout(id);
  }, [live, runtime, solo.running, solo.endsAt]);

  // A live room's clock is not paused at 0:00 (the host may still be wrapping
  // up), but the host's timeline marks the moment it ran out, as practice does.
  const sharedRunning = live && isHost && !!shared?.running;
  const sharedEndsAt = shared?.endsAt ?? null;
  useEffect(() => {
    if (!sharedRunning || sharedEndsAt == null) return;
    const ms = sharedEndsAt - Date.now();
    // Already out when this clock mounted (a reload): that beat is not now.
    if (ms <= 0) return;
    const id = window.setTimeout(() => {
      const state = runtime.get(SHARED_TIME_UP_TOKEN, () => ({ endsAt: null }));
      if (state.endsAt === sharedEndsAt) return;
      state.endsAt = sharedEndsAt;
      recordEvent('session', 'Time up', undefined, runtime);
    }, ms);
    return () => window.clearTimeout(id);
  }, [runtime, sharedRunning, sharedEndsAt]);

  const toggle = () => {
    if (live) {
      if (!collab.isHost) return;
      const action = toggleSessionTimer(
        collab.session,
        {
          startTimer: collab.startTimer,
          pauseTimer: collab.pauseTimer,
          resumeTimer: collab.resumeTimer,
        },
        configuredDurationMs,
      );
      recordEvent(
        'session',
        action === 'paused' ? 'Timer paused' : 'Timer running',
        undefined,
        runtime,
      );
      return;
    }
    if (running) pauseSoloTimer(Date.now(), runtime);
    else startSoloTimer(Date.now(), runtime);
    recordEvent('session', running ? 'Timer paused' : 'Timer running', undefined, runtime);
  };

  // Reset sits beside Play/Pause and puts the candidate's shared countdown back
  // to full for everyone, with no undo: once it has started, a second click
  // within a few seconds confirms it.
  const [confirmReset, setConfirmReset] = useState(false);
  useEffect(() => {
    if (!confirmReset) return;
    const id = window.setTimeout(() => setConfirmReset(false), RESET_CONFIRM_MS);
    return () => window.clearTimeout(id);
  }, [confirmReset]);
  const sharedStarted =
    live &&
    !!shared &&
    shared.durationMs > 0 &&
    (shared.running || shared.remainingMs < shared.durationMs);

  const reset = () => {
    if (live) {
      if (!collab.isHost) return;
      if (sharedStarted && !confirmReset) {
        setConfirmReset(true);
        return;
      }
      setConfirmReset(false);
      collab.resetTimer();
      return;
    }
    resetSoloTimer(configuredDurationMs, runtime);
  };

  return (
    <div
      className={cn(
        'interview-transport__pill flex items-center gap-2.5 rounded-full border border-border bg-card',
        compact ? 'py-0 pl-0 pr-1.5' : 'py-0.5 pl-0.5 pr-2',
      )}
      data-testid="studio-transport-clock"
    >
      {canControl && (
        <Tooltip label={running ? 'Pause the interview clock' : 'Start the interview clock'}>
          <button
            tabIndex={0}
            type="button"
            aria-label={running ? 'Pause the interview clock' : 'Start the interview clock'}
            aria-pressed={running}
            onClick={toggle}
            className={cn(
              'grid place-items-center rounded-full transition-transform active:scale-95',
              compact ? 'h-7 w-7' : 'h-8 w-8',
              running ? 'bg-good contrast-on-good' : 'bg-primary text-primary-foreground',
            )}
          >
            {running ? (
              <PauseIcon className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
            ) : (
              <PlayIcon className={cn(compact ? 'h-3.5 w-3.5' : 'h-4 w-4', 'ml-0.5')} />
            )}
          </button>
        </Tooltip>
      )}
      <TransportClockFace
        running={running}
        endsAt={t.endsAt}
        remainingMs={t.remainingMs}
        durationMs={t.durationMs}
        expired={expired}
        compact={compact}
        waiting={waiting}
      />
      {canControl && (
        <Tooltip label={confirmReset ? 'Click again to reset for everyone' : 'Reset timer'}>
          <button
            tabIndex={0}
            type="button"
            aria-label={confirmReset ? 'Confirm reset — the shared clock restarts' : 'Reset timer'}
            onClick={reset}
            className={cn(
              'grid h-6 place-items-center rounded-full transition-colors',
              confirmReset
                ? cn('bg-badbg px-1.5 font-semibold text-bad', chromeText['2xs'])
                : 'w-6 text-muted-foreground hover:bg-muted hover:text-ink',
            )}
          >
            {confirmReset ? 'Reset?' : <RotateCcwIcon className="h-3 w-3" />}
          </button>
        </Tooltip>
      )}
    </div>
  );
}
