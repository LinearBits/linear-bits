import { useCallback, useState } from 'react';

import { closeOverlay, openOverlay, useOverlayClaim } from '@/lib/navigation/overlayRoute';
import { cn } from '@/lib/utils/cn';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';

import type { NotebookQuizQuestion } from './notebookLessonContent';
import { NotebookQuizDialog } from './NotebookQuizDialog';
import { readNotebookQuizRecord, slipsLabel, type NotebookQuizRecord } from './notebookQuizModel';
import { NotebookQuizMark } from './NotebookScene';
import { countLabel } from '@/lib/utils/plural';

type NotebookQuizChipButtonProps = {
  badge: string;
  aced?: boolean;
  open?: boolean;
  onClick: () => void;
  className?: string | undefined;
};

/** Pink masthead control — shared look for lesson and problem quiz entry. */
function NotebookQuizChipButton({
  badge,
  aced = false,
  open = false,
  onClick,
  className,
}: NotebookQuizChipButtonProps) {
  return (
    <button
      tabIndex={0}
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      aria-expanded={open}
      className={cn(
        'nb-masthead__quiz nb-chip nb-chip--pink nb-chip--button',
        aced && 'nb-chip--on',
        className,
      )}
    >
      <NotebookQuizMark className="nb-masthead__quiz-mark" />
      <span>Quiz</span>
      <span className="nb-masthead__quiz-badge">{badge}</span>
    </button>
  );
}

type NotebookQuizChipProps = {
  lessonId: string;
  lessonTitle: string;
  quiz: NotebookQuizQuestion[];
  className?: string;
  onComplete?: (slips: number, total: number) => void;
};

/** Self-contained chip + dialog for notebook lessons. */
export function NotebookQuizChip({
  lessonId,
  lessonTitle,
  quiz,
  className,
  onComplete,
}: NotebookQuizChipProps) {
  const { canSave: savePersonalization } = usePersonalizationAccess();
  // `?quiz=lesson:{lessonId}`: a refresh reopens the quiz; Back closes it.
  const quizId = `lesson:${lessonId}`;
  const open = useOverlayClaim('quiz', quiz.length > 0 ? quizId : null);
  const [runKey, setRunKey] = useState(0);
  // Keyed by lesson: the masthead stays mounted across lessons, so a run cleared
  // on the previous lesson must not show as this one's record.
  const [savedRecord, setSavedRecord] = useState<{
    lessonId: string;
    record: NotebookQuizRecord | null;
  } | null>(null);
  const record = savePersonalization
    ? savedRecord?.lessonId === lessonId
      ? savedRecord.record
      : readNotebookQuizRecord(lessonId)
    : null;

  const aced = record != null && record.runs > 0 && record.bestSlips === 0;
  const badge = record ? slipsLabel(record.bestSlips) : countLabel(quiz.length, 'question');

  const handleComplete = useCallback(
    (slips: number, total: number) => {
      if (savePersonalization) {
        setSavedRecord({ lessonId, record: readNotebookQuizRecord(lessonId) });
      }
      onComplete?.(slips, total);
    },
    [lessonId, onComplete, savePersonalization],
  );

  return (
    <>
      <NotebookQuizChipButton
        badge={badge}
        aced={aced}
        open={open}
        className={className}
        onClick={() => {
          setRunKey((key) => key + 1);
          openOverlay('quiz', quizId);
        }}
      />
      <NotebookQuizDialog
        open={open}
        onClose={() => {
          closeOverlay('quiz');
        }}
        questions={quiz}
        lessonId={lessonId}
        lessonTitle={lessonTitle}
        runKey={runKey}
        onComplete={handleComplete}
      />
    </>
  );
}
