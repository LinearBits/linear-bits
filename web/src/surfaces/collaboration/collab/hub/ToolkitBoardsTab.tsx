import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { ClockIcon, PauseIcon, PlayIcon, RotateCcwIcon } from 'lucide-react';
import { formatTimerCountdown, useCollabBridgeStore } from '@/store/collab';
import { useCanvasCollab } from '../canvasCollabContext';
import { SAVED_CANVASES_WIDGET } from '../SavedCanvasesWidget';

const SavedCanvasesPanel = SAVED_CANVASES_WIDGET.Body;

export function ToolkitBoardsTab({ onCloseHub }: { onCloseHub: () => void }) {
  const collab = useCanvasCollab();
  const toolkitPanelLoader = useCollabBridgeStore((s) => s.toolkitPanelLoader);
  const timer = collab.session.interviewRuntime?.timer ?? null;

  const [now, setNow] = useState(() => Date.now());
  const timerRunning = Boolean(timer?.running && timer.endsAt != null);
  useEffect(() => {
    if (!timerRunning) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const countdown = formatTimerCountdown(timer, now);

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
              <p className="collab-hub__section-sub">Synchronized countdown across the room.</p>
            </div>
          </div>
          <span className="collab-hub__timer-readout" aria-live="off">
            {countdown ?? '--:--'}
          </span>
        </div>

        {collab.isHost ? (
          <div className="collab-hub__row border-t border-border-muted pt-3">
            {[5, 15, 30, 45].map((mins) => (
              <button
                tabIndex={0}
                key={mins}
                type="button"
                className="collab-hub__btn-ghost tabular-nums"
                onClick={() => collab.startTimer(mins * 60_000)}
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
                  onClick={() => (timer.running ? collab.pauseTimer() : collab.resumeTimer())}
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
                  onClick={() => collab.resetTimer()}
                  aria-label="Reset timer"
                >
                  <RotateCcwIcon size={12} aria-hidden />
                </button>
              </>
            ) : null}
          </div>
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
