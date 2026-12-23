import type { ReactNode } from 'react';
import { ArrowRightIcon, RotateCcwIcon, TrophyIcon } from 'lucide-react';
import { plural } from '@/lib/utils/plural';
import { Confetti } from './deckCardChrome';

export function CompleteScreen({
  topicTitle,
  totalQuiz,
  problemCount,
  rebuildCount,
  accuracy,
  attempts,
  correct,
  withheldNotice,
  onRestart,
  onExit,
  onNextCategory,
  nextCategoryTitle,
}: {
  topicTitle: string;
  totalQuiz?: number;
  problemCount?: number;
  rebuildCount?: number;
  accuracy?: number;
  attempts?: number;
  correct?: number;
  /** Honest tail for a partially locked topic: count + standard unlock pitch. */
  withheldNotice?: ReactNode;
  onRestart: () => void;
  onExit: () => void;
  onNextCategory?: () => void;
  nextCategoryTitle?: string;
}) {
  const accuracyPct =
    accuracy != null
      ? Math.min(100, Math.max(0, Math.round(accuracy)))
      : attempts != null && attempts > 0
        ? Math.min(100, Math.max(0, Math.round(((correct ?? attempts) / attempts) * 100)))
        : null;

  return (
    <div className="mobile-card-shell relative flex flex-1 flex-col items-center justify-center px-6 text-center">
      <Confetti />
      <div className="relative grid h-20 w-20 place-items-center rounded-[2rem] bg-accent text-[var(--accent-contrast)] shadow-theme-lg">
        <TrophyIcon className="h-9 w-9" />
      </div>
      <h2 className="relative mt-6 text-[length:var(--fs-2xl)] font-bold tracking-tight text-ink">
        Well done!
      </h2>
      <p className="relative mt-1.5 text-[length:var(--fs)] text-ink2">
        You completed <span className="font-semibold text-ink">{topicTitle}</span>
      </p>

      {(problemCount != null || totalQuiz != null || accuracyPct != null) && (
        <div className="relative mt-4 flex items-center gap-3 rounded-3xl border border-edge bg-panel/80 px-5 py-3 shadow-theme-sm">
          {problemCount != null && (
            <div className="flex flex-col items-center">
              <span className="text-[length:var(--fs-2xl)] font-bold tabular-nums text-ink">
                {problemCount}
              </span>
              <span className="text-[length:var(--fs-tight)] text-ink3">
                {plural(problemCount ?? 0, 'problem')}
              </span>
            </div>
          )}
          {problemCount != null && totalQuiz != null && totalQuiz > 0 && (
            <div className="h-8 w-px bg-edge" />
          )}
          {totalQuiz != null && totalQuiz > 0 && (
            <div className="flex flex-col items-center">
              <span className="text-[length:var(--fs-2xl)] font-bold tabular-nums text-ink">
                {totalQuiz}
              </span>
              <span className="text-[length:var(--fs-tight)] text-ink3">
                quiz {plural(totalQuiz, 'question')}
              </span>
            </div>
          )}
          {rebuildCount != null && rebuildCount > 0 && (
            <>
              <div className="h-8 w-px bg-edge" />
              <div className="flex flex-col items-center">
                <span className="text-[length:var(--fs-2xl)] font-bold tabular-nums text-ink">
                  {rebuildCount}
                </span>
                <span className="text-[length:var(--fs-tight)] text-ink3">
                  {plural(rebuildCount, 'rebuild')}
                </span>
              </div>
            </>
          )}
          {accuracyPct != null && (
            <>
              <div className="h-8 w-px bg-edge" />
              <div className="flex flex-col items-center">
                <span className="text-[length:var(--fs-2xl)] font-bold tabular-nums text-good">
                  {accuracyPct}%
                </span>
                <span className="text-[length:var(--fs-tight)] text-ink3">accuracy</span>
              </div>
            </>
          )}
        </div>
      )}

      {withheldNotice ? (
        <div className="relative mt-4 flex w-full max-w-md flex-col items-center gap-2">
          {withheldNotice}
        </div>
      ) : null}

      <div className="relative mt-8 flex w-full max-w-[280px] flex-col gap-2.5">
        {onNextCategory && (
          <button
            tabIndex={0}
            type="button"
            onClick={onNextCategory}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-accent px-5 py-3 text-[length:var(--fs-title)] font-semibold text-[var(--accent-contrast)] shadow-theme-sm transition hover:-translate-y-0.5 hover:shadow-theme-md"
          >
            Next: {nextCategoryTitle}
            <ArrowRightIcon className="h-4 w-4" />
          </button>
        )}
        <button
          tabIndex={0}
          type="button"
          onClick={onRestart}
          className="inline-flex items-center justify-center gap-2 rounded-full border border-edge bg-panel px-5 py-2.5 text-[length:var(--fs)] font-medium text-ink2 hover:text-ink"
        >
          <RotateCcwIcon className="h-4 w-4" />
          Practice again
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={onExit}
          className="inline-flex items-center justify-center rounded-full px-5 py-2 text-[length:var(--fs-sm)] font-medium text-ink3 hover:text-ink"
        >
          Back to topics
        </button>
      </div>
    </div>
  );
}
