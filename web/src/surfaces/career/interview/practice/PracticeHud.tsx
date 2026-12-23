/**
 * Practice HUD — the candidate-perspective control surface for a solo run.
 * Owns the run's own countdown and self-serve question deck (mirroring the cue
 * into chrome via studioStore), and hands off to the debrief surface for
 * self-scoring. Rendered through a body portal so the canvas `.board-area svg`
 * width rule never stretches its icons.
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ClipboardCheckIcon,
  GraduationCapIcon,
  RotateCcwIcon,
  XIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import {
  endPractice,
  exitPractice,
  setActiveCue,
  startPractice,
  useStudioField,
} from '../console/studioStore';
import { formatClock } from '../clockFormat';
import { useSharedTick } from '../useSharedTick';
import {
  clearTimeline,
  recordEvent,
  startRecording,
  stopRecording,
} from '../console/sessionTimeline';
import {
  clampCueIndex,
  practiceCueView,
  practiceDurationMs,
  practiceRemainingMs,
} from './practiceRuntime';

/**
 * The countdown as a leaf so only the clock face re-renders on the 500ms tick,
 * and it stops ticking once time is up.
 */
function PracticeClock({
  config,
  startedAt,
  counting,
}: {
  config: Parameters<typeof practiceRemainingMs>[0];
  startedAt: number | null;
  counting: boolean;
}) {
  const remainingMs = practiceRemainingMs(config, startedAt, Date.now());
  const timeUp = remainingMs === 0;
  useSharedTick(500, counting && !timeUp);
  return (
    <>
      <span
        role="timer"
        className={cn(
          'font-mono font-semibold tabular-nums',
          timeUp ? 'animate-pulse text-bad' : 'text-ink',
          chromeText.sm,
        )}
        // The value itself was hidden from screen readers: the label
        // replaced the text rather than describing it.
        aria-label={`Time remaining: ${formatClock(remainingMs)}`}
      >
        {formatClock(remainingMs)}
      </span>
      {/* The red pulse is the only visual cue at zero; say it for everyone else. */}
      <span role="status" aria-live="assertive" className="sr-only">
        {timeUp && counting ? 'Time is up. End the run to score it.' : ''}
      </span>
    </>
  );
}

export function PracticeHud() {
  const runtime = useAppRuntime();
  const practiceMode = useStudioField('practiceMode');
  const practiceConfig = useStudioField('practiceConfig');
  const debriefMode = useStudioField('debriefMode');
  const [cueIndex, setCueIndex] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const runRef = useRef<typeof practiceConfig>(null);

  // New run detected (config identity changed): reset the deck + clock and push
  // the opening cue into chrome. Cleared when the run ends.
  useEffect(() => {
    if (practiceMode && practiceConfig && runRef.current !== practiceConfig) {
      runRef.current = practiceConfig;
      setCueIndex(0);
      setStartedAt(Date.now());
      const opening = practiceCueView(practiceConfig, 0, Date.now());
      if (opening.cue) setActiveCue(opening.cue, runtime);
      // A practice run has no live room to start the beat timeline for it;
      // without this every "Practice started / cue / ended" beat was a no-op
      // and the debrief timeline stayed empty.
      // A run is its own log, not a continuation of the last interview reviewed.
      clearTimeline(undefined, runtime);
      startRecording(runtime);
      recordEvent('session', 'Practice started', undefined, runtime);
    }
    if (!practiceMode && runRef.current) {
      runRef.current = null;
      setStartedAt(null);
      stopRecording(runtime);
    }
  }, [practiceMode, practiceConfig, runtime]);

  const counting = practiceMode && !debriefMode && startedAt != null;

  if (!practiceMode || typeof document === 'undefined') return null;

  const goToCue = (delta: number) => {
    const view = practiceCueView(practiceConfig, cueIndex);
    const next = clampCueIndex(cueIndex + delta, view.total);
    if (next === cueIndex) return;
    setCueIndex(next);
    const nextView = practiceCueView(practiceConfig, next, Date.now());
    if (nextView.cue) {
      setActiveCue(nextView.cue, runtime);
      recordEvent(
        'question',
        `Practice cue: ${nextView.cue.text.slice(0, 60)}`,
        undefined,
        runtime,
      );
    }
  };

  const scoreRun = () => {
    recordEvent('session', 'Practice ended', undefined, runtime);
    stopRecording(runtime);
    endPractice(runtime);
  };

  const restart = () => {
    // Fresh object identity so the run effect re-inits the deck + clock even
    // when the config is unchanged.
    if (practiceConfig) startPractice({ ...practiceConfig }, runtime);
  };

  const leave = () => {
    setActiveCue(null, runtime);
    exitPractice(runtime);
  };

  const view = practiceCueView(practiceConfig, cueIndex);
  const totalMs = practiceDurationMs(practiceConfig);

  const hud = (
    <div
      className="pointer-events-none fixed inset-x-0 z-[60] flex justify-center px-4"
      // Rides above the pinned question cue when it is open (0 otherwise).
      style={{ bottom: 'calc(var(--pinned-dock-bottom, 0px) + 1rem)' }}
    >
      <div
        role="region"
        aria-label="Practice run"
        className="practice-hud pointer-events-auto w-full max-w-md rounded-theme border border-border bg-card shadow-theme-lg"
      >
        {debriefMode ? (
          <div className="flex items-center gap-2 p-2.5">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-good/12 text-good">
              <ClipboardCheckIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className={cn('font-semibold text-ink', chromeText.sm)}>Practice debrief</p>
              <p className={cn('truncate text-muted-foreground', chromeText['2xs'])}>
                Score your run on the Debrief cards, then start again or exit.
              </p>
            </div>
            <button
              tabIndex={0}
              type="button"
              onClick={restart}
              className={cn(
                'inline-flex h-7 items-center gap-1 rounded-theme border border-border bg-secondary px-2 font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-ink',
                chromeText.xs,
              )}
            >
              <RotateCcwIcon className="h-3 w-3" /> Restart
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={leave}
              className={cn(
                'inline-flex h-7 items-center rounded-theme bg-primary px-2.5 font-semibold text-primary-foreground transition-opacity hover:opacity-90',
                chromeText.xs,
              )}
            >
              Exit
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2 p-2.5">
            <div className="flex items-center gap-2">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                <GraduationCapIcon className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn('font-semibold text-ink', chromeText.sm)}>Practice run</p>
                <p className={cn('truncate text-muted-foreground', chromeText['2xs'])}>
                  Solo rehearsal · cue yourself through the loop
                </p>
              </div>
              {totalMs > 0 ? (
                <PracticeClock config={practiceConfig} startedAt={startedAt} counting={counting} />
              ) : null}
              <Tooltip label="Exit practice">
                <button
                  tabIndex={0}
                  type="button"
                  onClick={leave}
                  aria-label="Exit practice"
                  className="grid size-6 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-ink"
                >
                  <XIcon className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
            </div>

            {view.cue ? (
              <div className="rounded-theme border border-border bg-muted/40 px-2.5 py-2">
                <p
                  className={cn(
                    'font-medium uppercase tracking-wide text-muted-foreground',
                    chromeText['2xs'],
                  )}
                >
                  Prompt {view.index + 1} / {view.total}
                </p>
                <p className={cn('text-ink', chromeText.sm)}>{view.cue.text}</p>
              </div>
            ) : (
              <p className={cn('px-1 text-muted-foreground', chromeText.xs)}>
                No prompts in this run — add questions in prep to rehearse them.
              </p>
            )}

            <div className="flex items-center gap-1.5">
              <button
                tabIndex={!view.hasPrev ? -1 : 0}
                type="button"
                onClick={() => goToCue(-1)}
                disabled={!view.hasPrev}
                className={cn(
                  'inline-flex h-8 items-center gap-1 rounded-theme border border-border bg-secondary px-2 font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-ink disabled:opacity-40',
                  chromeText.xs,
                )}
              >
                <ChevronLeftIcon className="h-3.5 w-3.5" /> Prev
              </button>
              <button
                tabIndex={!view.hasNext ? -1 : 0}
                type="button"
                onClick={() => goToCue(1)}
                disabled={!view.hasNext}
                className={cn(
                  'inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-theme border border-border bg-secondary px-2 font-medium text-ink transition-colors hover:bg-muted disabled:opacity-40',
                  chromeText.xs,
                )}
              >
                Next prompt <ChevronRightIcon className="h-3.5 w-3.5" />
              </button>
              <button
                tabIndex={0}
                type="button"
                onClick={scoreRun}
                className={cn(
                  'inline-flex h-8 items-center gap-1 rounded-theme bg-primary px-2.5 font-semibold text-primary-foreground shadow-theme-sm transition-opacity hover:opacity-90',
                  chromeText.xs,
                )}
              >
                <ClipboardCheckIcon className="h-3.5 w-3.5" /> End &amp; score
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(hud, document.body);
}
