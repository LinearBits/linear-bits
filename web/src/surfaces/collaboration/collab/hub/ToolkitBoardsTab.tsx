import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Clock, Pause, Play, RotateCcw } from 'lucide-react';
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
    <div className="flex flex-col gap-3">
      {/* Shared Session Timer */}
      <div className="collab-hub__card">
        <div className="collab-hub__section-head">
          <div className="flex items-center gap-2">
            <Clock size={14} className="text-accent" aria-hidden />
            <h4 className="collab-hub__section-title">Session timer</h4>
            {countdown ? (
              <span className="font-mono text-sm font-bold tabular-nums text-ink">{countdown}</span>
            ) : null}
          </div>
          {collab.isHost ? (
            <div className="collab-hub__row">
              {[5, 15, 30, 45].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  className="collab-hub__btn-ghost"
                  onClick={() => collab.startTimer(mins * 60_000)}
                >
                  {mins}m
                </button>
              ))}
              {timer?.durationMs ? (
                <>
                  <button
                    type="button"
                    className="collab-hub__btn-ghost"
                    onClick={() => (timer.running ? collab.pauseTimer() : collab.resumeTimer())}
                  >
                    {timer.running ? (
                      <Pause size={12} aria-hidden />
                    ) : (
                      <Play size={12} aria-hidden />
                    )}
                    {timer.running ? 'Pause' : 'Resume'}
                  </button>
                  <button
                    type="button"
                    className="collab-hub__btn-ghost"
                    onClick={() => collab.resetTimer()}
                    aria-label="Reset timer"
                  >
                    <RotateCcw size={12} aria-hidden />
                  </button>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {/* Interactive Session Toolkit (9 tools) */}
      <div className="collab-hub__card">
        <div className="collab-hub__section-head">
          <div>
            <h4 className="collab-hub__section-title">Session toolkit</h4>
            <p className="collab-hub__section-sub">
              Run Polls, Planning Poker, Retro, Notes, Pulse, Picker, Scorecard, or Question Bank.
            </p>
          </div>
        </div>
        {LazyToolkit ? (
          <Suspense
            fallback={<div className="py-6 text-center text-xs text-ink3">Loading toolkit…</div>}
          >
            <LazyToolkit onCloseHub={onCloseHub} />
          </Suspense>
        ) : (
          <p className="m-0 text-xs text-ink3">
            Session Toolkit activates automatically once connected.
          </p>
        )}
      </div>

      {/* Saved Canvases & Boards */}
      <div className="collab-hub__card">
        <h4 className="collab-hub__section-title">Saved canvases &amp; boards</h4>
        <SavedCanvasesPanel />
      </div>
    </div>
  );
}
