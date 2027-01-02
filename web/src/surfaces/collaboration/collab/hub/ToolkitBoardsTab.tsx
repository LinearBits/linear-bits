import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { ClockIcon, PauseIcon, PlayIcon, RotateCcwIcon } from 'lucide-react';
import { formatTimerCountdown, useCollabBridgeStore } from '@/store/collab';
import type { TimerState } from '@/lib/session/types';
import { useCanvasCollab } from '../canvasCollabContext';
import { SAVED_CANVASES_WIDGET } from '../SavedCanvasesWidget';

const SavedCanvasesPanel = SAVED_CANVASES_WIDGET.Body;

export function ToolkitBoardsTab({ onCloseHub }: { onCloseHub: () => void }) {
  const collab = useCanvasCollab();
  const toolkitPanelLoader = useCollabBridgeStore((s) => s.toolkitPanelLoader);
  const liveTimer = collab.session.interviewRuntime?.timer ?? null;
  const [soloTimer, setSoloTimer] = useState<TimerState | null>(null);
  const isLiveSession = collab.isCollaborating;
  const timer = isLiveSession ? liveTimer : soloTimer;

  const [now, setNow] = useState(() => Date.now());
  const [minutes, setMinutes] = useState('');
  useEffect(() => setMinutes(''), [collab.room]);
  const timerRunning = Boolean(timer?.running && timer.endsAt != null);
  useEffect(() => {
    if (!timerRunning) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const countdown = formatTimerCountdown(timer, now);
  const remaining =
    timer?.running && timer.endsAt != null
      ? Math.max(0, timer.endsAt - now)
      : Math.max(0, timer?.remainingMs ?? 0);
  const customMinutes = Number(minutes);
  const canStart = Number.isInteger(customMinutes) && customMinutes >= 1 && customMinutes <= 180;
  const canControlTimer = !isLiveSession || collab.isHost;

  const startTimerMs = (durationMs: number) => {
    if (isLiveSession) {
      collab.startTimer(durationMs);
      return;
    }
    const ts = Date.now();
    setNow(ts);
    setSoloTimer({
      durationMs,
      remainingMs: durationMs,
      running: true,
      endsAt: ts + durationMs,
    });
  };

  const togglePauseTimer = () => {
    if (!timer) return;
    if (isLiveSession) {
      if (timer.running) collab.pauseTimer();
      else collab.resumeTimer();
      return;
    }
    const ts = Date.now();
    setNow(ts);
    if (timer.running) {
      const left = timer.endsAt != null ? Math.max(0, timer.endsAt - ts) : timer.remainingMs;
      setSoloTimer({ ...timer, running: false, remainingMs: left, endsAt: null });
    } else if (timer.remainingMs > 0) {
      setSoloTimer({ ...timer, running: true, endsAt: ts + timer.remainingMs });
    }
  };

  const resetTimerControl = () => {
    if (isLiveSession) {
      collab.resetTimer();
      return;
    }
    setSoloTimer(null);
  };

  const LazyToolkit = useMemo(() => {
    if (!toolkitPanelLoader) return null;
    return lazy(async () => ({ default: (await toolkitPanelLoader()).default }));
  }, [toolkitPanelLoader]);

  return (
    <div className="flex flex-col gap-2.5">
      <div className="collab-hub__card">
        <div className="collab-hub__section-head">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-lg bg-accentbg text-accent">
              <ClockIcon size={16} aria-hidden />
            </span>
            <div>
              <h4 className="collab-hub__section-title">Session timer</h4>
              <p className="collab-hub__section-sub">
                {isLiveSession
                  ? 'Synchronized countdown across the room.'
                  : 'Local practice countdown — syncs automatically when you go live.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {countdown ? (
              <span role="status" className="text-xs font-medium text-ink2">
                {remaining === 0
                  ? 'Time is up'
                  : !timer?.running
                    ? 'Paused'
                    : remaining <= 60_000
                      ? 'Last minute'
                      : 'Running'}
              </span>
            ) : null}
            <span className="collab-hub__timer-readout" aria-live="off">
              {countdown ?? '--:--'}
            </span>
          </div>
        </div>
        {timer && timer.durationMs > 0 && countdown ? (
          <progress
            className="h-1.5 w-full accent-[var(--accent)]"
            aria-label="Time remaining"
            value={remaining}
            max={timer.durationMs}
          />
        ) : null}

        {canControlTimer ? (
          <div className="collab-hub__row border-t border-border-muted pt-3">
            {[5, 15, 30, 45].map((mins) => (
              <button
                tabIndex={0}
                key={mins}
                type="button"
                className="collab-hub__btn-ghost tabular-nums"
                onClick={() => startTimerMs(mins * 60_000)}
              >
                {mins}m
              </button>
            ))}
            {timer?.durationMs ? (
              <>
                <button
                  tabIndex={0}
                  type="button"
                  className="collab-hub__btn-primary ml-auto"
                  onClick={togglePauseTimer}
                >
                  {timer.running ? (
                    <PauseIcon size={12} aria-hidden />
                  ) : (
                    <PlayIcon size={12} aria-hidden />
                  )}
                  {timer.running ? 'Pause' : 'Resume'}
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  className="collab-hub__btn-ghost"
                  onClick={resetTimerControl}
                  aria-label="Reset timer"
                >
                  <RotateCcwIcon size={12} aria-hidden />
                </button>
              </>
            ) : null}
          </div>
        ) : null}
        {canControlTimer ? (
          <form
            className="collab-hub__row"
            onSubmit={(event) => {
              event.preventDefault();
              if (!canStart) return;
              startTimerMs(customMinutes * 60_000);
              setMinutes('');
            }}
          >
            <input
              type="number"
              className="collab-hub__input w-36"
              aria-label="Custom timer in minutes"
              placeholder="1–180 minutes"
              min={1}
              max={180}
              value={minutes}
              onChange={(event) => setMinutes(event.target.value)}
            />
            <button
              tabIndex={!canStart ? -1 : 0}
              type="submit"
              className="collab-hub__btn-ghost"
              disabled={!canStart}
            >
              Start custom timer
            </button>
          </form>
        ) : null}
      </div>

      <div className="collab-hub__card">
        <div className="collab-hub__section-head">
          <div>
            <h4 className="collab-hub__section-title">Session toolkit</h4>
            <p className="collab-hub__section-sub">
              Polls, Poker, Retro, Notes, Pulse, Picker, Scorecard &amp; Question Bank.
            </p>
          </div>
        </div>
        {LazyToolkit ? (
          <Suspense
            fallback={
              <div className="py-5 text-center text-xs text-ink3" role="status">
                Loading toolkit…
              </div>
            }
          >
            <LazyToolkit onCloseHub={onCloseHub} />
          </Suspense>
        ) : (
          <p className="m-0 text-xs text-ink3">
            Session Toolkit activates automatically once connected.
          </p>
        )}
      </div>

      <div className="collab-hub__card">
        <h4 className="collab-hub__section-title">Saved canvases &amp; boards</h4>
        <SavedCanvasesPanel />
      </div>
    </div>
  );
}
