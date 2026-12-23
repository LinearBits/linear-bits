import { useState } from 'react';
import { ArrowRightIcon, AwardIcon, CircleAlertIcon, RotateCcwIcon } from 'lucide-react';
import { correctIndex, type CheckpointResult, type drawQuestions } from '@/lib/quiz/checkpoint';
import { studioChrome } from '@/shell/studioChrome';
import { cn } from '@/lib/utils/cn';

interface ReviewedQuestion {
  question: ReturnType<typeof drawQuestions>[number];
  selectedIndex: number | null;
  questionNumber: number;
}

/** The graded attempt: pass/fail, the missed-answer review, and what to do next. */
export function CheckpointResultCard({
  result,
  unsaved = false,
  courseTitle,
  title,
  practiceOnly,
  missedPractice,
  missedQuestions,
  allQuestions = [],
  onRetry,
  onRetryMissed,
  onDone,
  onResubmit,
}: {
  result: CheckpointResult;
  /** Graded, but nothing holds it yet: a guest's answers wait for sign-in. */
  unsaved?: boolean;
  courseTitle: string;
  title: string;
  practiceOnly: boolean;
  /** A missed-only retry after the answers were revealed: nothing was recorded. */
  missedPractice: boolean;
  missedQuestions: ReviewedQuestion[];
  allQuestions?: ReviewedQuestion[];
  onRetry: () => void;
  onRetryMissed: () => void;
  onDone: () => void;
  /** Set while the server grade failed: the attempt was scored here but never recorded. */
  onResubmit?: () => void;
}) {
  const unrecorded = onResubmit !== undefined;
  const passFail = result.scoring === 'pass_fail';
  const [showAllReview, setShowAllReview] = useState(false);
  const canToggleAllReview =
    allQuestions.length > 0 &&
    missedQuestions.length > 0 &&
    allQuestions.length > missedQuestions.length;
  const displayedReview = showAllReview && canToggleAllReview ? allQuestions : missedQuestions;
  return (
    <div
      className={cn(
        'checkpoint-result',
        result.passed && !unrecorded && 'checkpoint-result--passed',
      )}
      role={unrecorded ? 'alert' : 'status'}
    >
      {unrecorded ? (
        <>
          <CircleAlertIcon aria-hidden="true" />
          <h2>Result not recorded</h2>
          <p>
            {title} could not be graded, so this attempt does not count yet. Your answers are still
            here: resubmit to record them.
          </p>
        </>
      ) : result.passed ? (
        <>
          <AwardIcon aria-hidden="true" />
          <div className={cn(studioChrome.metaLabel, 'text-good')}>
            {practiceOnly ? 'Practice complete' : unsaved ? 'Not saved yet' : 'Certificate'}
          </div>
          <h2>{practiceOnly ? title : courseTitle}</h2>
          {passFail ? (
            <p>
              {practiceOnly ? 'Cleared' : 'Passed'} <span className="font-semibold">{title}</span>:
              every answer right.
            </p>
          ) : (
            <p>
              {practiceOnly ? 'Cleared' : 'Passed'} <span className="font-semibold">{title}</span>{' '}
              with <span className="font-mono font-bold text-good">{result.pct}%</span> (
              {result.correct}/{result.total}).
            </p>
          )}
        </>
      ) : passFail ? (
        <>
          <div className="checkpoint-result__score">Not passed</div>
          <h2>Keep building</h2>
          <p>Every answer has to be right to pass. Review the reasoning, then try again.</p>
        </>
      ) : (
        <>
          <div className="checkpoint-result__score">{result.pct}%</div>
          <h2>Keep building</h2>
          <p>
            {result.correct} of {result.total} correct — review the reasoning, then repair only what
            you missed.
          </p>
        </>
      )}

      {unsaved && !unrecorded ? (
        <p data-testid="checkpoint-result-unsaved">
          Not saved to an account yet. Your answers stay on this device and are graded again when
          you sign in.
        </p>
      ) : null}

      {missedPractice && !unrecorded ? (
        <p>
          Practice round: retrying missed questions after seeing the answers does not change your
          recorded score. Choose Try again for a graded attempt.
        </p>
      ) : null}

      {missedQuestions.length ? (
        <section className="checkpoint-review" aria-label="Missed answer review">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3>Missed-answer review</h3>
            {canToggleAllReview ? (
              <button
                tabIndex={0}
                type="button"
                data-testid="checkpoint-review-filter"
                aria-pressed={showAllReview}
                onClick={() => setShowAllReview((current) => !current)}
                className="rounded border border-edge bg-panel2 px-2 py-0.5 text-xs font-medium text-ink2 transition-colors hover:border-accent hover:text-ink"
              >
                {showAllReview
                  ? `Missed only (${missedQuestions.length})`
                  : `Show all (${allQuestions.length})`}
              </button>
            ) : null}
          </div>
          <ol>
            {displayedReview.map(({ question, selectedIndex }) => {
              const chosen = selectedIndex == null ? null : question.choices[selectedIndex];
              const correct = question.choices[correctIndex(question)];
              return (
                <li key={question.id}>
                  <strong>{question.prompt}</strong>
                  <span>
                    Your answer: <b>{chosen?.label ?? 'No answer recorded'}</b>
                  </span>
                  {correct ? (
                    <span>
                      Best answer: <b>{correct.label}</b>
                    </span>
                  ) : null}
                  <p>
                    {question.explain?.trim() ||
                      'Review the related lesson and explain why the best answer satisfies the prompt.'}
                  </p>
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}

      <div className="checkpoint-result__actions">
        {onResubmit ? (
          <button
            tabIndex={0}
            type="button"
            onClick={onResubmit}
            className="checkpoint-result__primary"
          >
            <RotateCcwIcon aria-hidden="true" />
            Resubmit grade
          </button>
        ) : null}
        <button tabIndex={0} type="button" onClick={onDone}>
          {unrecorded
            ? 'Back to learning'
            : result.passed
              ? 'Continue'
              : `Review ${courseTitle} lessons`}
          {result.passed && !unrecorded ? <ArrowRightIcon aria-hidden="true" /> : null}
        </button>
        <button tabIndex={0} type="button" onClick={onRetry}>
          <RotateCcwIcon aria-hidden="true" />
          Try again
        </button>
        {missedQuestions.length ? (
          <button
            tabIndex={0}
            type="button"
            onClick={onRetryMissed}
            className="checkpoint-result__primary"
          >
            Retry missed only
          </button>
        ) : null}
      </div>
    </div>
  );
}
