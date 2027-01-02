import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { ArrowRightIcon, CheckIcon, CompassIcon, XIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { fnv1a32 } from '@/lib/utils/fnv1a';
import { shuffleSeeded } from '@/lib/quiz/shuffleSeeded';
import { useLiveCatalog } from '@/content/catalogStore';
import { useProgressStats } from '@/store/persistence/progress';
import { diagnosticQuestionById } from '@/content/diagnosticBank';
import {
  EMPTY_PROGRESS,
  nextQuestion,
  questionCountForTier,
  recordAnswer,
  scoreDiagnostic,
  type DiagnosticProgress,
} from './diagnosticEngine';
import { loadDiagnostic, newDiagnosticSeed, saveDiagnostic } from './diagnosticStore';
import { resolveRecommendedStart } from './recommendedStart';
import {
  DIAGNOSTIC_CAVEAT,
  DIAGNOSTIC_INVITE,
  DIAGNOSTIC_TITLE,
  LEVEL_BLURB,
} from './diagnosticCopy';
import './placement-diagnostic.css';

/** Attempts past which a learner has effectively placed themselves by doing. */
const SELF_PLACED_ATTEMPTS = 5;

/** Stored choice indices in this attempt's display order. */
function choiceOrder(questionId: string, count: number, seed: number | undefined): number[] {
  return shuffleSeeded(
    Array.from({ length: count }, (_, index) => index),
    fnv1a32(`${seed ?? 0}:${questionId}`),
  );
}

export interface PlacementDiagnosticPanelProps {
  onOpenProblem: (itemId: string) => void;
  /** Incrementing this counter re-opens a fresh diagnostic even if skipped or past 5 attempts. */
  reopenRequest?: number;
}

function moveChoiceFocus(event: KeyboardEvent<HTMLUListElement>) {
  if (
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.nativeEvent.isComposing
  )
    return;
  const choices = Array.from(event.currentTarget.querySelectorAll('button'));
  const index = choices.findIndex((choice) => choice === event.target);
  if (index < 0) return;
  let next: number;
  if (event.key === 'ArrowDown') next = (index + 1) % choices.length;
  else if (event.key === 'ArrowUp') next = (index + choices.length - 1) % choices.length;
  else if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = choices.length - 1;
  else return;
  event.preventDefault();
  choices[next]?.focus();
}

function AnswerReview({ progress }: { readonly progress: DiagnosticProgress }) {
  const [missedOnly, setMissedOnly] = useState(false);
  const questions = progress.asked
    .map(diagnosticQuestionById)
    .filter(
      (question) => question && (!missedOnly || progress.answers[question.id] !== question.answer),
    );
  return (
    <details className="rounded-md border border-edge px-3 py-2 text-sm">
      <summary className="cursor-pointer font-medium">Review answers</summary>
      <label className="my-2 flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          checked={missedOnly}
          onChange={(event) => setMissedOnly(event.target.checked)}
        />
        Missed only
      </label>
      {questions.length === 0 && <p>No missed questions.</p>}
      {questions.map((question) => {
        if (!question) return null;
        const choice = progress.answers[question.id];
        const correct = choice === question.answer;
        return (
          <details key={question.id} className="border-t border-edge py-2">
            <summary className="cursor-pointer">
              {question.trackLabel} · {correct ? 'Correct' : 'Missed'}
            </summary>
            <div className="mt-2 grid gap-1 text-xs">
              <p className="font-medium">{question.prompt}</p>
              <p>You picked: {choice === undefined ? 'No answer' : question.choices[choice]}</p>
              {!correct && <p>Correct answer: {question.choices[question.answer]}</p>}
              <p>{question.why}</p>
            </div>
          </details>
        );
      })}
    </details>
  );
}

/**
 * Cold-start placement diagnostic.
 *
 * Nine questions at most, one per track, answered inline on the dashboard. It is
 * skippable at every step, resumes exactly where it was left, and never gates
 * anything: skipping it leaves the product identical. Fully local — no account
 * and no network are involved in asking, scoring, or recommending.
 */
export function PlacementDiagnosticPanel({
  onOpenProblem,
  reopenRequest = 0,
}: PlacementDiagnosticPanelProps) {
  const catalog = useLiveCatalog();
  const stats = useProgressStats();
  const titleId = useId();
  const [record, setRecord] = useState(() => loadDiagnostic());
  // The question just answered, held so its explanation stays on screen until
  // the learner moves on — including after a reload, and after the final answer,
  // which would otherwise flip straight to the result.
  const pending = record.pending ?? null;
  const [showBreakdown, setShowBreakdown] = useState(false);
  const feedbackRef = useRef<HTMLDivElement | null>(null);
  const promptRef = useRef<HTMLParagraphElement>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);

  // Answering unmounts the choice button that was clicked, which drops focus to
  // the document body. Moving it onto the explanation keeps the keyboard user
  // in place *and* is what makes a screen reader read the feedback at all.
  useEffect(() => {
    if (pending) feedbackRef.current?.focus();
    else if (moveFocus.current) {
      (promptRef.current ?? resultRef.current)?.focus();
    }
    moveFocus.current = false;
  }, [pending, record.status]);

  const attempted = useMemo(() => {
    let count = 0;
    for (const key in stats) {
      const s = stats[key];
      if (s && s.attempts > 0) count += 1;
    }
    return count;
  }, [stats]);

  const upcoming = useMemo(
    () => (record.status === 'in-progress' ? nextQuestion(record.progress) : null),
    [record],
  );
  const question = pending ? (diagnosticQuestionById(pending.questionId) ?? null) : upcoming;

  const answer = useCallback(
    (choice: number) => {
      if (!question) return;
      const next: DiagnosticProgress = recordAnswer(record.progress, question.id, choice);
      // Deliberately NOT pushed through recordLearningEvent: that queue is keyed
      // by catalog item id and drains into /api/progress/attempts, where a wrong
      // answer comes back out of /api/progress/mistakes as a mistake on a problem
      // that does not exist. Every answer is already durable in the local record
      // below, which is all a future scheduling pass needs.
      const finished = nextQuestion(next) === null;
      const feedback = { questionId: question.id, choice };
      setRecord(
        saveDiagnostic({
          status: finished ? 'completed' : 'in-progress',
          progress: next,
          updatedAt: Date.now(),
          pending: feedback,
          seed: record.seed ?? newDiagnosticSeed(),
        }),
      );
    },
    [question, record.progress, record.seed],
  );

  const start = useCallback(() => {
    moveFocus.current = true;
    setRecord(
      saveDiagnostic({
        status: 'in-progress',
        progress: record.progress,
        updatedAt: Date.now(),
        seed: record.seed ?? newDiagnosticSeed(),
      }),
    );
  }, [record.progress, record.seed]);

  const skip = useCallback(() => {
    setRecord(
      saveDiagnostic({
        status: 'skipped',
        progress: record.progress,
        updatedAt: Date.now(),
        ...(record.seed === undefined ? {} : { seed: record.seed }),
      }),
    );
  }, [record.progress, record.seed]);

  // Straight back into the questions rather than to `idle`: a learner with five
  // attempts behind them is filtered out of the invitation, so resetting to
  // `idle` made the panel — and the Retake they just pressed — vanish.
  const retake = useCallback(() => {
    moveFocus.current = true;
    setShowBreakdown(false);
    setRecord(
      saveDiagnostic({
        status: 'in-progress',
        progress: EMPTY_PROGRESS,
        updatedAt: Date.now(),
        seed: newDiagnosticSeed(),
      }),
    );
  }, []);

  const lastReopenRef = useRef(reopenRequest);
  useEffect(() => {
    if (reopenRequest > 0 && reopenRequest !== lastReopenRef.current) {
      lastReopenRef.current = reopenRequest;
      retake();
    }
  }, [reopenRequest, retake]);

  if (record.status === 'skipped') return null;

  if (record.status === 'idle' && attempted >= SELF_PLACED_ATTEMPTS) return null;

  if (record.status === 'idle') {
    return (
      <section
        className="lw lw--placement placement ph-no-capture"
        aria-labelledby={titleId}
        data-analytics-sensitive="true"
      >
        <div className="placement__head">
          <h2 id={titleId}>
            <CompassIcon aria-hidden="true" />
            {DIAGNOSTIC_TITLE}
          </h2>
        </div>
        <p className="placement__lede">{DIAGNOSTIC_INVITE}</p>
        <div className="placement__actions">
          <button
            tabIndex={0}
            type="button"
            className="placement__btn placement__btn--primary"
            onClick={start}
          >
            Start the check
          </button>
          {/* `skip` is terminal and there is no other way back to this panel, so
              the label may not imply the offer returns later. */}
          <button tabIndex={0} type="button" className="placement__btn" onClick={skip}>
            <XIcon aria-hidden="true" className="h-3.5 w-3.5" /> No thanks
          </button>
        </div>
      </section>
    );
  }

  if (question) {
    const answeredNow = pending !== null;
    const position = pending
      ? record.progress.asked.indexOf(question.id) + 1
      : record.progress.asked.length + 1;
    const total = questionCountForTier(question.tier);
    return (
      <section
        className="lw lw--placement placement ph-no-capture"
        aria-labelledby={titleId}
        data-analytics-sensitive="true"
      >
        <div className="placement__head">
          <h2 id={titleId}>
            <CompassIcon aria-hidden="true" />
            {DIAGNOSTIC_TITLE}
          </h2>
          <div className="flex items-center gap-2">
            <span className="rounded border border-edge bg-panel2 font-mono text-xs px-2 py-0.5 font-medium uppercase tracking-wide text-ink2">
              {question.tier}
            </span>
            <p className="placement__progress">
              {question.trackLabel} · question {position} of {total}
            </p>
          </div>
        </div>
        <div
          className="placement__progress-dots my-2 flex items-center gap-1"
          role="progressbar"
          aria-label="Question progress"
          aria-valuenow={position}
          aria-valuemin={1}
          aria-valuemax={total}
        >
          {Array.from({ length: total }, (_, i) => (
            <span
              key={i}
              className={cn(
                'h-1.5 rounded-full transition-all',
                i === position - 1
                  ? 'w-4 bg-accent'
                  : i < position - 1
                    ? 'w-1.5 bg-ink2'
                    : 'w-1.5 bg-edge',
              )}
            />
          ))}
        </div>
        <p className="placement__prompt" tabIndex={-1} ref={promptRef}>
          {question.prompt}
        </p>
        {answeredNow ? (
          <div
            className="placement__feedback"
            data-correct={pending?.choice === question.answer ? 'yes' : 'no'}
            ref={feedbackRef}
            tabIndex={-1}
          >
            <strong>
              {pending?.choice === question.answer ? 'Correct' : 'Not quite'} —{' '}
              {question.choices[question.answer]}
            </strong>
            {pending && pending.choice !== question.answer ? (
              <span>You picked: {question.choices[pending.choice]}</span>
            ) : null}
            <span>{question.why}</span>
          </div>
        ) : (
          <ul className="placement__choices" onKeyDown={moveChoiceFocus}>
            {choiceOrder(question.id, question.choices.length, record.seed).map((index) => (
              <li key={question.choices[index]}>
                <button
                  tabIndex={0}
                  type="button"
                  className="placement__choice"
                  aria-keyshortcuts="ArrowUp ArrowDown Home End"
                  onClick={() => answer(index)}
                >
                  {question.choices[index]}
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="placement__actions">
          {answeredNow ? (
            <button
              tabIndex={0}
              type="button"
              className="placement__btn placement__btn--primary"
              onClick={() => {
                moveFocus.current = true;
                setRecord((current) => {
                  const { pending: _pending, ...rest } = current;
                  return saveDiagnostic(rest);
                });
              }}
            >
              {record.status === 'completed' ? 'See your result' : 'Next'}{' '}
              <ArrowRightIcon aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          ) : null}
          {record.status === 'completed' ? null : (
            <button tabIndex={0} type="button" className="placement__btn" onClick={skip}>
              Skip the rest
            </button>
          )}
        </div>
      </section>
    );
  }

  const result = scoreDiagnostic(record.progress);
  const start_ = resolveRecommendedStart(catalog, result.recommendedTrack);
  return (
    <section
      className="lw lw--placement placement ph-no-capture"
      aria-labelledby={titleId}
      data-analytics-sensitive="true"
    >
      <div className="placement__head">
        <h2 id={titleId} ref={resultRef} tabIndex={-1}>
          <CheckIcon aria-hidden="true" />
          {DIAGNOSTIC_TITLE} · done
        </h2>
        <p className="placement__progress">
          {result.correct} of {result.answered} correct
        </p>
      </div>

      <dl className="placement__result">
        <div>
          <dt>Suggested start</dt>
          <dd>{start_?.courseTitle ?? result.recommendedTrackLabel}</dd>
        </div>
        <div>
          <dt>Level</dt>
          <dd>{LEVEL_BLURB[result.level]}</dd>
        </div>
        <div>
          <dt>Looked solid</dt>
          <dd>
            {result.solidTracks.length > 0
              ? result.solidTracks.map((track) => track.label).join(', ')
              : 'Nothing yet'}
          </dd>
        </div>
        <div>
          <dt>Worth a look</dt>
          <dd>
            {result.shakyTracks.length > 0
              ? result.shakyTracks.map((track) => track.label).join(', ')
              : 'Nothing tripped you up'}
          </dd>
        </div>
      </dl>

      <div className="mt-2 flex items-center justify-between">
        <button
          tabIndex={0}
          type="button"
          className="text-xs text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          onClick={() => setShowBreakdown((v) => !v)}
          aria-expanded={showBreakdown}
        >
          {showBreakdown ? 'Hide skill breakdown' : 'Show skill breakdown'}
        </button>
      </div>

      {showBreakdown && result.categoryBreakdowns && result.categoryBreakdowns.length > 0 && (
        <div className="placement__breakdown mt-2 border-t border-edge pt-3 text-xs">
          <div className="mb-2 flex items-center justify-between text-ink3">
            <span className="font-semibold text-ink">Skill breakdown</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {result.categoryBreakdowns.map((cat) => (
              <div key={cat.track} className="flex flex-col gap-0.5">
                <div className="flex justify-between text-xs text-ink2">
                  <span>{cat.label}</span>
                  <span className="font-mono">{cat.answered > 0 ? `${cat.accuracy}%` : '—'}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-edge">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all',
                      cat.accuracy >= 75 ? 'bg-good' : cat.accuracy > 0 ? 'bg-warn' : 'bg-edge',
                    )}
                    style={{ width: `${cat.accuracy}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <AnswerReview progress={record.progress} />
      <p className="placement__caveat">{DIAGNOSTIC_CAVEAT}</p>

      <div className="placement__actions">
        {start_ ? (
          <button
            tabIndex={0}
            type="button"
            className="placement__btn placement__btn--primary"
            onClick={() => onOpenProblem(start_.item.id)}
          >
            Start with {start_.item.title}{' '}
            <ArrowRightIcon aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
        ) : null}
        <button tabIndex={0} type="button" className="placement__btn" onClick={retake}>
          Retake
        </button>
        <button tabIndex={0} type="button" className="placement__btn" onClick={skip}>
          Hide this
        </button>
      </div>
    </section>
  );
}
