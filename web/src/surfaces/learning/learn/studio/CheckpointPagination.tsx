import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';

export function CheckpointPagination({
  index,
  total,
  answers,
  completedCount,
  goTo,
  submit,
}: {
  index: number;
  total: number;
  answers: readonly (number | null)[];
  completedCount: number;
  goTo: (nextIndex: number) => void;
  submit: () => void;
}) {
  const allAnswered = completedCount === total;
  const isFirst = index === 0;
  const isLast = index === total - 1;
  const nextOpenIndex = answers.findIndex((answer, i) => answer == null && i > index);
  const nextUnanswered =
    nextOpenIndex < 0
      ? answers.findIndex((answer, i) => answer == null && i < index)
      : nextOpenIndex;

  return (
    <>
      <nav className="checkpoint-pagination" aria-label="Question navigation">
        <button type="button" onClick={() => goTo(0)} disabled={isFirst}>
          First
        </button>
        <button type="button" onClick={() => goTo(index - 1)} disabled={isFirst}>
          <ArrowLeft aria-hidden="true" />
          Previous
        </button>
        <span aria-live="off">
          {index + 1} / {total}
        </span>
        {isLast ? (
          <button
            type="button"
            onClick={submit}
            disabled={!allAnswered}
            className="checkpoint-pagination__primary"
          >
            Submit checkpoint
            <CheckCircle2 aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => goTo(index + 1)}
            className="checkpoint-pagination__primary"
          >
            Next
            <ArrowRight aria-hidden="true" />
          </button>
        )}
      </nav>
      <div className="checkpoint-question__footer">
        <p className="checkpoint-question__hint" aria-live="polite">
          {allAnswered
            ? 'All questions answered. Review your choices before submitting.'
            : `${countLabel(total - completedCount, 'question')} remaining.`}
        </p>
        {nextUnanswered >= 0 ? (
          <button
            type="button"
            className="checkpoint-question__jump"
            onClick={() => goTo(nextUnanswered)}
          >
            Next unanswered
            <ArrowRight aria-hidden size={14} />
          </button>
        ) : allAnswered && !isLast ? (
          <button
            type="button"
            className="checkpoint-question__jump"
            onClick={() => goTo(total - 1)}
          >
            Go to final question
            <ArrowRight aria-hidden size={14} />
          </button>
        ) : null}
      </div>
    </>
  );
}
