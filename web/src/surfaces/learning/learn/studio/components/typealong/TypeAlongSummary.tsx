/**
 * ta-summary region — the completion card: WPM / accuracy / time / misses with
 * record badges, achievements, trouble-spot, a recent-runs sparkline, and the
 * Continue / Type-again controls. Renders only once a run has finished. A
 * standalone canvas node that reads one session by id.
 */
import { useEffect, useMemo, useState } from 'react';
import { SparkleIcon, SparklesIcon, TargetIcon, TrophyIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { ConfettiBurst } from '@linearbits/code-puzzle/assemble/gameUi';
import { loadBest } from '@/store/typealong/typeAlongStats';
import {
  resetStatsForSession,
  restartSession,
  startSessionAt,
  startSessionAtLine,
  useTypeAlongPrefs,
  useTypeAlongSession,
} from '@/store/typealong/typeAlongSession';
import { nextNewLine } from '@/store/typealong/typeAlongPractice';
import { linesLabel, useArmedConfirm } from './TypeAlongPractice';
import { prefersReducedMotion } from './typeAlongViewHelpers';
import { fingerHintFor, keyLabel, topWeakKeys } from './weakKeys';
import { typeAlongStatsKey } from '@/store/typealong/typeAlongSession';

export function TypeAlongSummary({
  sessionId,
  onNext,
  nextLabel,
}: {
  sessionId: string;
  onNext?: (() => void) | undefined;
  nextLabel?: string | undefined;
}) {
  const session = useTypeAlongSession(sessionId);
  const prefs = useTypeAlongPrefs();
  const summary = session?.summary ?? null;
  // Recompute the weak-key coach when a run finishes (the tally just merged).
  const weak = useMemo(
    () => (prefs.weakKeys && session?.inputs.savePersonalization !== false ? topWeakKeys(4) : []),
    // Side-channel refresh: the weak-key tally is persisted on finish; recompute
    // when a run ends or stats are reset, though the body reads neither directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [prefs.weakKeys, session?.inputs.savePersonalization, session?.endedAt, session?.statsVersion],
  );

  // Celebrate once per finished run (respecting reduced-motion). Keyed on the
  // completion timestamp — which only changes on an actual finish — so clearing
  // the best (which rewrites the summary object) does not re-fire confetti.
  const [confettiTick, setConfettiTick] = useState(0);
  const endedAt = session?.endedAt ?? null;
  useEffect(() => {
    if (endedAt && !prefersReducedMotion()) setConfettiTick((c) => c + 1);
  }, [endedAt]);

  const best = useMemo(
    () =>
      session && session.inputs.savePersonalization !== false
        ? loadBest(session.inputs.itemId, typeAlongStatsKey(session.inputs))
        : null,
    // loadBest reads localStorage; refresh when the run ends or stats reset.
    // Granular keys (same as TypeAlongHeaderStats): depending on the whole
    // session object re-read storage on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      session?.inputs.itemId,
      session?.inputs.langIdx,
      session?.inputs.variantKey,
      session?.inputs.savePersonalization,
      summary,
      session?.statsVersion,
    ],
  );

  const resetBest = useArmedConfirm(() => resetStatsForSession(sessionId));

  if (!session || !summary) return null;

  const historyMax = Math.max(...summary.history.map((h) => h.wpm), 1);
  const range = summary.range;
  const coverage = summary.coverage;
  const newLine =
    session.practice && coverage && coverage.pct < 100
      ? nextNewLine(session.practice, session.lineTypeable)
      : null;
  const ordinal = summary.runNumber > 0 ? `#${summary.runNumber}` : null;

  return (
    <div className="tal-done-card relative rounded-lg border border-good/40 bg-good-bg/25 p-4 text-sm">
      {confettiTick > 0 && (
        <ConfettiBurst key={confettiTick} count={summary.records.wpm ? 26 : 16} />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <SparklesIcon className="h-4 w-4 text-good" />
        <span className="font-semibold text-ink">
          {range ? `Drill complete — ${linesLabel(range)}` : 'Solution complete'}
        </span>
        {ordinal ? (
          <span
            className={cn(chromeText.tight, 'tal-done-card__count')}
            title={
              range ? 'Drills you have finished on this solution' : 'Full runs of this solution'
            }
          >
            {range ? 'drill' : 'run'} {ordinal}
          </span>
        ) : null}
        {coverage ? (
          <span
            className={cn(chromeText.tight, 'tal-done-card__coverage')}
            title="Lines of this solution you have typed at least once"
          >
            {coverage.pct}% of lines typed
            {coverage.gained > 0 ? (
              <span className="tal-done-card__gain"> +{coverage.gained}%</span>
            ) : null}
          </span>
        ) : null}
      </div>

      <div className="mt-3 flex flex-wrap gap-4 tabular-nums">
        <div>
          <div className="text-lg font-semibold text-ink">{summary.wpm}</div>
          <div className={cn(chromeText.tight, 'text-ink3')}>WPM {summary.records.wpm && '🏆'}</div>
        </div>
        <div>
          <div className="text-lg font-semibold text-ink">{summary.accuracy}%</div>
          <div className={cn(chromeText.tight, 'text-ink3')}>
            accuracy {summary.records.accuracy && '🏆'}
          </div>
        </div>
        <div>
          <div className="text-lg font-semibold text-ink">{summary.seconds}s</div>
          <div className={cn(chromeText.tight, 'text-ink3')}>
            time {summary.records.time && '🏆'}
          </div>
        </div>
        <div>
          <div className="text-lg font-semibold text-ink">{summary.mistakes}</div>
          <div className={cn(chromeText.tight, 'text-ink3')}>misses</div>
        </div>
      </div>

      {summary.achievements.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {summary.achievements.map((a) => (
            <Tooltip key={a.id} label={a.hint}>
              <span
                className={cn(
                  chromeText.tight,
                  'inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent/10 px-2 py-0.5 text-ink',
                )}
                aria-label={`${a.label} — ${a.hint}`}
              >
                <TrophyIcon className="h-3 w-3 text-good" /> {a.label}
              </span>
            </Tooltip>
          ))}
        </div>
      )}

      <div
        className={cn(
          chromeText.tight,
          'mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-ink3',
        )}
      >
        {summary.worstChar && (
          <span>
            Trouble spot:{' '}
            <code className="rounded bg-panel2 px-1 text-ink">
              {summary.worstChar === ' ' ? '␣' : summary.worstChar}
            </code>{' '}
            ×{summary.worstCount}
          </span>
        )}
        {summary.history.length > 1 && (
          <span className="inline-flex items-end gap-0.5" title="Recent runs (WPM)">
            history
            {summary.history.slice(-8).map((r, i) => (
              <span
                key={i}
                className="inline-block w-1 rounded-sm bg-accent/70"
                style={{ height: `${Math.max(3, (r.wpm / historyMax) * 16)}px` }}
              />
            ))}
          </span>
        )}
        {best && (
          <Tooltip label="Clear your saved best and history for this problem" className="ml-auto">
            <button
              tabIndex={0}
              type="button"
              onClick={resetBest.onClick}
              onBlur={resetBest.onBlur}
              className="rounded px-1.5 py-0.5 text-ink3 underline-offset-2 hover:text-ink hover:underline"
              aria-label={
                resetBest.armed
                  ? 'Click again to clear your saved best and history for this problem'
                  : 'Reset best — clear your saved best and history for this problem'
              }
            >
              {resetBest.armed ? 'click again to reset' : 'reset best'}
            </button>
          </Tooltip>
        )}
      </div>

      {weak.length > 0 && (
        <div className="tal-coach">
          <div className="tal-coach__head">
            <TargetIcon className="h-3.5 w-3.5 text-accent" aria-hidden /> Keys to drill next time
          </div>
          <ul className="tal-coach__list">
            {weak.map((ch) => (
              <li key={ch} className="tal-coach__row">
                <code className="tal-coach__key">{keyLabel(ch)}</code>
                <span className="tal-coach__hint">{fingerHintFor(ch)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-3 flex items-center gap-2">
        {onNext ? (
          <button
            tabIndex={0}
            type="button"
            onClick={onNext}
            className="rounded-md border-0 bg-primary-solid px-3 py-1.5 font-medium text-primary-solid-foreground shadow-[var(--button-shadow-raised)] transition-colors hover:bg-primary-solid-hover"
          >
            {nextLabel ? `Continue to ${nextLabel}` : 'Continue'} →
          </button>
        ) : null}
        <button
          tabIndex={0}
          type="button"
          onClick={() => restartSession(sessionId)}
          className="rounded-md border border-edge px-3 py-1.5 text-ink hover:bg-panel2"
        >
          {range ? 'Drill again' : 'Type again'}
        </button>
        {range ? (
          <button
            tabIndex={0}
            type="button"
            onClick={() => startSessionAt(sessionId, null)}
            className="rounded-md border border-edge px-3 py-1.5 text-ink hover:bg-panel2"
          >
            Whole solution
          </button>
        ) : null}
        {newLine != null ? (
          <button
            tabIndex={0}
            type="button"
            onClick={() => startSessionAtLine(sessionId, newLine)}
            className="inline-flex items-center gap-1 rounded-md border border-edge px-3 py-1.5 text-ink hover:bg-panel2"
          >
            <SparkleIcon className="h-3 w-3" aria-hidden /> New lines from {newLine + 1}
          </button>
        ) : null}
      </div>
    </div>
  );
}
