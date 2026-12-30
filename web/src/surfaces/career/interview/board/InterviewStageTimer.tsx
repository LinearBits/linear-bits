/**
 * Shared stage timer. The facilitator drives the schedule; everyone in the
 * session sees the same countdown (wall-clock `endsAt`, host-side tick).
 */
import { safeLocal } from '@/lib/persistence/safeStorage';
import { useEffect, useRef, useState } from 'react';
import { createRuntimeToken } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  AlertCircleIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  CheckCircle2Icon,
  ClockIcon,
  FastForwardIcon,
  ListChecksIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  RewindIcon,
  RotateCcwIcon,
  Trash2Icon,
  Volume2Icon,
  VolumeXIcon,
} from 'lucide-react';
import { formatClock, newId } from '../toolkit/shared';
import {
  TIMER_TOOL,
  MAX_STAGES,
  MAX_MINUTES,
  elapsedMs,
  remainingMs,
  stageTotalMs,
  totalSessionMinutes,
  type TimerState,
} from '../toolkit/timer/timerLogic';
import { useToolEmbedded, useToolVisible } from '../toolkit/toolEmbedding';
import { useToolkitTool } from '../toolkit/toolkitStore';
import { useNow } from '../toolkit/useNow';
import { Btn, DraftInput, RoomStrip } from '../toolkit/ui';
import { PinToRailButton } from './PinToRailButton';
import { TimerTemplatePicker } from '../toolkit/timer/TimerTemplatePicker';
import { cn } from '@/lib/utils/cn';
import { isImeComposing } from '@/lib/utils/keyboard';
import { rovingKeyDown } from '@/lib/utils/rovingFocus';

const SOUND_KEY = 'linear-pad:stage-timer-sound';

/** Two-note chime (D5 → A5) on stage transitions; independent of the poker sound preference. */
function playStageChime(final: boolean): void {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return;
  try {
    const ctx = new (
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    )();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.15);
    if (final) osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.3);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (final ? 0.6 : 0.4));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (final ? 0.65 : 0.45));
    window.setTimeout(() => void ctx.close(), 800);
  } catch {
    // audio is unavailable in sandboxed or test environments
  }
}

/**
 * The timer can be on screen twice at once (the rail's panel and the Tools
 * view, or the retro dock): every copy sees the same stage change, and only
 * the first one chimes for it.
 */
const LAST_CHIME_TOKEN = createRuntimeToken<{ key: string }>('career/stage-timer-last-chime');
function chimeOnce(store: { key: string }, key: string, final: boolean): void {
  if (key === store.key) return;
  store.key = key;
  playStageChime(final);
}
function readSoundPref(): boolean {
  const stored = safeLocal.getItem(SOUND_KEY);
  return stored !== 'false';
}

/**
 * The clock face: digits, progress and minutes used. It owns the ticking, so
 * the stage list, controls and log below stay put while the clock runs.
 */
function TimerFace({ state, visible }: { state: TimerState; visible: boolean }) {
  // The tab's shared half-second tick (the rail's clock and the transport use
  // it too), and none while this copy is out of sight.
  const now = useNow(state.running && visible, 500);
  const currentStage = state.stages[state.idx] ?? state.stages[0]!;
  const left = remainingMs(state, now);
  const total = stageTotalMs(currentStage);
  const elapsed = elapsedMs(state, now);
  const progressPercent =
    total > 0 ? Math.max(0, Math.min(100, Math.round(((total - left) / total) * 100))) : 0;
  const warning = state.running && left > 0 && left <= 60_000;
  const urgent = state.running && left > 0 && left <= 15_000;
  const overtime =
    state.finished ||
    (left === 0 && !state.running && state.idx === state.stages.length - 1 && elapsed > 0);
  const remainingSchedule = state.stages
    .slice(state.idx + 1)
    .reduce((sum, stage) => sum + stageTotalMs(stage), left);
  return (
    <>
      <div
        className={`interview-stage-timer__digits tk-timer-digits ${overtime ? 'is-overtime' : warning ? 'is-warning' : ''}`}
        // A timer region is not read out every second (a polite live
        // region was); readers ask for the time when they want it.
        role="timer"
        aria-label={`${currentStage.name}: ${formatClock(left)} ${overtime ? 'over' : 'left'}`}
      >
        {formatClock(left)}
      </div>

      <div
        className="interview-stage-timer__progress-bar-bg h-2 w-full overflow-hidden rounded-full border border-edge bg-panel2"
        role="progressbar"
        aria-label={`${currentStage.name} time used`}
        aria-valuenow={progressPercent}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={cn(
            'interview-stage-timer__progress-bar-fill h-full transition-all duration-300',
            overtime || urgent ? 'bg-bad' : warning ? 'bg-amber-500' : 'bg-accent',
          )}
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <p className="tk-note" style={{ alignSelf: 'center' }}>
        {state.finished
          ? 'Schedule complete — nice pacing.'
          : `${formatClock(remainingSchedule)} left in schedule · ${state.running ? 'running' : 'paused'}`}
      </p>
    </>
  );
}

/** Focusable controls Space already activates. */
const SPACE_ACTIVATED =
  'button, a[href], summary, [role="button"], [role="link"], [role="menuitem"], [role="checkbox"], [role="switch"], [role="tab"], [role="option"], [role="radio"]';

export function InterviewStageTimer() {
  const { state, dispatch, room } = useToolkitTool(TIMER_TOOL);
  const embedded = useToolEmbedded();
  const visible = useToolVisible();
  const canControl = room.isHost;
  const [soundEnabled, setSoundEnabled] = useState(readSoundPref);
  const [editing, setEditing] = useState(false);
  const [newStageName, setNewStageName] = useState('');
  const [newStageMinutes, setNewStageMinutes] = useState('10');

  const currentStage = state.stages[state.idx] ?? state.stages[0]!;
  const nextStage = state.stages[state.idx + 1];

  const runtime = useAppRuntime();
  // Chime on stage changes (every client, local preference).
  const prevIdx = useRef(state.idx);
  const prevFinished = useRef(state.finished);
  useEffect(() => {
    const changed = prevIdx.current !== state.idx || (!prevFinished.current && state.finished);
    prevIdx.current = state.idx;
    prevFinished.current = state.finished;
    if (changed && soundEnabled) {
      const store = runtime.get(LAST_CHIME_TOKEN, () => ({ key: '' }));
      chimeOnce(
        store,
        `${state.idx}:${state.finished}:${state.stageStartedAt ?? ''}`,
        state.finished,
      );
    }
  }, [runtime, state.idx, state.finished, state.stageStartedAt, soundEnabled]);

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    safeLocal.setItem(SOUND_KEY, next ? 'true' : 'false');
  };

  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!canControl || !visible || editing || state.finished) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      // Space and +/− belong to the board (pan, zoom) unless the timer is the
      // thing on screen: skip keys another layer used, a hidden timer (a
      // background view or tab), and focus on the board itself.
      const root = rootRef.current;
      if (e.defaultPrevented || !root || root.getClientRects().length === 0) return;
      if (target instanceof Element && target.closest('.idea-board') && !root.contains(target))
        return;
      if (e.code === 'Space' && !e.repeat) {
        // Space presses whatever control has focus (the timer's own buttons
        // included); taking it here ran the timer instead of that control.
        if (target instanceof Element && target.closest(SPACE_ACTIVATED)) return;
        e.preventDefault();
        dispatch({ type: state.running ? 'pause' : 'start' });
      } else if ((e.key === '+' || e.key === '=') && !e.repeat) {
        e.preventDefault();
        dispatch({ type: 'addMinutes', minutes: 5 });
      } else if (e.key === '-' && !e.repeat) {
        e.preventDefault();
        dispatch({ type: 'addMinutes', minutes: -1 });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canControl, state.running, state.finished, dispatch, visible, editing]);

  const minutes = Number(newStageMinutes);
  const validMinutes = Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_MINUTES;
  const atLimit = state.stages.length >= MAX_STAGES;

  const addStage = () => {
    if (!newStageName.trim() || !validMinutes || atLimit) return;
    dispatch({ type: 'addStage', id: newId(), name: newStageName.trim(), minutes });
    setNewStageName('');
    setNewStageMinutes('10');
  };

  return (
    <div ref={rootRef} className="interview-stage-timer" role="region" aria-label="Stage timer">
      <header className="interview-stage-timer__header" data-embedded={embedded || undefined}>
        {embedded ? null : (
          <div className="interview-stage-timer__title-group">
            <div className="interview-stage-timer__badge">
              <ClockIcon size={14} /> Stage timer
            </div>
            <h3>Structured technical interview runbook</h3>
            <p>
              Guide pacing through each phase of the interview ({totalSessionMinutes(state)} min
              total{room.live ? ' · synced to everyone in the session' : ''})
            </p>
          </div>
        )}
        <div className="tk-actions">
          <PinToRailButton tool="timer" />
          {canControl ? (
            <>
              <TimerTemplatePicker state={state} dispatch={dispatch} />
              <Btn aria-pressed={editing} onClick={() => setEditing((value) => !value)}>
                <PencilIcon size={14} /> {editing ? 'Done editing' : 'Edit stages'}
              </Btn>
            </>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            className="interview-stage-timer__sound-btn"
            onClick={toggleSound}
            aria-label={
              soundEnabled ? 'Mute stage transition sound' : 'Enable stage transition sound'
            }
            title={soundEnabled ? 'Sound alerts on' : 'Sound alerts muted'}
          >
            {soundEnabled ? <Volume2Icon size={16} /> : <VolumeXIcon size={16} />}
          </button>
        </div>
      </header>

      <RoomStrip room={room} hint="Solo — go live and the whole panel follows this clock." />

      <div className="interview-stage-timer__columns">
        <div className="interview-stage-timer__display-card">
          <div className="interview-stage-timer__stage-indicator">
            <span>
              Stage {state.idx + 1} of {state.stages.length}
              {state.finished ? ' · Finished' : ''}
            </span>
            <h4>{currentStage.name}</h4>
            {currentStage.description ? (
              <p className="interview-stage-timer__stage-desc">{currentStage.description}</p>
            ) : null}
          </div>

          <TimerFace state={state} visible={visible} />
          {nextStage && !state.finished ? (
            <p className="tk-note text-center">
              Next: {nextStage.name} · {nextStage.minutes} min
            </p>
          ) : null}

          {canControl ? (
            <div className="interview-stage-timer__controls">
              <button
                tabIndex={state.finished && !state.running ? -1 : 0}
                type="button"
                className={`interview-stage-timer__primary-btn ${state.running ? 'is-running' : ''}`}
                onClick={() => dispatch({ type: state.running ? 'pause' : 'start' })}
                aria-label={state.running ? 'Pause timer' : 'Start timer'}
                disabled={state.finished && !state.running}
              >
                {state.running ? <PauseIcon size={18} /> : <PlayIcon size={18} />}
                <span>{state.running ? 'Pause' : 'Start Stage'}</span>
              </button>

              <button
                tabIndex={0}
                type="button"
                className="interview-stage-timer__action-btn"
                onClick={() => dispatch({ type: 'reset' })}
                aria-label="Reset current stage timer"
                title="Reset stage"
              >
                <RotateCcwIcon size={16} />
                <span>Reset</span>
              </button>

              <button
                tabIndex={0}
                type="button"
                className="interview-stage-timer__action-btn"
                onClick={() => dispatch({ type: 'prev' })}
                disabled={state.idx === 0}
                aria-label="Back to previous stage"
                title="Previous stage"
              >
                <RewindIcon size={16} />
                <span>Previous</span>
              </button>

              <button
                tabIndex={state.finished ? -1 : 0}
                type="button"
                className="interview-stage-timer__action-btn"
                onClick={() => dispatch({ type: 'next' })}
                disabled={state.finished}
                aria-label="Advance to next stage"
                title="Skip to next stage"
              >
                <FastForwardIcon size={16} />
                <span>Next Stage</span>
              </button>

              <div className="interview-stage-timer__quick-add flex items-center gap-1.5">
                <button
                  tabIndex={0}
                  type="button"
                  className="interview-stage-timer__pill-btn rounded-full border border-edge bg-panel2 px-2.5 py-1 font-mono text-xs font-semibold text-ink2 shadow-theme-xs transition-all active:scale-95 hover:bg-panel hover:text-ink"
                  onClick={() => dispatch({ type: 'addMinutes', minutes: -1 })}
                  aria-label="Remove 1 minute"
                >
                  −1m
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  className="interview-stage-timer__pill-btn rounded-full border border-edge bg-panel2 px-2.5 py-1 font-mono text-xs font-semibold text-ink2 shadow-theme-xs transition-all active:scale-95 hover:bg-panel hover:text-ink"
                  onClick={() => dispatch({ type: 'addMinutes', minutes: 1 })}
                  aria-label="Add 1 minute"
                >
                  +1m
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  className="interview-stage-timer__pill-btn rounded-full border border-edge bg-panel2 px-2.5 py-1 font-mono text-xs font-semibold text-ink2 shadow-theme-xs transition-all active:scale-95 hover:bg-panel hover:text-ink"
                  onClick={() => dispatch({ type: 'addMinutes', minutes: 5 })}
                  aria-label="Add 5 minutes"
                >
                  +5m
                </button>
              </div>
              {state.finished || state.log.length > 0 ? (
                <Btn variant="ghost" size="sm" onClick={() => dispatch({ type: 'restartSession' })}>
                  <ListChecksIcon size={14} /> Restart schedule
                </Btn>
              ) : null}
            </div>
          ) : (
            <p className="tk-note">The facilitator controls the clock — you are following along.</p>
          )}
        </div>

        <div className="interview-stage-timer__timeline">
          <h4 className="interview-stage-timer__timeline-title">Interview Stages & Runbook</h4>
          {editing && canControl ? (
            <div className="tk-stage-editor">
              {state.stages.map((stage, index) => (
                <div key={stage.id} className="tk-stage-editor__row">
                  <DraftInput
                    className="tk-input is-sm"
                    aria-label={`Stage ${index + 1} name`}
                    value={stage.name}
                    onCommit={(name) => dispatch({ type: 'updateStage', id: stage.id, name })}
                  />
                  <DraftInput
                    className="tk-input is-sm is-number"
                    type="number"
                    min={1}
                    max={180}
                    aria-label={`Stage ${index + 1} minutes`}
                    value={stage.minutes}
                    onCommit={(text) => {
                      if (text.trim())
                        dispatch({ type: 'updateStage', id: stage.id, minutes: Number(text) });
                    }}
                  />
                  <span className="tk-row" style={{ gap: 2 }}>
                    <Btn
                      size="sm"
                      className="is-icon"
                      aria-label="Move stage up"
                      disabled={index === 0}
                      onClick={() => dispatch({ type: 'moveStage', id: stage.id, direction: 'up' })}
                    >
                      <ArrowUpIcon size={13} />
                    </Btn>
                    <Btn
                      size="sm"
                      className="is-icon"
                      aria-label="Move stage down"
                      disabled={index === state.stages.length - 1}
                      onClick={() =>
                        dispatch({ type: 'moveStage', id: stage.id, direction: 'down' })
                      }
                    >
                      <ArrowDownIcon size={13} />
                    </Btn>
                    <Btn
                      size="sm"
                      variant="danger"
                      className="is-icon"
                      aria-label={`Remove stage ${stage.name}`}
                      disabled={state.stages.length <= 1}
                      onClick={() => dispatch({ type: 'removeStage', id: stage.id })}
                    >
                      <Trash2Icon size={13} />
                    </Btn>
                  </span>
                </div>
              ))}
              <div className="tk-stage-editor__row">
                <input
                  className="tk-input is-sm"
                  placeholder="Test the edge cases"
                  aria-label="New stage name"
                  maxLength={60}
                  value={newStageName}
                  onChange={(event) => setNewStageName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !isImeComposing(event)) addStage();
                  }}
                />
                <input
                  className="tk-input is-sm is-number"
                  type="number"
                  min={1}
                  max={MAX_MINUTES}
                  aria-invalid={!validMinutes}
                  aria-label="New stage minutes"
                  value={newStageMinutes}
                  onChange={(event) => setNewStageMinutes(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !isImeComposing(event)) addStage();
                  }}
                />
                <Btn
                  size="sm"
                  variant="primary"
                  onClick={addStage}
                  disabled={!newStageName.trim() || !validMinutes || atLimit}
                >
                  <PlusIcon size={13} /> Add
                </Btn>
              </div>
              {atLimit || !validMinutes ? (
                <p className="tk-note" role="status">
                  {atLimit
                    ? `Maximum ${MAX_STAGES} stages.`
                    : `Enter a whole number from 1 to ${MAX_MINUTES}.`}
                </p>
              ) : null}
            </div>
          ) : (
            <div
              className="interview-stage-timer__stage-list"
              role="tablist"
              aria-label="Stages"
              aria-orientation="vertical"
              onKeyDown={(event) => rovingKeyDown(event, '[role="tab"]', { activate: false })}
            >
              {state.stages.map((stage, idx) => {
                const isDone = idx < state.idx || (state.finished && idx === state.idx);
                const isCurrent = idx === state.idx && !state.finished;
                return (
                  <button
                    tabIndex={canControl && idx === state.idx ? 0 : -1}
                    key={stage.id}
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    className={`interview-stage-timer__stage-item ${isCurrent ? 'is-current' : ''} ${isDone ? 'is-done' : ''}`}
                    onClick={() => canControl && !isCurrent && dispatch({ type: 'select', idx })}
                    disabled={!canControl}
                  >
                    <div className="interview-stage-timer__stage-item-icon">
                      {isDone ? (
                        <CheckCircle2Icon size={16} />
                      ) : isCurrent ? (
                        <ClockIcon size={16} />
                      ) : (
                        <AlertCircleIcon size={16} />
                      )}
                    </div>
                    <div className="interview-stage-timer__stage-item-info">
                      <div className="stage-name-wrap">
                        <strong>{stage.name}</strong>
                        <small>{stage.description}</small>
                      </div>
                      <span className="stage-mins-pill">{stage.minutes} min</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {state.log.length > 0 ? (
            <div className="tk-card is-soft" style={{ marginTop: 12 }}>
              <h4>Planned vs actual</h4>
              <div className="tk-timer-log">
                <span className="tk-timer-log__head">Stage</span>
                <span className="tk-timer-log__head">Planned</span>
                <span className="tk-timer-log__head">Actual</span>
                {state.log.map((entry) => {
                  const delta = entry.actualMs - entry.plannedMs;
                  const cls = delta > 60_000 ? 'is-over' : delta < -60_000 ? 'is-under' : '';
                  return (
                    <span key={entry.stageId} style={{ display: 'contents' }}>
                      <span>{entry.name}</span>
                      <span>{formatClock(entry.plannedMs)}</span>
                      <span className={cls}>{formatClock(entry.actualMs)}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
