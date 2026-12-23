import type { RefObject } from 'react';
import { AlertTriangleIcon, RotateCcwIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import type { AnswerState } from './PatternQuestChoices';

interface PatternQuestFeedbackProps {
  answer: AnswerState | null;
  revealed: boolean;
  missed: boolean;
  restartGate: boolean;
  showExplanations: boolean;
  autoAdvance: boolean;
  explain: string;
  isLastQuestion: boolean;
  restartRef: RefObject<HTMLButtonElement | null>;
  onRetryCheck: () => void;
  onContentChanged: () => void;
  onRestart: () => void;
  onNext: () => void;
}

export function PatternQuestFeedback({
  answer,
  revealed,
  missed,
  restartGate,
  showExplanations,
  autoAdvance,
  explain,
  isLastQuestion,
  restartRef,
  onRetryCheck,
  onContentChanged,
  onRestart,
  onNext,
}: PatternQuestFeedbackProps) {
  return (
    <>
      {answer?.status === 'checking' ? (
        <p
          className="mt-4 text-center text-[length:var(--fs-sm)] font-medium text-ink3"
          role="status"
        >
          Checking your answer…
        </p>
      ) : null}

      {answer?.status === 'failed' ? (
        <div className="mt-4 rounded-2xl border border-edge bg-panel2/60 px-3 py-3" role="alert">
          <div className="flex items-start gap-2">
            <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-ink2" />
            <div>
              <p className="font-semibold text-ink">We couldn’t check that answer.</p>
              <p className="mt-1 text-[length:var(--fs-sm)] leading-snug text-ink2">
                Nothing was marked wrong and your pick is kept. Check your connection and try again.
              </p>
            </div>
          </div>
          <button
            tabIndex={0}
            type="button"
            onClick={onRetryCheck}
            className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent px-4 py-2.5 text-[length:var(--fs)] font-semibold text-[var(--accent-contrast)]"
          >
            <RotateCcwIcon className="h-4 w-4" />
            Try again
          </button>
        </div>
      ) : null}

      {answer?.status === 'changed' ? (
        <div className="mt-4 rounded-2xl border border-edge bg-panel2/60 px-3 py-3" role="alert">
          <div className="flex items-start gap-2">
            <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-ink2" />
            <div>
              <p className="font-semibold text-ink">This quest was updated.</p>
              <p className="mt-1 text-[length:var(--fs-sm)] leading-snug text-ink2">
                Your run was on an earlier version, so this answer was not checked. Start again with
                the latest questions.
              </p>
            </div>
          </div>
          <button
            tabIndex={0}
            type="button"
            onClick={onContentChanged}
            className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent px-4 py-2.5 text-[length:var(--fs)] font-semibold text-[var(--accent-contrast)]"
          >
            <RotateCcwIcon className="h-4 w-4" />
            Load updated quest
          </button>
        </div>
      ) : null}

      {revealed ? (
        <div
          className={cn(
            'mt-4 rounded-2xl border px-3 py-3',
            missed ? 'border-bad/40 bg-bad/5' : 'border-good/40 bg-good/5',
          )}
        >
          {missed ? (
            restartGate ? (
              <div role="alert">
                <div className="flex items-start gap-2">
                  <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-bad" />
                  <div>
                    <p className="font-semibold text-ink">You cannot go to the next question.</p>
                    <p className="mt-1 text-[length:var(--fs-sm)] leading-snug text-ink2">
                      This drill builds recall through a perfect sequence. Restart at question 1 and
                      repeat the same questions in the same order.
                    </p>
                  </div>
                </div>
                <button
                  tabIndex={0}
                  ref={restartRef}
                  type="button"
                  onClick={onRestart}
                  className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent px-4 py-2.5 text-[length:var(--fs)] font-semibold text-[var(--accent-contrast)]"
                >
                  <RotateCcwIcon className="h-4 w-4" />
                  Restart from question 1
                </button>
              </div>
            ) : (
              <>
                <p className="text-[length:var(--fs-sm)] font-semibold text-ink">
                  {showExplanations
                    ? 'Review every approach before continuing.'
                    : 'Turn on Explain all to review every approach.'}
                </p>
                <p className="mt-1 text-[length:var(--fs-sm)] leading-snug text-ink2">
                  {showExplanations
                    ? 'The correct solution and every wrong option open above — tap a row to collapse it.'
                    : 'The restart rule still applies to this attempt.'}
                </p>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={onNext}
                  className="mt-3 inline-flex w-full items-center justify-center rounded-full bg-accent px-4 py-2.5 text-[length:var(--fs)] font-semibold text-[var(--accent-contrast)]"
                >
                  {/* Not "Next": a perfect run cannot advance past a miss, so
                      this acknowledges the review and surfaces the restart
                      rule. It named the one thing it cannot do. */}
                  Continue
                </button>
              </>
            )
          ) : (
            <>
              <p className="text-[length:var(--fs-sm)] leading-snug text-ink2">
                {showExplanations
                  ? 'The correct solution opens above — tap to collapse. Miss once and every alternative opens with why it fails.'
                  : explain}
              </p>
              {autoAdvance ? (
                <p
                  className="mt-3 rounded-xl border border-accent/25 bg-accentbg/45 px-3 py-2 text-center text-[length:var(--fs-xs)] font-semibold text-ink2"
                  aria-live="polite"
                >
                  Auto next is on · advancing after 4 seconds
                </p>
              ) : (
                <button
                  tabIndex={0}
                  type="button"
                  onClick={onNext}
                  className="mt-3 inline-flex w-full items-center justify-center rounded-full bg-accent px-4 py-2.5 text-[length:var(--fs)] font-semibold text-[var(--accent-contrast)]"
                >
                  {isLastQuestion ? 'Finish perfect run' : 'Next'}
                </button>
              )}
            </>
          )}
        </div>
      ) : null}
    </>
  );
}
