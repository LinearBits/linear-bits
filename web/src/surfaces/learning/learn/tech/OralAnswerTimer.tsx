import { useEffect, useState } from 'react';
import {
  CheckCircle2Icon,
  CircleIcon,
  MicIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
} from 'lucide-react';

const TARGET_PRESETS = [
  { seconds: 90, label: '90s' },
  { seconds: 120, label: '2m' },
  { seconds: 180, label: '3m' },
] as const;

const SELF_CHECK_CUES = [
  { id: 'tradeoffs', label: 'Named trade-offs' },
  { id: 'failure', label: 'Cited failure mode' },
  { id: 'example', label: 'Prod example' },
] as const;

function formatTimerClock(remainingSeconds: number): string {
  const negative = remainingSeconds < 0;
  const abs = Math.abs(remainingSeconds);
  const mins = Math.floor(abs / 60);
  const secs = abs % 60;
  const formatted = `${mins}:${String(secs).padStart(2, '0')}`;
  return negative ? `+${formatted} over` : formatted;
}

export function OralAnswerTimer() {
  const [targetSeconds, setTargetSeconds] = useState<number>(120);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(120);
  const [running, setRunning] = useState(false);
  const [checks, setChecks] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemainingSeconds((prev) => prev - 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const checkedCount = SELF_CHECK_CUES.filter((cue) => checks[cue.id]).length;
  const allMet = checkedCount === SELF_CHECK_CUES.length;

  const timerTone =
    remainingSeconds < 0
      ? 'text-bad'
      : remainingSeconds <= 30
        ? 'text-warn'
        : running
          ? 'text-good'
          : 'text-ink';

  const selectPreset = (seconds: number) => {
    setRunning(false);
    setTargetSeconds(seconds);
    setRemainingSeconds(seconds);
  };

  const resetTimer = () => {
    setRunning(false);
    setRemainingSeconds(targetSeconds);
  };

  const toggleCue = (id: string) => {
    setChecks((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section
      aria-label="Spoken answer timer and self-check"
      className="rounded-lg border border-edge bg-panel2 px-3 py-2.5 text-xs"
      data-testid="oral-answer-timer"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
            <MicIcon className="h-3.5 w-3.5 text-accent" aria-hidden />
            Speak aloud
          </span>
          <span
            className={`font-mono text-sm font-semibold tabular-nums ${timerTone}`}
            aria-live="off"
            data-testid="oral-timer-clock"
          >
            {formatTimerClock(remainingSeconds)}
          </span>
          <div className="flex items-center gap-1" role="group" aria-label="Target answer duration">
            {TARGET_PRESETS.map((preset) => {
              const active = targetSeconds === preset.seconds;
              return (
                <button
                  tabIndex={0}
                  key={preset.seconds}
                  type="button"
                  aria-pressed={active}
                  onClick={() => selectPreset(preset.seconds)}
                  className={`rounded border px-2 py-0.5 font-mono text-xs transition-colors ${
                    active
                      ? 'border-accent bg-accent-bg font-semibold text-accent'
                      : 'border-edge bg-panel text-ink3 hover:text-ink'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            tabIndex={0}
            type="button"
            onClick={() => setRunning((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded border border-accent/50 bg-accent-bg px-2.5 py-1 text-xs font-semibold text-accent transition-colors hover:bg-accent/15 active:scale-[0.98]"
          >
            {running ? (
              <PauseIcon className="h-3 w-3" aria-hidden />
            ) : (
              <PlayIcon className="h-3 w-3" aria-hidden />
            )}
            {running ? 'Pause' : 'Start timer'}
          </button>
          <button
            tabIndex={0}
            type="button"
            aria-label="Reset spoken timer"
            onClick={resetTimer}
            className="inline-flex items-center gap-1 rounded border border-edge bg-panel px-2 py-1 text-xs text-ink2 transition-colors hover:text-ink active:scale-[0.98]"
          >
            <RotateCcwIcon className="h-3 w-3" aria-hidden />
            Reset
          </button>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-edge/60 pt-2">
        <span className="text-ink3">Senior check:</span>
        {SELF_CHECK_CUES.map((cue) => {
          const checked = Boolean(checks[cue.id]);
          return (
            <button
              tabIndex={0}
              key={cue.id}
              type="button"
              aria-pressed={checked}
              onClick={() => toggleCue(cue.id)}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs transition-colors active:scale-[0.98] ${
                checked
                  ? 'border-good/50 bg-goodbg font-medium text-good'
                  : 'border-edge bg-panel text-ink2 hover:border-accent/50 hover:text-ink'
              }`}
            >
              {checked ? (
                <CheckCircle2Icon className="h-3 w-3" aria-hidden />
              ) : (
                <CircleIcon className="h-3 w-3" aria-hidden />
              )}
              {cue.label}
            </button>
          );
        })}
        {allMet ? (
          <span className="ml-auto rounded-full bg-goodbg px-2 py-0.5 font-semibold text-good">
            3/3 Senior bar met
          </span>
        ) : null}
      </div>
    </section>
  );
}
