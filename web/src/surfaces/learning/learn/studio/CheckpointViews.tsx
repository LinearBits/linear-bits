import { useEffect, type RefObject } from 'react';
import {
  ArrowRightIcon,
  BookmarkIcon,
  CheckCircle2Icon,
  CircleAlertIcon,
  CircleIcon,
  RotateCcwIcon,
  SparklesIcon,
} from 'lucide-react';
import { plural } from '@/lib/utils/plural';
import type { Item } from '@/content/types';
import type { CheckpointDef } from '@/content/checkpoints/types';
import type { CheckpointResult, drawQuestions } from '@/lib/quiz/checkpoint';
import { QuizChoiceLabel } from '@/components/shared/QuizChoiceLabel';
import { hasDuplicateQuizChoiceHeadlines } from '@/lib/quiz';
import { QuizCodeBlock } from '@/components/shared/QuizCodeBlock';
import type { AiCoachPanelProps } from '@/surfaces/learning/learn/ai/AiCoachPanel';
import { AiCoachPopover } from '@/surfaces/learning/learn/ai/AiCoachPopover';
import { useAiCoachAvailable } from '@/surfaces/learning/learn/ai/useAiCoachAvailable';
import { cn } from '@/lib/utils/cn';
import { Meter } from '@linearbits/design/components';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { RouteFallback } from '@/shell/RouteFallback';
import { CheckpointPagination } from './CheckpointPagination';
import { CheckpointResultCard as ResultCard } from './CheckpointResultCard';

type CheckpointQuestion = ReturnType<typeof drawQuestions>[number];

function CheckpointCoachEntry({
  item,
  wrongAnswers,
}: {
  item: Item;
  wrongAnswers: NonNullable<AiCoachPanelProps['wrongAnswers']>;
}) {
  const coachAvailable = useAiCoachAvailable();
  if (!coachAvailable) return null;
  return (
    <AiCoachPopover item={item} context="checkpoint" wrongAnswers={wrongAnswers} align="center" />
  );
}

function CheckpointState({
  title,
  detail,
  onDone,
  retryLabel,
  onRetry,
}: {
  title: string;
  detail: string;
  onDone: () => void;
  retryLabel?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="checkpoint-surface">
      <div className="checkpoint-state" role="alert">
        <CircleAlertIcon aria-hidden="true" />
        <h1>{title}</h1>
        <p>{detail}</p>
        {onRetry ? (
          <button tabIndex={0} type="button" onClick={onRetry}>
            <RotateCcwIcon aria-hidden="true" /> {retryLabel ?? 'Retry'}
          </button>
        ) : null}
        <button tabIndex={0} type="button" onClick={onDone}>
          Back to learning
        </button>
      </div>
    </div>
  );
}

export function CheckpointGuideAside({
  checkpoint,
  courseTitle,
  activeQuestions,
  totalQuestions,
  completedCount,
  answers,
  index,
  result,
  resultUnrecorded,
  gradingPending,
  questionStage,
  flaggedQuestionIds,
  unverifiedRecord,
  onGoTo,
  onJumpToNextFlagged,
}: {
  checkpoint: CheckpointDef;
  courseTitle: string;
  activeQuestions: readonly CheckpointQuestion[];
  totalQuestions: number;
  completedCount: number;
  answers: ReadonlyArray<number | null>;
  index: number;
  result: CheckpointResult | null;
  resultUnrecorded: boolean;
  gradingPending: boolean;
  questionStage: boolean;
  flaggedQuestionIds: ReadonlySet<string>;
  unverifiedRecord: boolean;
  onGoTo: (index: number) => void;
  onJumpToNextFlagged: () => void;
}) {
  return (
    <aside className="checkpoint-guide" aria-label="Checkpoint progress">
      <div className="checkpoint-guide__eyebrow">
        <SparklesIcon aria-hidden="true" /> Knowledge check
      </div>
      <h1>{checkpoint.title}</h1>
      <p>
        {courseTitle} · {activeQuestions.length}
        {activeQuestions.length === totalQuestions ? '' : ' focused'}{' '}
        {plural(activeQuestions.length, 'question')}
      </p>

      <div className="checkpoint-guide__progress">
        <span>Progress</span>
        <strong>
          {completedCount}/{activeQuestions.length}
        </strong>
      </div>
      <Meter
        value={completedCount}
        max={activeQuestions.length}
        tone={result?.passed && !resultUnrecorded ? 'good' : 'accent'}
        height={7}
        label="Checkpoint progress"
      />

      <ol className="checkpoint-guide__steps" aria-label="Question progress">
        {activeQuestions.map((question, questionIndex) => {
          const answered = answers[questionIndex] != null;
          const current = !result && questionIndex === index;
          const flagged = flaggedQuestionIds.has(question.id);
          return (
            <li
              key={question.id}
              data-flagged={flagged ? 'true' : undefined}
              className={cn(
                answered && 'checkpoint-guide__step--done',
                current && 'checkpoint-guide__step--current',
              )}
            >
              <button
                tabIndex={!questionStage ? -1 : 0}
                type="button"
                onClick={() => onGoTo(questionIndex)}
                disabled={!questionStage}
                aria-current={current ? 'step' : undefined}
                aria-label={`Go to question ${questionIndex + 1}${answered ? ', answered' : ''}${flagged ? ', flagged' : ''}`}
              >
                {flagged ? <BookmarkIcon className="checkpoint-guide__flag" aria-hidden /> : null}
                {answered ? (
                  <CheckCircle2Icon aria-hidden="true" />
                ) : (
                  <CircleIcon aria-hidden="true" />
                )}
                <span>{questionIndex + 1}</span>
              </button>
            </li>
          );
        })}
      </ol>
      {questionStage && flaggedQuestionIds.size > 0 ? (
        <button
          tabIndex={0}
          type="button"
          data-testid="checkpoint-jump-flagged"
          onClick={onJumpToNextFlagged}
          className="checkpoint-guide__jump"
        >
          <BookmarkIcon className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          <span>Jump to flagged ({flaggedQuestionIds.size})</span>
        </button>
      ) : null}

      {unverifiedRecord && !result ? (
        <p className="checkpoint-guide__unverified" data-testid="checkpoint-unverified">
          <strong>Unverified — retake to save.</strong> This score was kept on this device before
          sign-in and your account could not grade it, so it does not count.
        </p>
      ) : null}

      <div className="checkpoint-guide__tip">
        <strong>
          {result
            ? resultUnrecorded
              ? 'Not recorded yet'
              : 'Checkpoint complete'
            : 'Trust your reasoning'}
        </strong>
        <span>
          {result
            ? resultUnrecorded
              ? gradingPending
                ? 'Grading this attempt again.'
                : 'Resubmit to save this attempt.'
              : 'Use the result to choose your next review.'
            : 'Pick the strongest explanation and keep moving.'}
        </span>
      </div>
    </aside>
  );
}

export function CheckpointQuestionForm({
  promptId,
  groupName,
  questionRef,
  question,
  index,
  total,
  answers,
  completedCount,
  flagged,
  onToggleFlag,
  onPick,
  onGoTo,
  onSubmit,
}: {
  promptId: string;
  groupName: string;
  questionRef: RefObject<HTMLLegendElement | null>;
  question: CheckpointQuestion;
  index: number;
  total: number;
  answers: Array<number | null>;
  completedCount: number;
  flagged: boolean;
  onToggleFlag: () => void;
  onPick: (choiceIndex: number | null) => void;
  onGoTo: (index: number) => void;
  onSubmit: () => void;
}) {
  return (
    <div className="checkpoint-question">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span id={`${promptId}-count`} className="checkpoint-question__count" role="status">
          Question {index + 1} of {total}
        </span>
        <button
          tabIndex={0}
          type="button"
          data-testid="checkpoint-flag-toggle"
          aria-pressed={flagged}
          onClick={onToggleFlag}
          className={cn(
            'checkpoint-question__flag inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium transition-colors',
            flagged
              ? 'border-accent bg-accent/10 text-accent'
              : 'border-edge bg-panel2 text-ink3 hover:border-accent hover:text-ink',
          )}
        >
          <BookmarkIcon className="h-3 w-3" aria-hidden="true" />
          <span>{flagged ? 'Flagged' : 'Flag for review'}</span>
        </button>
      </div>
      <fieldset aria-describedby={`${promptId}-count`}>
        <legend id={promptId} ref={questionRef} tabIndex={-1}>
          {question.prompt}
        </legend>
        {question.promptCode?.trim() ? (
          <QuizCodeBlock code={question.promptCode} language={question.language} size="prompt" />
        ) : null}
        <div className="checkpoint-choices">
          {(() => {
            const showChoiceDetail = hasDuplicateQuizChoiceHeadlines(
              question.choices.map((item) => item.label),
            );
            return question.choices.map((choice, choiceIndex) => {
              const selected = answers[index] === choiceIndex;
              return (
                <label
                  key={choiceIndex}
                  className={cn('checkpoint-choice', selected && 'checkpoint-choice--selected')}
                >
                  <input
                    type="radio"
                    name={groupName}
                    value={choiceIndex}
                    checked={selected}
                    onChange={() => onPick(choiceIndex)}
                  />
                  <span className="min-w-0 flex-1">
                    <QuizChoiceLabel
                      label={choice.label}
                      showDetail={answers[index] != null || showChoiceDetail}
                    />
                    {choice.code?.trim() ? (
                      <QuizCodeBlock
                        code={choice.code}
                        language={question.language}
                        size="choice"
                      />
                    ) : null}
                  </span>
                  <ArrowRightIcon aria-hidden="true" />
                </label>
              );
            });
          })()}
        </div>
      </fieldset>

      <CheckpointPagination
        index={index}
        total={total}
        answers={answers}
        completedCount={completedCount}
        onClear={() => {
          onPick(null);
          questionRef.current?.focus();
        }}
        onFlagAndNext={() => {
          if (!flagged) onToggleFlag();
          onGoTo(index + 1);
        }}
        goTo={onGoTo}
        submit={onSubmit}
      />
    </div>
  );
}

export function CheckpointStageStatus({
  gradeUnavailable,
  gradeUnavailableReason,
  gradingPending,
  gradeFailed,
  gradeRefusal,
  isPatternQuest,
  onRetryGrading,
  onResubmitGrade,
}: {
  gradeUnavailable: boolean;
  gradeUnavailableReason: 'sign-in' | 'plan' | null;
  gradingPending: boolean;
  gradeFailed: boolean;
  gradeRefusal: string | null;
  isPatternQuest: boolean;
  onRetryGrading: () => void;
  onResubmitGrade: () => void;
}) {
  if (gradeUnavailable) {
    return (
      <div className="checkpoint-result" role="alert">
        <CircleAlertIcon aria-hidden="true" />
        <h2>
          {gradeUnavailableReason === 'plan'
            ? `Plan access is needed to grade this ${isPatternQuest ? 'quest' : 'checkpoint'}`
            : 'Connect to grade this checkpoint'}
        </h2>
        <p>
          {gradeUnavailableReason === 'plan'
            ? 'Your selected answers are still here. Check your plan, then retry grading.'
            : 'This checkpoint is graded on the server. Sign in or reconnect, then retry grading. Your selected answers are still here.'}
        </p>
        <button
          tabIndex={0}
          type="button"
          className="checkpoint-result__primary"
          onClick={onRetryGrading}
        >
          Retry grading
        </button>
      </div>
    );
  }
  if (gradingPending) {
    return (
      <div className="checkpoint-result" role="status" aria-busy="true">
        <SparklesIcon aria-hidden="true" />
        <h2>Grading checkpoint</h2>
        <p>Your answers are being checked against the published answer key.</p>
      </div>
    );
  }
  if (gradeFailed) {
    return (
      <div className="checkpoint-result" role="alert">
        <CircleAlertIcon aria-hidden="true" />
        <h2>
          {isPatternQuest ? 'Pattern Quest could not be graded' : 'Checkpoint could not be graded'}
        </h2>
        <p>
          {gradeRefusal ?? 'Your selected answers are still here. Try grading this attempt again.'}
        </p>
        <button
          tabIndex={0}
          type="button"
          className="checkpoint-result__primary"
          onClick={onResubmitGrade}
        >
          <RotateCcwIcon aria-hidden="true" />
          {isPatternQuest ? 'Retry grading' : 'Resubmit grade'}
        </button>
      </div>
    );
  }
  return null;
}

export function CheckpointResultPanel({
  item,
  result,
  resultUnsaved,
  missedPractice,
  courseTitle,
  checkpointTitle,
  isPatternQuest,
  missedQuestions,
  allQuestions,
  gradeFailed,
  coachResultReady,
  onRetry,
  onRetryMissed,
  onDone,
  onResubmit,
}: {
  item: Item;
  result: CheckpointResult;
  resultUnsaved: boolean;
  missedPractice: boolean;
  courseTitle: string;
  checkpointTitle: string;
  isPatternQuest: boolean;
  missedQuestions: Parameters<typeof ResultCard>[0]['missedQuestions'];
  allQuestions: Parameters<typeof ResultCard>[0]['allQuestions'];
  gradeFailed: boolean;
  coachResultReady: boolean;
  onRetry: () => void;
  onRetryMissed: () => void;
  onDone: () => void;
  onResubmit: () => void;
}) {
  return (
    <div className="flex w-full flex-col items-center gap-4">
      <ResultCard
        result={result}
        unsaved={resultUnsaved && !missedPractice}
        courseTitle={courseTitle}
        title={checkpointTitle}
        practiceOnly={isPatternQuest || missedPractice}
        missedPractice={missedPractice}
        missedQuestions={missedQuestions}
        {...(allQuestions !== undefined ? { allQuestions } : {})}
        onRetry={onRetry}
        onRetryMissed={onRetryMissed}
        onDone={onDone}
        {...(gradeFailed ? { onResubmit } : {})}
      />
      {coachResultReady ? (
        <CheckpointCoachEntry
          item={item}
          wrongAnswers={missedQuestions.map(({ question, selectedIndex, questionNumber }) => ({
            questionId: question.id,
            selectedChoiceIndex: selectedIndex,
            questionNumber,
          }))}
        />
      ) : null}
    </div>
  );
}

export function CheckpointLoadGuard({
  loading,
  loadError,
  hasCheckpoint,
  hasQuestions,
  invalidQuestions,
  onDone,
  onRetry,
}: {
  loading: boolean;
  loadError: string | null;
  hasCheckpoint: boolean;
  hasQuestions: boolean;
  invalidQuestions: boolean;
  onDone: () => void;
  onRetry: () => void;
}) {
  if (loading) {
    return (
      <div className="checkpoint-surface" aria-busy="true">
        <h1 className="sr-only">Loading checkpoint</h1>
        <RouteFallback variant="checkpoint" label="Loading checkpoint" />
      </div>
    );
  }
  if (loadError) {
    return (
      <CheckpointState
        title="Checkpoint could not be refreshed"
        detail="We could not load this checkpoint's questions. Try again in a moment."
        onDone={onDone}
        retryLabel="Retry checkpoint"
        onRetry={onRetry}
      />
    );
  }
  if (!hasCheckpoint) {
    return (
      <CheckpointState
        title="Checkpoint unavailable"
        detail="This checkpoint is not available yet. Return to the course and choose another lesson."
        onDone={onDone}
      />
    );
  }
  if (!hasQuestions) {
    return (
      <CheckpointState
        title="No questions available"
        detail="This checkpoint has no published questions yet. Your progress has not been changed."
        onDone={onDone}
      />
    );
  }
  if (invalidQuestions) {
    return (
      <CheckpointState
        title="Checkpoint needs attention"
        detail="One or more questions are incomplete, so this attempt cannot be scored safely. Your progress has not been changed."
        onDone={onDone}
      />
    );
  }
  return null;
}

export function useCheckpointKeyNav({
  attemptOpen,
  questionStage,
  index,
  questionCount,
  completedCount,
  setIndex,
}: {
  attemptOpen: boolean;
  questionStage: boolean;
  index: number;
  questionCount: number;
  completedCount: number;
  setIndex: (next: number) => void;
}) {
  useEffect(() => {
    if (!attemptOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.shiftKey) return;
      const step =
        event.key === 'ArrowLeft' || event.key === '['
          ? -1
          : event.key === 'ArrowRight' || event.key === ']'
            ? 1
            : 0;
      if (step === 0 || isEditableTarget(event.target)) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      const next = index + step;
      if (questionStage && next >= 0 && next < questionCount) {
        event.preventDefault();
        setIndex(next);
      } else if (completedCount > 0) {
        event.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [attemptOpen, completedCount, index, questionCount, questionStage, setIndex]);
}
