/**
 * Top-centre transport for the ideas-board flow runner (Strudel Flow's
 * toolbar, adapted to an interview agenda): play/pause, the card on stage with
 * its countdown ring, prev/next, pace, run-from-selected, stage timer sync.
 * Also loads `idea-board-run.css`, which styles the cards' `data-run` states.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  ListStartIcon,
  MinusIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  SkipBackIcon,
  SkipForwardIcon,
  SquareIcon,
  TimerIcon,
  XIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { TIMER_STAGE_LIMIT, timerChangeRefusal } from './boardToolkitBridge';
import { RUN_PACE_MAX, RUN_PACE_MIN } from './ideaBoardRun';
import type { IdeaBoardRun } from './useIdeaBoardRun';
import './idea-board-run.css';
import { memoWithLatestHandlers } from './memoWithLatestHandlers';

interface IdeaBoardRunBarProps {
  /** `ReturnType<typeof useIdeaBoardRun>`. */
  run: IdeaBoardRun;
  titleOf: (id: string) => string;
  canEdit: boolean;
  onReveal: (id: string) => void;
  selectedId: string | null;
}

const RING_RADIUS = 10;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
const NOTICE_MS = 3200;

/** `mm:ss`, rounding up so a step never shows 00:00 while it still runs. */
function formatRunClock(ms: number): string {
  const safeMs = Math.max(0, ms);
  const total = Math.ceil(safeMs / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function formatRunMinutes(ms: number): string {
  const safeMs = Math.max(0, ms);
  const minutes = Math.round(safeMs / 60_000);
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)} h ${rest} min` : `${minutes / 60} h`;
}

function ProgressRing({ value }: { value: number }) {
  return (
    <svg className="idea-run-bar__ring" viewBox="0 0 24 24" aria-hidden="true">
      <circle className="idea-run-bar__ring-track" cx="12" cy="12" r={RING_RADIUS} />
      <circle
        className="idea-run-bar__ring-value"
        cx="12"
        cy="12"
        r={RING_RADIUS}
        transform="rotate(-90 12 12)"
        strokeDasharray={RING_LENGTH}
        strokeDashoffset={RING_LENGTH * (1 - Math.min(1, Math.max(0, value)))}
      />
    </svg>
  );
}

function BarButton({
  label,
  hint,
  onClick,
  disabled,
  children,
  tone,
}: {
  label: string;
  hint?: string | undefined;
  onClick: () => void;
  disabled?: boolean | undefined;
  children: ReactNode;
  tone?: 'play' | undefined;
}) {
  return (
    <Tooltip label={hint ?? label} side="bottom">
      <button
        tabIndex={disabled ? -1 : 0}
        type="button"
        className={`idea-run-bar__btn${tone ? ` idea-run-bar__btn--${tone}` : ''}`}
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
      >
        {children}
      </button>
    </Tooltip>
  );
}

/**
 * The bar's own 4 Hz clock while running, so the board itself only re-renders
 * when a step changes.
 */
function useLiveStep(run: IdeaBoardRun): { progress: number; remainingMs: number } {
  const running = run.status === 'running';
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const tick = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setNow(Date.now());
    };
    const onVisibility = () => {
      if (!document.hidden) setNow(Date.now());
    };
    const timer = window.setInterval(tick, LIVE_TICK_MS);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [running, run.measuredAt]);
  if (!run.stepMs) return { progress: 0, remainingMs: 0 };
  const elapsed = Math.min(
    run.stepMs,
    run.stepElapsedMs + (running ? Math.max(0, now - run.measuredAt) : 0),
  );
  return { progress: elapsed / run.stepMs, remainingMs: Math.max(0, run.stepMs - elapsed) };
}

const LIVE_TICK_MS = 250;

function IdeaBoardRunBarView({
  run,
  titleOf,
  canEdit,
  onReveal,
  selectedId,
}: IdeaBoardRunBarProps) {
  const runtime = useAppRuntime();
  const clock = useLiveStep(run);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const { status, index, activeId } = run;
  const live = status === 'running' || status === 'paused';
  // Count and membership only: reading `run.order` while idle would sort the
  // whole board's flow on every surface render.
  const count = run.size;
  const canRunFromSelected =
    canEdit && !!selectedId && selectedId !== activeId && run.inOrder(selectedId);
  const activeTitle = activeId ? titleOf(activeId) || 'Untitled card' : '';

  const syncButton = canEdit ? (
    <BarButton
      label="Sync to stage timer"
      hint="Sync to stage timer — one stage per card"
      onClick={() => {
        // In a live session only the facilitator changes the timer: say so
        // rather than report a change the room drops.
        const refusal = timerChangeRefusal(runtime);
        if (refusal) {
          setNotice(refusal);
          return;
        }
        const sent = run.syncToTimer();
        setNotice(
          sent
            ? `Timer set to ${Math.min(count, TIMER_STAGE_LIMIT)} ${count === 1 ? 'stage' : 'stages'}${count > TIMER_STAGE_LIMIT ? ` (first ${TIMER_STAGE_LIMIT} of ${count})` : ''}`
            : 'The stage timer is not available on this board',
        );
      }}
      disabled={!count}
    >
      <TimerIcon size={15} aria-hidden="true" />
    </BarButton>
  ) : null;
  const runFromSelected = canRunFromSelected ? (
    <BarButton
      label="Run from selected card"
      onClick={() => {
        if (selectedId) run.start(selectedId);
      }}
    >
      <ListStartIcon size={15} aria-hidden="true" />
    </BarButton>
  ) : null;
  const noticeChip = notice ? (
    <span className="idea-run-bar__notice" role="status">
      {notice}
    </span>
  ) : null;

  if (status === 'idle') {
    if (!canEdit || !count) return null;
    return (
      <div className="idea-run-bar" role="toolbar" aria-label="Board run" data-status="idle">
        <BarButton
          label="Play the board"
          hint="Play the board — walk the cards in flow order"
          onClick={() => run.start()}
          tone="play"
        >
          <PlayIcon size={15} aria-hidden="true" />
        </BarButton>
        <span className="idea-run-bar__summary">
          {count} {count === 1 ? 'card' : 'cards'} · {formatRunMinutes(run.planMs)}
        </span>
        {runFromSelected}
        {syncButton}
        {noticeChip}
      </div>
    );
  }

  if (status === 'finished') {
    return (
      <div className="idea-run-bar" role="toolbar" aria-label="Board run" data-status="finished">
        {canEdit ? (
          <BarButton
            label="Play the board"
            hint="Play again"
            onClick={() => run.start()}
            tone="play"
          >
            <PlayIcon size={15} aria-hidden="true" />
          </BarButton>
        ) : null}
        <span className="idea-run-bar__summary" role="status">
          Run finished · {count} {count === 1 ? 'card' : 'cards'}
        </span>
        {canEdit ? (
          <>
            <BarButton label="Back to the last card" onClick={run.prev}>
              <SkipBackIcon size={15} aria-hidden="true" />
            </BarButton>
            {runFromSelected}
            <BarButton label="Clear the run" onClick={run.stop}>
              <XIcon size={15} aria-hidden="true" />
            </BarButton>
          </>
        ) : null}
        {noticeChip}
      </div>
    );
  }

  const running = status === 'running';
  return (
    <div
      className="idea-run-bar"
      role="toolbar"
      aria-label="Board run"
      data-status={status}
      data-live={live || undefined}
    >
      {canEdit ? (
        <BarButton
          label={running ? 'Pause' : 'Play the board'}
          hint={running ? 'Pause' : 'Resume'}
          onClick={run.toggle}
          tone="play"
        >
          {running ? (
            <PauseIcon size={15} aria-hidden="true" />
          ) : (
            <PlayIcon size={15} aria-hidden="true" />
          )}
        </BarButton>
      ) : null}
      <button
        tabIndex={!activeId ? -1 : 0}
        type="button"
        className="idea-run-bar__current"
        aria-label={`Show ${activeTitle} on the board`}
        disabled={!activeId}
        onClick={() => {
          if (activeId) onReveal(activeId);
        }}
      >
        <ProgressRing value={clock.progress} />
        <span className="idea-run-bar__title">{activeTitle}</span>
        <span className="idea-run-bar__time">
          {running ? null : <span className="idea-run-bar__paused">Paused · </span>}
          {formatRunClock(clock.remainingMs)}
        </span>
      </button>
      <span className="idea-run-bar__step" aria-label={`Card ${index + 1} of ${count}`}>
        {index + 1}/{count}
      </span>
      {canEdit ? (
        <>
          <BarButton label="Previous card" onClick={run.prev}>
            <SkipBackIcon size={15} aria-hidden="true" />
          </BarButton>
          <BarButton label="Next card" onClick={run.next}>
            <SkipForwardIcon size={15} aria-hidden="true" />
          </BarButton>
          <span className="idea-run-bar__sep" aria-hidden="true" />
          <div className="idea-run-bar__pace" role="group" aria-label="Pace">
            <BarButton
              label="Fewer minutes per card"
              onClick={() => run.setPace(run.paceMinutes - 1)}
              disabled={run.paceMinutes <= RUN_PACE_MIN}
            >
              <MinusIcon size={13} aria-hidden="true" />
            </BarButton>
            <span className="idea-run-bar__pace-value">{run.paceMinutes} min/card</span>
            <BarButton
              label="More minutes per card"
              onClick={() => run.setPace(run.paceMinutes + 1)}
              disabled={run.paceMinutes >= RUN_PACE_MAX}
            >
              <PlusIcon size={13} aria-hidden="true" />
            </BarButton>
          </div>
          {runFromSelected}
          {syncButton}
          <BarButton label="Stop the run" onClick={run.stop}>
            <SquareIcon size={13} aria-hidden="true" />
          </BarButton>
        </>
      ) : null}
      <span className="sr-only" aria-live="polite">
        {activeId ? `Now on ${activeTitle}, card ${index + 1} of ${count}` : ''}
      </span>
      {noticeChip}
    </div>
  );
}

/** Memoised: the surface re-renders on every pan frame; this redraws only when what it shows changes. */
export const IdeaBoardRunBar = memoWithLatestHandlers(IdeaBoardRunBarView);
