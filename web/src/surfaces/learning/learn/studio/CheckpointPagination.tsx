import { ArrowLeftIcon, ArrowRightIcon, CheckCircle2Icon } from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';

export function CheckpointPagination({
  index,
  total,
  answers,
  completedCount,
  onClear,
  onFlagAndNext,
  goTo,
  submit,
}: {
  index: number;
  total: number;
  answers: readonly (number | null)[];
  completedCount: number;
  onClear: () => void;
  onFlagAndNext: () => void;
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
        <button
          tabIndex={isFirst ? -1 : 0}
          type="button"
          onClick={() => goTo(0)}
          disabled={isFirst}
        >
          First
        </button>
        <button
          tabIndex={isFirst ? -1 : 0}
          type="button"
          onClick={() => goTo(index - 1)}
          disabled={isFirst}
        >
          <ArrowLeftIcon aria-hidden="true" />
          Previous
        </button>
        <select
          aria-label="Jump to question"
          value={index}
          onChange={(event) => goTo(Number(event.target.value))}
        >
          {answers.map((answer, choiceIndex) => (
            <option key={choiceIndex} value={choiceIndex}>
              {choiceIndex + 1} / {total}
              {answer == null ? '' : ' ✓'}
            </option>
          ))}
        </select>
        {isLast ? (
          <button
            tabIndex={!allAnswered ? -1 : 0}
            type="button"
            onClick={submit}
            disabled={!allAnswered}
            className="checkpoint-pagination__primary"
          >
            Submit checkpoint
            <CheckCircle2Icon aria-hidden="true" />
          </button>
        ) : (
          <button
            tabIndex={0}
            type="button"
            onClick={() => goTo(index + 1)}
            className="checkpoint-pagination__primary"
          >
            Next
            <ArrowRightIcon aria-hidden="true" />
          </button>
        )}
      </nav>
      <div className="checkpoint-question__footer">
        {answers[index] != null && (
          <button
            tabIndex={0}
            type="button"
            className="checkpoint-question__jump"
            onClick={onClear}
          >
            Clear answer
          </button>
        )}
        {!isLast && (
          <button
            tabIndex={0}
            type="button"
            className="checkpoint-question__jump"
            onClick={onFlagAndNext}
          >
            Flag and continue
          </button>
        )}
        <p className="checkpoint-question__hint" aria-live="polite">
          {allAnswered
            ? 'All questions answered. Review your choices before submitting.'
            : `${countLabel(total - completedCount, 'question')} remaining.`}
        </p>
        {nextUnanswered >= 0 ? (
          <button
            tabIndex={0}
            type="button"
            className="checkpoint-question__jump"
            onClick={() => goTo(nextUnanswered)}
          >
            Next unanswered
            <ArrowRightIcon aria-hidden size={14} />
          </button>
        ) : allAnswered && !isLast ? (
          <button
            tabIndex={0}
            type="button"
            className="checkpoint-question__jump"
            onClick={() => goTo(total - 1)}
          >
            Go to final question
            <ArrowRightIcon aria-hidden size={14} />
          </button>
        ) : null}
      </div>
    </>
  );
}
