import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  BrainIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  LightbulbIcon,
  XIcon,
} from 'lucide-react';
import { QuizChoiceLabel } from '@/components/shared/QuizChoiceLabel';
import { hasDuplicateQuizChoiceHeadlines } from '@/lib/quiz';
import type { Item } from '@/content/types';
import { QUIZ_CORRECT_MS, QUIZ_WRONG_MS } from '@/lib/quiz';
import { cn } from '@/lib/utils/cn';
import { CompanyInterviewTags } from '@/surfaces/learning/learn/problems/company-tags';
import { useProgressPort } from '@/store/study';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { Confetti } from './deckCardChrome';
import { retryNudge } from './retryNudge';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

interface QuizFrameChoice {
  label: string;
}

/**
 * Data-structure image-quiz chrome: double-tap lock, correct/wrong timers,
 * reachable question dots, explanation, and sticky footer.
 */
export function MobileQuizFrame({
  cardKey,
  quizRunSeed,
  quizAttempt,
  item,
  summary,
  prompt,
  explain,
  choices,
  answer,
  media,
  qIndex,
  qCount,
  furthestQIndex,
  onAnswered,
  onAdvance,
  onRestartQuiz,
  onNavLockChange,
  onPrev,
  onNext,
  canPrev,
  canNext,
  onGoToQuestion,
}: {
  /** Card key + run seed + attempt: any change resets the answer state. */
  cardKey: string;
  quizRunSeed: number;
  quizAttempt: number;
  item: Item;
  summary?: string | undefined;
  prompt: string;
  explain?: string | undefined;
  choices: readonly QuizFrameChoice[];
  answer: number;
  media?: ReactNode;
  qIndex: number;
  qCount: number;
  /** Furthest 1-based question reached in this run; dots stay reachable up to it. */
  furthestQIndex?: number | undefined;
  onAnswered: (correct: boolean) => void;
  onAdvance: () => void;
  onRestartQuiz: () => void;
  onNavLockChange?: ((locked: boolean) => void) | undefined;
  onPrev: () => void;
  onNext: () => void;
  canPrev: boolean;
  canNext: boolean;
  onGoToQuestion: (qIndex: number) => void;
}) {
  const progress = useProgressPort();
  const { canSave: canSaveProgress } = usePersonalizationAccess();
  const [picked, setPicked] = useState<number | null>(null);
  const answered = picked !== null;
  const isCorrect = picked === answer;
  const attempt = Math.max(1, quizAttempt + 1);
  const timer = useRef<number | null>(null);
  const aliveRef = useRef(true);
  const pickedRef = useRef(false); // synchronous lock — blocks rapid double-taps before re-render

  // Reset when the question changes (deck reuses this component across cards).
  useEffect(() => {
    aliveRef.current = true;
    pickedRef.current = false;
    setPicked(null);
    onNavLockChange?.(false);
    return () => {
      aliveRef.current = false;
      onNavLockChange?.(false);
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [cardKey, quizRunSeed, quizAttempt, onNavLockChange]);

  const choose = (idx: number) => {
    if (pickedRef.current || answered) return;
    pickedRef.current = true;
    const correct = idx === answer;
    setPicked(idx);
    if (canSaveProgress) progress.recordAttempt(item.id, correct);
    if (!correct && canSaveProgress) {
      progress.logMistake({
        problemId: item.id,
        problemTitle: item.title,
        prompt,
        picked: choices[idx]?.label ?? '',
        answer: choices[answer]?.label ?? '',
      });
    }
    onAnswered(correct);
    if (!correct) onNavLockChange?.(true);
    timer.current = window.setTimeout(
      () => {
        if (!aliveRef.current) return;
        onNavLockChange?.(false);
        if (correct) onAdvance();
        else onRestartQuiz();
      },
      correct ? QUIZ_CORRECT_MS : QUIZ_WRONG_MS,
    );
  };

  const skipWait = () => {
    if (!answered) return;
    if (timer.current) window.clearTimeout(timer.current);
    onNavLockChange?.(false);
    if (isCorrect) onAdvance();
    else onRestartQuiz();
  };

  const leaveQuestion = () => {
    if (timer.current) window.clearTimeout(timer.current);
    onNavLockChange?.(false);
    onNext();
  };

  const goBack = () => {
    if (timer.current) window.clearTimeout(timer.current);
    onNavLockChange?.(false);
    onPrev();
  };

  return (
    <div className="mobile-card-shell ws-scroll relative flex flex-1 flex-col overflow-y-auto px-5 pt-4">
      {answered && isCorrect && <Confetti />}

      {/* Header: title + summary + progress dots */}
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <span className="text-[length:var(--fs-tight)] font-semibold uppercase tracking-[0.16em] text-ink3">
            {item.title}
          </span>
          <CompanyInterviewTags problem={item} compact maxVisible={2} className="mt-1" />
          {summary && (
            <p className="mt-0.5 text-[length:var(--fs-tight)] leading-snug text-ink3 line-clamp-2">
              {summary}
            </p>
          )}
        </div>
        <span
          className="ml-2 mt-0.5 inline-flex shrink-0 flex-wrap items-center justify-end gap-1.5"
          aria-label={`Question ${qIndex} of ${qCount}`}
        >
          {quizAttempt > 0 && (
            <span className="inline-flex items-center rounded-full bg-panel2 px-2 py-0.5 text-[length:var(--fs-2xs)] font-medium text-ink3">
              Attempt {attempt}
            </span>
          )}
          {Array.from({ length: qCount }, (_, i) => {
            const active = i === qIndex - 1;
            // Reachability follows the furthest question of the RUN, not the
            // viewed card — stepping back to review must not lock the dots
            // ahead of it.
            const maxReached = Math.max(qIndex, furthestQIndex ?? qIndex);
            const reachable = i + 1 <= maxReached;
            return (
              <button
                tabIndex={!reachable ? -1 : 0}
                key={i}
                type="button"
                data-noswipe
                onClick={() => {
                  if (reachable) onGoToQuestion(i + 1);
                }}
                disabled={!reachable}
                aria-label={`Go to question ${i + 1}`}
                aria-current={active ? 'step' : undefined}
                className="grid min-h-[24px] place-items-center rounded-full px-1 disabled:cursor-default"
              >
                <span
                  aria-hidden
                  className="block rounded-full transition-all"
                  style={{
                    width: active ? 16 : 6,
                    height: 6,
                    background: active
                      ? 'var(--accent)'
                      : i + 1 < maxReached
                        ? 'var(--good)'
                        : 'var(--border-strong)',
                  }}
                />
              </button>
            );
          })}
        </span>
      </div>

      {/* Coaching nudge on retry */}
      {quizAttempt > 0 && !answered && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-accentbg bg-accentbg/60 px-3 py-2">
          <LightbulbIcon className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          <p className="text-[length:var(--fs-xs)] leading-snug text-accent">
            {retryNudge(quizAttempt)}
          </p>
        </div>
      )}

      {media}

      <div className="mt-4 flex items-start gap-2.5">
        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-2xl bg-accent text-[var(--accent-contrast)] shadow-theme-sm">
          <BrainIcon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[length:var(--fs-xl)] font-semibold leading-snug tracking-tight text-ink">
            {prompt}
          </h2>
        </div>
      </div>

      <div
        className="mt-4 flex flex-col gap-2.5"
        role="radiogroup"
        aria-label="Quiz answer options"
      >
        {(() => {
          const showChoiceDetail = hasDuplicateQuizChoiceHeadlines(
            choices.map((item) => item.label),
          );
          return choices.map((c, i) => {
            const showCorrect = answered && i === answer;
            const showWrong = answered && i === picked && i !== answer;
            const choiceState = showCorrect
              ? 'correct'
              : showWrong
                ? 'wrong'
                : answered
                  ? 'dim'
                  : 'idle';
            return (
              <button
                tabIndex={answered ? -1 : 0}
                key={`${c.label}-${i}`}
                type="button"
                role="radio"
                aria-checked={picked === i}
                disabled={answered}
                onClick={() => choose(i)}
                className={cn(
                  'mobile-choice flex items-start gap-3 rounded-2xl border px-3.5 py-3 text-left shadow-theme-sm transition-all',
                  !answered && 'border-edge bg-panel/85 active:scale-[0.97] hover:border-accent/40',
                  showCorrect && 'mobile-choice-correct border-good bg-goodbg',
                  showWrong && 'mobile-choice-wrong border-bad bg-badbg',
                  answered &&
                    !showCorrect &&
                    !showWrong &&
                    'mobile-choice-dim border-edge/70 opacity-60',
                )}
              >
                <span
                  className={cn(
                    'grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[length:var(--fs-sm)] font-bold',
                    showCorrect && 'bg-good text-[var(--good-contrast)]',
                    showWrong && 'bg-bad text-[var(--bad-contrast)]',
                    !showCorrect && !showWrong && 'bg-panel2 text-ink2',
                  )}
                >
                  {showCorrect ? (
                    <CheckIcon className="h-4 w-4" />
                  ) : showWrong ? (
                    <XIcon className="h-4 w-4" />
                  ) : (
                    LETTERS[i]
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <QuizChoiceLabel
                    label={c.label}
                    size="mobile"
                    state={choiceState}
                    showDetail={answered || showChoiceDetail}
                  />
                </span>
              </button>
            );
          });
        })()}
      </div>

      {answered && (
        <div
          key={`explain-${picked}`}
          className={cn(
            'mobile-explain mt-4 rounded-2xl border px-3.5 py-3',
            isCorrect
              ? 'mobile-choice-correct border-good bg-goodbg/50'
              : 'mobile-choice-wrong border-bad bg-badbg/45',
          )}
          role="status"
          aria-live="polite"
        >
          <div
            className={cn(
              'flex items-center gap-1.5 text-[length:var(--fs-tight)] font-semibold uppercase tracking-wide',
              isCorrect ? 'text-good' : 'text-bad',
            )}
          >
            {isCorrect ? (
              <CheckIcon className="h-3.5 w-3.5" />
            ) : (
              <LightbulbIcon className="h-3.5 w-3.5" />
            )}
            {/* Don't promise a reason the content doesn't ship. */}
            {isCorrect
              ? 'Correct'
              : explain?.trim()
                ? 'Start over — here’s why'
                : 'Not quite — starting over'}
          </div>
          {explain?.trim() ? (
            <p className="mt-1 text-[length:var(--fs)] leading-relaxed text-ink2">{explain}</p>
          ) : !isCorrect ? (
            <p className="mt-1 text-[length:var(--fs)] leading-relaxed text-ink2">
              The correct answer is highlighted above.
            </p>
          ) : null}
        </div>
      )}

      <div className="mt-auto" />

      <div
        className="sticky bottom-0 -mx-5 flex shrink-0 items-center gap-2 border-t border-edge/60 bg-[var(--surface-glass)] px-5 py-3 backdrop-blur-xl"
        data-noswipe
      >
        <button
          tabIndex={!canPrev ? -1 : 0}
          type="button"
          onClick={goBack}
          disabled={!canPrev}
          className="inline-flex flex-1 items-center justify-center gap-1 rounded-full border border-edge bg-panel/80 px-4 py-2.5 text-[length:var(--fs-sm)] font-medium text-ink2 shadow-theme-sm transition hover:-translate-y-0.5 hover:text-ink hover:shadow-theme-md disabled:translate-y-0 disabled:opacity-35"
        >
          <ChevronLeftIcon className="h-4 w-4" />
          Back
        </button>
        <button
          tabIndex={!answered || (!canNext && !isCorrect) ? -1 : 0}
          type="button"
          onClick={answered && !isCorrect ? skipWait : leaveQuestion}
          disabled={!answered || (!canNext && !isCorrect)}
          className="inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-accent px-4 py-2.5 text-[length:var(--fs-sm)] font-semibold text-[var(--accent-contrast)] shadow-theme-sm transition hover:-translate-y-0.5 hover:shadow-theme-md disabled:translate-y-0 disabled:opacity-35"
        >
          {answered && !isCorrect ? 'Retry' : 'Next'}
          <ChevronRightIcon className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
