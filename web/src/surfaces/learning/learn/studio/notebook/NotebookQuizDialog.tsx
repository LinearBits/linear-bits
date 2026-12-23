import './notebook-quiz.css';

import { useId, useRef, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';

import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { BOOK_TYPE_SCALE } from '@/surfaces/learning/book';
import { useBookAppearancePrefs } from '@/store/user-prefs/bookAppearancePrefs';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';

import type { NotebookQuizQuestion } from './notebookLessonContent';
import { NotebookQuizMark } from './NotebookScene';
import { NotebookQuiz } from './NotebookQuiz';
import { readNotebookQuizRecord, slipsLabel } from './notebookQuizModel';

const BANNER_WORDS = ['Check', 'your', 'knowledge'];

export interface NotebookQuizDialogProps {
  open: boolean;
  onClose: () => void;
  questions: NotebookQuizQuestion[];
  /** Lesson id — scopes the saved best score. */
  lessonId: string;
  /** Shown under the banner so the sheet says which chapter it belongs to. */
  lessonTitle?: string;
  /** Bumped by the opener so each open starts a fresh run. */
  runKey?: number;
  onComplete?: (score: number, total: number) => void;
}

/**
 * The quiz sheet: a taped-in page of test paper that floats over the book.
 * It carries the book's own paper theme and type size so the dialog reads as
 * a page torn from the same notebook, not as app chrome.
 */
export function NotebookQuizDialog({
  open,
  onClose,
  questions,
  lessonId,
  lessonTitle,
  runKey = 0,
  onComplete,
}: NotebookQuizDialogProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const [appearance] = useBookAppearancePrefs();
  const { canSave: savePersonalization } = usePersonalizationAccess();

  const active = open && questions.length > 0;
  useFocusTrap(active, panelRef, { onEscape: onClose, initialFocusSelector: '.nb-quiz' });
  useBodyScrollLock(active);

  if (!active || typeof document === 'undefined') return null;

  const record = savePersonalization ? readNotebookQuizRecord(lessonId) : null;
  const spreadStyle = {
    '--book-type-scale': String(BOOK_TYPE_SCALE[appearance.typeSize] ?? 1),
  } as CSSProperties;

  return createPortal(
    <div
      className="nb-quiz-scrim"
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => {
        event.stopPropagation();
        onClose();
      }}
      data-testid="notebook-quiz-dialog"
    >
      <div className="nb-quiz-shell overview-book-shell">
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className="nb-quiz-dialog overview-book-spread"
          data-book-theme={appearance.theme}
          style={spreadStyle}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <span className="nb-quiz-dialog__tape nb-quiz-dialog__tape--left" aria-hidden="true" />
          <span className="nb-quiz-dialog__tape nb-quiz-dialog__tape--right" aria-hidden="true" />

          <header className="nb-quiz-dialog__head">
            <div className="nb-quiz-banner">
              <NotebookQuizMark />
              <h2 className="nb-quiz-banner-title" id={titleId}>
                {BANNER_WORDS.map((word, index) => (
                  <span
                    key={word}
                    className={
                      index % 2 === 0 ? 'nb-quiz-banner-word--a' : 'nb-quiz-banner-word--b'
                    }
                  >
                    {word}
                  </span>
                ))}
              </h2>
            </div>

            <div className="nb-quiz-dialog__meta">
              {lessonTitle ? <p className="nb-quiz-dialog__sub">{lessonTitle}</p> : null}
              {record ? (
                <p className="nb-quiz-dialog__best">
                  Best so far: cleared with {slipsLabel(record.bestSlips)}
                </p>
              ) : null}
            </div>

            <button
              tabIndex={0}
              className="nb-quiz-dialog__close"
              onClick={onClose}
              type="button"
              aria-label="Close the quiz"
            >
              <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
                <path
                  d="M6 5.5c4.2 4.3 8.4 8.7 12.8 13.2"
                  pathLength={1}
                  style={{
                    fill: 'none',
                    stroke: 'currentColor',
                    strokeWidth: 2.6,
                    strokeLinecap: 'round',
                  }}
                />
                <path
                  d="M18.4 5.8C14 10.2 9.6 14.6 5.4 19"
                  pathLength={1}
                  style={{
                    fill: 'none',
                    stroke: 'currentColor',
                    strokeWidth: 2.6,
                    strokeLinecap: 'round',
                  }}
                />
              </svg>
            </button>
          </header>

          <div className="nb-quiz-dialog__body ws-scroll">
            <NotebookQuiz
              key={`${lessonId}:${runKey}`}
              questions={questions}
              lessonId={lessonId}
              onClose={onClose}
              {...(onComplete ? { onComplete } : {})}
            />
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
