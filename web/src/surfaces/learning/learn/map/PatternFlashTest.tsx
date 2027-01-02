import { useState } from 'react';
import {
  ArrowRightIcon,
  CheckCircle2Icon,
  RotateCcwIcon,
  XCircleIcon,
  ZapIcon,
} from 'lucide-react';
import { PATTERN_FLASH_QUESTIONS } from '@/domain/learn/patternTemplatesMultiLang';
import { cn } from '@/lib/utils/cn';

export interface PatternFlashTestProps {
  readonly onInspectPattern: (resultId: string) => void;
}

/**
 * Rapid-fire Pattern Recognition Flash-Test: read a 1-line interview prompt
 * + constraint bound and pick the optimal algorithmic pattern under pressure.
 */
export function PatternFlashTest({ onInspectPattern }: PatternFlashTestProps) {
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [answered, setAnswered] = useState(0);

  const q = PATTERN_FLASH_QUESTIONS[index % PATTERN_FLASH_QUESTIONS.length]!;
  const isCorrect = picked === q.correctResultId;

  const choose = (resultId: string) => {
    if (picked !== null) return;
    setPicked(resultId);
    setAnswered((prev) => prev + 1);
    if (resultId === q.correctResultId) setScore((prev) => prev + 1);
  };

  const next = () => {
    setPicked(null);
    setIndex((prev) => (prev + 1) % PATTERN_FLASH_QUESTIONS.length);
  };

  const reset = () => {
    setIndex(0);
    setPicked(null);
    setScore(0);
    setAnswered(0);
  };

  return (
    <section
      data-testid="pattern-flash-test"
      aria-label="Pattern recognition flash test"
      className="space-y-3 rounded-lg border border-accent/35 bg-surface-100 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ZapIcon className="size-4 text-accent" aria-hidden="true" />
          <h3 className="m-0 text-sm font-semibold text-ink">Pattern Recognition Flash-Test</h3>
          <span className="rounded border border-edge bg-panel2 px-2 py-0.5 font-mono text-xs tabular-nums text-ink2">
            {index + 1}/{PATTERN_FLASH_QUESTIONS.length}
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="font-mono tabular-nums text-ink2">
            Score:{' '}
            <strong className="text-ink">
              {score}/{answered}
            </strong>
          </span>
          {answered > 0 ? (
            <button
              tabIndex={0}
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1 rounded border border-edge bg-studio px-2 py-0.5 text-xs text-ink2 hover:text-ink"
            >
              <RotateCcwIcon className="size-3" aria-hidden="true" /> Reset
            </button>
          ) : null}
        </div>
      </div>

      <div className="rounded-md border border-border-muted bg-studio p-3">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-ink3">Interview Prompt</span>
          <span className="rounded border border-accent/30 bg-accent-bg px-2 py-0.5 font-mono text-xs font-semibold text-accent">
            {q.constraint}
          </span>
        </div>
        <p className="m-0 text-sm font-medium text-ink">{q.prompt}</p>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {q.options.map((option) => {
          const chosen = picked === option.resultId;
          const right = option.resultId === q.correctResultId;
          return (
            <button
              key={option.resultId}
              tabIndex={0}
              type="button"
              disabled={picked !== null}
              onClick={() => choose(option.resultId)}
              className={cn(
                'flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors',
                picked === null
                  ? 'border-edge bg-bg text-ink hover:border-accent/50'
                  : right
                    ? 'border-good/45 bg-goodbg text-good'
                    : chosen
                      ? 'border-bad/45 bg-badbg text-bad'
                      : 'border-edge bg-bg/50 text-ink3',
              )}
            >
              <span>{option.label}</span>
              {picked !== null && right ? (
                <CheckCircle2Icon className="size-4 shrink-0" aria-hidden="true" />
              ) : null}
              {picked !== null && chosen && !right ? (
                <XCircleIcon className="size-4 shrink-0" aria-hidden="true" />
              ) : null}
            </button>
          );
        })}
      </div>

      {picked !== null ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-edge bg-panel2/60 p-3 text-xs">
          <div className="min-w-0 flex-1 space-y-0.5">
            <strong className={isCorrect ? 'text-good' : 'text-bad'}>
              {isCorrect ? 'Spot on!' : 'Close — check the invariant:'}
            </strong>
            <p className="m-0 text-ink2">{q.why}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              tabIndex={0}
              type="button"
              onClick={() => onInspectPattern(q.correctResultId)}
              className="rounded-md border border-edge bg-panel px-2.5 py-1.5 text-xs font-medium text-ink hover:border-accent/50"
            >
              Open template
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={next}
              className="inline-flex items-center gap-1 rounded-md bg-primary-solid px-2.5 py-1.5 text-xs font-semibold text-primary-solid-foreground"
            >
              <span>Next prompt</span>
              <ArrowRightIcon className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
