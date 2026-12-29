import './notebook-quiz.css';

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import type { KeyboardEvent } from 'react';

import { QuizChoiceLabel } from '@/components/shared/QuizChoiceLabel';
import { hasDuplicateQuizChoiceHeadlines } from '@/lib/quiz';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';

import type { NotebookQuizQuestion } from './notebookLessonContent';
import { InkReveal, NotebookCritter, PencilCircle, SketchArrow } from './NotebookScene';
import { notebookQuizGrade, recordNotebookQuizClear, scoreLabel } from './notebookQuizModel';

export interface NotebookQuizProps {
  questions: NotebookQuizQuestion[];
  /** Lesson id the cleared run is saved under; omit to run without persisting. */
  lessonId?: string;
  /** Fired once per cleared run, after the score sheet appears. */
  onComplete?: (slips: number, total: number) => void;
  /** Rendered as the closing action on the score sheet when provided. */
  onClose?: () => void;
}

type ChoiceState = 'idle' | 'correct' | 'wrong' | 'dim';

const CHECK_STROKE: CSSProperties = {
  fill: 'none',
  stroke: 'var(--nb-green)',
  strokeWidth: 3,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
};

const CROSS_STROKE: CSSProperties = {
  fill: 'none',
  stroke: 'var(--nb-pink)',
  strokeWidth: 3,
  strokeLinecap: 'round',
};

function CheckMark() {
  return (
    <InkReveal className="nb-quiz-mark nb-quiz-mark--check">
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 24 24"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M4.5 13.5c2.6 1.4 4.1 3.4 5 5.5C11.8 12.6 15.4 8 20 4.5"
          pathLength={1}
          style={CHECK_STROKE}
        />
      </svg>
    </InkReveal>
  );
}

function CrossMark() {
  return (
    <InkReveal className="nb-quiz-mark nb-quiz-mark--cross">
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 24 24"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path d="M5.5 5c4.4 4.5 8.8 9.1 13.5 14" pathLength={1} style={CROSS_STROKE} />
        <path d="M18.5 5.5C14 9.9 9.5 14.4 5 19" pathLength={1} style={CROSS_STROKE} />
      </svg>
    </InkReveal>
  );
}

/** Answer-key strip: one pencil box per question, filled in as the run goes. */
function QuizRail({
  questions,
  answers,
  index,
  frontier,
  onJump,
}: {
  questions: NotebookQuizQuestion[];
  answers: (number | null)[];
  index: number;
  frontier: number;
  onJump: (next: number) => void;
}) {
  return (
    <nav aria-label="Question progress" className="nb-quiz-rail">
      {questions.map((question, i) => {
        const answer = answers[i] ?? null;
        const mark = answer == null ? 'open' : answer === question.answerIndex ? 'hit' : 'miss';
        const reachable = i <= frontier;
        return (
          <button
            tabIndex={!reachable ? -1 : 0}
            key={i}
            type="button"
            className="nb-quiz-rail__step"
            data-mark={mark}
            data-current={i === index ? 'true' : 'false'}
            disabled={!reachable}
            aria-current={i === index ? 'step' : undefined}
            aria-label={`Question ${i + 1}${
              mark === 'open' ? '' : mark === 'hit' ? ', answered correctly' : ', answered wrong'
            }`}
            onClick={() => onJump(i)}
          >
            <span aria-hidden="true">{i + 1}</span>
          </button>
        );
      })}
    </nav>
  );
}

/** Report card for a cleared run: pencil-circled grade, the cost of the run,
    and the questions that tripped the learner up along the way. */
function QuizScoreSheet({
  questions,
  missed,
  slips,
  attempts,
  onReview,
  onRetry,
  onClose,
  saveOffer,
}: {
  questions: NotebookQuizQuestion[];
  missed: number[];
  slips: number;
  attempts: number;
  onReview: (index: number) => void;
  onRetry: () => void;
  onClose?: (() => void) | undefined;
  saveOffer?: Readonly<{ label: string; onClick: () => void }> | undefined;
}) {
  const total = questions.length;
  const grade = notebookQuizGrade(slips);
  return (
    <section className="nb-quiz-score" aria-label="Your result">
      <div className="nb-quiz-score__head">
        <p className="nb-quiz-score__grade">
          <PencilCircle tone={grade.tone} className="nb-quiz-score__ring" />
          <span className="nb-quiz-score__mark">{grade.mark}</span>
        </p>
        <div className="nb-quiz-score__lines">
          <h4 className="nb-quiz-score__headline">{grade.headline}</h4>
          <p className="nb-quiz-score__count">
            You cleared <strong>{scoreLabel(total, total)}</strong>
            {attempts > 1 ? ` on run ${attempts}` : ' first try'}
          </p>
          <p className="nb-quiz-score__note">{grade.note}</p>
        </div>
        <NotebookCritter mood={grade.mood} className="nb-quiz-score__critter" />
      </div>

      {missed.length > 0 ? (
        <div className="nb-quiz-score__missed">
          <p className="nb-quiz-score__missed-label">
            {missed.length === 1 ? 'This one tripped you up' : 'These tripped you up'}
          </p>
          <ol className="nb-quiz-score__key">
            {missed.map((questionIndex) => (
              <li key={questionIndex}>
                <button
                  tabIndex={0}
                  type="button"
                  className="nb-quiz-score__row"
                  data-mark="miss"
                  onClick={() => onReview(questionIndex)}
                >
                  <span aria-hidden="true" className="nb-quiz-score__row-num">
                    {questionIndex + 1}
                  </span>
                  <span className="nb-quiz-score__row-prompt">
                    {questions[questionIndex]?.prompt}
                  </span>
                  <span className="nb-quiz-score__row-mark">Reread</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <p className="nb-quiz-score__clean">Nothing tripped you up. Not one reset.</p>
      )}

      {saveOffer ? (
        <p className="nb-quiz-score__clean">
          This result lasts for this visit.{' '}
          <button tabIndex={0} type="button" className="underline" onClick={saveOffer.onClick}>
            {saveOffer.label}
          </button>
        </p>
      ) : null}

      <div className="nb-quiz-actions nb-quiz-actions--score">
        <button tabIndex={0} className="nb-quiz-tab" onClick={onRetry} type="button">
          <span className="nb-quiz-tab__face">Run it again</span>
        </button>
        {onClose ? (
          <button tabIndex={0} className="nb-quiz-ghost" onClick={onClose} type="button">
            Back to the lesson
          </button>
        ) : null}
      </div>
    </section>
  );
}

/**
 * "Check your knowledge" — a clean-run drill. One question at a time, marked
 * the moment it is answered; a wrong answer sends the run back to question 1,
 * so reaching the report card means every answer was right. Lives in the quiz
 * dialog; the lesson pages themselves stay reading surfaces.
 */
export function NotebookQuiz({ questions, lessonId, onComplete, onClose }: NotebookQuizProps) {
  const {
    canSave: savePersonalization,
    needsSignIn,
    requireAccount,
  } = usePersonalizationAccess({
    source: 'notebook-quiz',
    lede: 'Pro saves your quiz results and lesson progress across visits.',
  });
  const baseId = useId();
  const total = questions.length;
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null));
  const [index, setIndex] = useState(0);
  const [showScore, setShowScore] = useState(false);
  /** 1-based run counter — bumped every time a miss sends us back to the top. */
  const [attempts, setAttempts] = useState(1);
  /** Wrong answers this session, across every run. */
  const [slips, setSlips] = useState(0);
  /** Question indices missed at least once, in question order. */
  const [missed, setMissed] = useState<number[]>([]);
  const recorded = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const answeredCount = answers.filter((answer) => answer != null).length;
  const firstOpen = answers.findIndex((answer) => answer == null);
  const firstMiss = answers.findIndex(
    (answer, i) => answer != null && answer !== questions[i]?.answerIndex,
  );
  /** Furthest question the learner may jump to: everything answered, plus the next one.
      A miss caps it there — the rail must not skip the reset a miss costs. */
  const frontier = firstMiss !== -1 ? firstMiss : firstOpen === -1 ? total - 1 : firstOpen;
  const question = questions[index];
  const selection = answers[index] ?? null;
  const revealed = selection != null;
  const isLast = index === total - 1;
  const correct = revealed && selection === question?.answerIndex;
  const missedHere = revealed && !correct;

  useEffect(() => {
    if (!showScore || recorded.current) return;
    recorded.current = true;
    if (lessonId && savePersonalization) recordNotebookQuizClear(lessonId, total, slips);
    onComplete?.(slips, total);
  }, [showScore, lessonId, slips, total, onComplete, savePersonalization]);

  // Moving to another question remounts the item (and the score sheet drops the
  // footer), so a focused choice or button vanishes and focus falls to <body>,
  // where number keys and arrows no longer reach the quiz. The footer buttons
  // stay mounted but turn disabled (Next/See your result before an answer, Back
  // on question 1 or after a miss), and the browser then blurs them a frame
  // later. Catch both on the root.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const focused = document.activeElement;
    if (
      focused &&
      focused !== document.body &&
      document.contains(focused) &&
      !focused.matches(':disabled')
    ) {
      return;
    }
    root.focus({ preventScroll: true });
  }, [index, attempts, showScore, missedHere]);

  const answer = useCallback(
    (choiceIndex: number) => {
      if (answers[index] != null) return;
      setAnswers((prev) => {
        if (prev[index] != null) return prev;
        const next = [...prev];
        next[index] = choiceIndex;
        return next;
      });
      if (choiceIndex !== questions[index]?.answerIndex) {
        setSlips((count) => count + 1);
        setMissed((prev) => (prev.includes(index) ? prev : [...prev, index].sort((a, b) => a - b)));
      }
    },
    [answers, index, questions],
  );

  const goTo = useCallback(
    (next: number) => {
      setShowScore(false);
      setIndex(Math.max(0, Math.min(total - 1, next)));
    },
    [total],
  );

  /** A miss costs the whole run: wipe the marks and start from question 1. */
  const startOver = useCallback(() => {
    setAnswers(questions.map(() => null));
    setIndex(0);
    setShowScore(false);
    setAttempts((run) => run + 1);
  }, [questions]);

  /** Fresh session from the report card — slips and misses reset too. */
  const runAgain = () => {
    recorded.current = false;
    setAnswers(questions.map(() => null));
    setIndex(0);
    setShowScore(false);
    setAttempts(1);
    setSlips(0);
    setMissed([]);
  };

  const advance = useCallback(() => {
    if (missedHere) startOver();
    else if (isLast) setShowScore(true);
    else goTo(index + 1);
  }, [missedHere, startOver, isLast, goTo, index]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (showScore) return;
    const digit = Number.parseInt(event.key, 10);
    if (!Number.isNaN(digit) && digit >= 1 && digit <= (question?.choices.length ?? 0)) {
      event.preventDefault();
      answer(digit - 1);
      return;
    }
    const enterOnQuiz = event.key === 'Enter' && event.target === event.currentTarget;
    if ((event.key === 'ArrowRight' || enterOnQuiz) && revealed) {
      event.preventDefault();
      advance();
      return;
    }
    if (event.key === 'ArrowLeft' && index > 0 && !missedHere) {
      event.preventDefault();
      goTo(index - 1);
    }
  };

  if (total === 0) return null;

  const promptId = `${baseId}-q${index}`;
  const choiceCount = question?.choices.length ?? 0;
  const showChoiceDetail = question ? hasDuplicateQuizChoiceHeadlines(question.choices) : false;
  const cleanStreak = answers.filter(
    (ans, idx) => ans != null && ans === questions[idx]?.answerIndex,
  ).length;

  return (
    <div
      ref={rootRef}
      className="nb-quiz"
      onKeyDown={onKeyDown}
      role="group"
      aria-label="Check your knowledge"
      tabIndex={-1}
    >
      <div className="nb-quiz-topline">
        <QuizRail
          questions={questions}
          answers={answers}
          index={showScore ? -1 : index}
          frontier={frontier}
          onJump={goTo}
        />
        {attempts > 1 && !showScore ? (
          <span className="nb-quiz-attempt">Run {attempts}</span>
        ) : null}
        {cleanStreak > 0 && !showScore && !missedHere ? (
          <span className="nb-quiz-attempt" data-testid="nb-quiz-streak">
            {cleanStreak} in a row
          </span>
        ) : null}
        <p className="nb-quiz-count">
          {showScore ? 'Result' : `Question ${index + 1} of ${total}`}
        </p>
      </div>

      <div className="nb-quiz-stage">
        {showScore ? (
          <QuizScoreSheet
            questions={questions}
            missed={missed}
            slips={slips}
            attempts={attempts}
            onReview={goTo}
            onRetry={runAgain}
            onClose={onClose}
            saveOffer={
              lessonId && !savePersonalization
                ? {
                    label: needsSignIn ? 'Sign in free to save it' : 'Get Pro to save it',
                    onClick: requireAccount,
                  }
                : undefined
            }
          />
        ) : question ? (
          <section className="nb-quiz-item" key={`${attempts}:${index}`}>
            <p className="nb-quiz-prompt-row" id={promptId}>
              <span aria-hidden="true" className="nb-quiz-num">
                {index + 1}
              </span>
              <span className="nb-quiz-prompt">{question.prompt}</span>
            </p>

            <div aria-labelledby={promptId} className="nb-quiz-choices" role="radiogroup">
              {question.choices.map((choice, choiceIndex) => {
                const isCorrect = choiceIndex === question.answerIndex;
                const isSelected = selection === choiceIndex;
                const state: ChoiceState = !revealed
                  ? 'idle'
                  : isCorrect
                    ? 'correct'
                    : isSelected
                      ? 'wrong'
                      : 'dim';
                return (
                  <button
                    tabIndex={0}
                    key={choiceIndex}
                    role="radio"
                    aria-checked={isSelected}
                    className={[
                      'nb-quiz-choice',
                      state !== 'idle' ? `nb-quiz-choice--${state}` : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    aria-disabled={revealed}
                    onClick={() => answer(choiceIndex)}
                    type="button"
                  >
                    <span aria-hidden="true" className="nb-quiz-choice__key">
                      {choiceIndex + 1}
                    </span>
                    <QuizChoiceLabel
                      label={choice}
                      state={state}
                      showDetail={revealed || showChoiceDetail}
                    />
                    {revealed && state === 'correct' ? <CheckMark /> : null}
                    {revealed && state === 'wrong' ? <CrossMark /> : null}
                    {revealed && state === 'correct' ? (
                      <span className="sr-only">Correct answer</span>
                    ) : null}
                    {revealed && state === 'wrong' ? (
                      <span className="sr-only">Your answer, incorrect</span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div aria-live="polite" className="nb-quiz-feedback">
              {revealed ? (
                <>
                  <p className="nb-quiz-verdict" data-mark={correct ? 'hit' : 'miss'}>
                    {correct ? 'Right.' : 'Not quite — the run resets.'}
                  </p>
                  <p className="nb-quiz-explain">
                    <SketchArrow className="nb-quiz-explain-arrow" length={44} tone="blue" />
                    <span>{question.explanation}</span>
                  </p>
                </>
              ) : null}
            </div>
          </section>
        ) : null}
      </div>

      {showScore ? null : (
        <footer className="nb-quiz-footer">
          <div className="nb-quiz-actions">
            <button
              tabIndex={0}
              className="nb-quiz-ghost"
              disabled={index === 0 || missedHere}
              onClick={() => goTo(index - 1)}
              type="button"
            >
              Back
            </button>
            {missedHere ? (
              <button tabIndex={0} className="nb-quiz-tab" onClick={startOver} type="button">
                <span className="nb-quiz-tab__face">Back to question 1</span>
              </button>
            ) : isLast ? (
              <button
                tabIndex={0}
                className="nb-quiz-tab"
                disabled={answeredCount < total}
                onClick={() => setShowScore(true)}
                type="button"
              >
                <span className="nb-quiz-tab__face">See your result</span>
              </button>
            ) : (
              <button
                tabIndex={!revealed ? -1 : 0}
                className="nb-quiz-tab"
                disabled={!revealed}
                onClick={() => goTo(index + 1)}
                type="button"
              >
                <span className="nb-quiz-tab__face">Next question</span>
              </button>
            )}
          </div>
          <p className="nb-quiz-hint">
            {missedHere
              ? 'Read the note, then take it from the top'
              : revealed
                ? 'Press → for the next one'
                : `Pick an answer — or press 1–${choiceCount}`}
          </p>
        </footer>
      )}
    </div>
  );
}
