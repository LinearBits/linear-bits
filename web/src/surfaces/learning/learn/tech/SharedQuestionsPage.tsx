import { useId, useRef, useState, useSyncExternalStore } from 'react';
import { subscribeAppLocation } from '@/lib/navigation/useAppLocation';
import { countLabel } from '@/lib/utils/plural';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { useAuthOptional } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAccountIdentity } from '@/platform/session/useAccountSession';
import {
  openQuestionSet,
  submitQuestionSet,
  type CandidateAnswer,
  type QuestionSet,
} from '@/platform/api/learnQuestionSets';
import { InlineText } from '@/components/shared/InlineText';
import { AudioPreview, CandidateRecording } from './CandidateRecording';
import './techEncyclopedia.css';
import './techNotebook.css';

const readToken = () => location.hash.slice(1);
const message = (error: unknown) => (error instanceof Error ? error.message : 'Please try again.');

export default function SharedQuestionsPage() {
  const token = useSyncExternalStore(subscribeAppLocation, readToken, () => '');
  const identity = useAccountIdentity();
  const auth = useAuthOptional();
  if (auth?.loading) return <p role="status">Opening interview questions…</p>;
  return <SharedSet key={JSON.stringify([token, identity])} token={token} />;
}

function SharedSet({ token }: { token: string }) {
  const auth = useAuthOptional();
  const requestId = useId();
  const valid = /^[a-zA-Z0-9_-]+$/.test(token);
  const {
    data: set,
    error: failure,
    refetch,
  } = useAccountQuery(
    valid
      ? accountQuery(['learning', 'question-sets', requestId], (signal) =>
          openQuestionSet(token, signal),
        )
      : null,
  );
  const error = valid ? failure?.message : 'Open the full link from your interviewer.';
  return (
    <section
      aria-label="Shared interview questions"
      className="mx-auto w-full max-w-3xl space-y-4 p-4 text-ink sm:p-6"
    >
      <header className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-accent">
          Linear Learn · {set?.mode === 'take-home' ? 'Take-home' : 'Interview questions'}
        </p>
        <h1 className="text-xl font-semibold">{set?.title ?? 'Open your question set'}</h1>
      </header>
      {error ? (
        <div className="space-y-3 rounded-xl border border-edge bg-panel p-4">
          <p role="alert">{error}</p>
          {auth?.isAnonymous !== false && (
            <button
              tabIndex={0}
              type="button"
              className="tech-primary-btn"
              onClick={() => openAuthDialog({ tab: 'login', source: 'question-sets' })}
            >
              Sign in with invited email
            </button>
          )}
          <button
            tabIndex={0}
            type="button"
            className="tech-chip-btn"
            onClick={() => void refetch()}
          >
            Retry
          </button>
        </div>
      ) : !set ? (
        <p role="status">Opening questions…</p>
      ) : (
        <>
          <p className="text-sm text-ink3">
            {countLabel(set.questions.length, 'question')} · Link expires{' '}
            {new Date(set.expiresAt).toLocaleString()}
          </p>
          {set.mode === 'practice' ? (
            <PracticeQuestions set={set} />
          ) : (
            <TakeHome set={set} token={token} />
          )}
        </>
      )}
    </section>
  );
}

function AnswerProgress({ answered, total }: { answered: number; total: number }) {
  return (
    <p role="status" className="text-sm font-medium tabular-nums text-ink2">
      {answered} of {total} answered
    </p>
  );
}

function PracticeQuestions({ set }: { set: QuestionSet }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [hideAnswered, setHideAnswered] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const fields = useRef(new Map<string, HTMLTextAreaElement>());
  const unanswered = set.questions.filter(({ questionId }) => !answers[questionId]?.trim());
  const firstUnanswered = unanswered[0];
  return (
    <div className="space-y-3">
      <p className="text-sm text-ink2">
        Answer aloud or write here. Your answers stay in this tab.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <AnswerProgress
          answered={set.questions.length - unanswered.length}
          total={set.questions.length}
        />
        <button
          tabIndex={0}
          type="button"
          className="tech-chip-btn"
          aria-pressed={hideAnswered}
          onClick={() => setHideAnswered((current) => !current)}
        >
          Unanswered only
        </button>
        {firstUnanswered && (
          <button
            tabIndex={0}
            type="button"
            className="tech-chip-btn"
            onClick={() => fields.current.get(firstUnanswered.questionId)?.focus()}
          >
            First unanswered
          </button>
        )}
      </div>
      <ol className="space-y-3">
        {set.questions.map(({ questionId, prompt }, index) => {
          if (hideAnswered && questionId !== editing && answers[questionId]?.trim()) return null;
          const number = index + 1;
          return (
            <li key={questionId} className="space-y-2 rounded-lg border border-edge bg-panel p-4">
              <h2 className="font-semibold">
                {number}. <InlineText text={prompt} />
              </h2>
              <textarea
                ref={(field) => {
                  if (field) fields.current.set(questionId, field);
                  else fields.current.delete(questionId);
                }}
                aria-label={'Practice answer ' + number}
                className="w-full rounded-md border border-edge bg-panel2 p-3 text-sm"
                rows={3}
                value={answers[questionId] ?? ''}
                onFocus={() => setEditing(questionId)}
                onBlur={() => setEditing(null)}
                onChange={(event) => {
                  const value = event.target.value;
                  setAnswers((current) => ({ ...current, [questionId]: value }));
                }}
                placeholder="Write your answer"
              />
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function TakeHome({ set, token }: { set: QuestionSet; token: string }) {
  const [answers, setAnswers] = useState<CandidateAnswer[]>(() =>
    set.questions.map(({ questionId }) => ({ questionId })),
  );
  const [index, setIndex] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(set.submittedAt);
  const [error, setError] = useState('');
  const interviewer = set.interviewerName || 'your interviewer';
  const answer = answers[index];
  const unanswered = answers.flatMap(({ text, audio }, i) => (text?.trim() || audio ? [] : [i]));
  const complete = unanswered.length === 0;
  const firstUnanswered = unanswered[0];
  const nextUnanswered = unanswered.find((i) => i > index) ?? unanswered.find((i) => i < index);
  const progress = (
    <AnswerProgress answered={answers.length - unanswered.length} total={answers.length} />
  );
  const tooLarge =
    answers.reduce((sum, item) => sum + (item.audio?.size ?? 0), 0) > 40 * 1024 * 1024;
  function change(patch: Partial<CandidateAnswer>) {
    setAnswers((items) => items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }
  async function submit() {
    if (submitting || !complete || tooLarge) return;
    setSubmitting(true);
    setError('');
    try {
      const result = await submitQuestionSet(token, answers);
      setReceipt(result.submittedAt);
      setAnswers([]);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setSubmitting(false);
    }
  }

  if (receipt)
    return (
      <div role="status" className="rounded-xl border border-edge bg-panel p-4">
        <h2 className="font-semibold text-good">Answers submitted</h2>
        <p>
          Sent to {interviewer} on {new Date(receipt).toLocaleString()}.
        </p>
      </div>
    );
  if (index < 0)
    return (
      <div className="space-y-3 rounded-xl border border-edge bg-panel p-4">
        <h2 className="font-semibold">Interview with {interviewer}</h2>
        <p className="text-sm text-ink2">
          Type or record each answer. Only {interviewer} can review your submission. Your draft
          stays in this tab until you submit or leave the page.
        </p>
        <button tabIndex={0} type="button" className="tech-primary-btn" onClick={() => setIndex(0)}>
          Start
        </button>
      </div>
    );
  if (!answer)
    return (
      <div className="space-y-3">
        <h2 className="font-semibold">Review your answers</h2>
        {progress}
        {firstUnanswered !== undefined && (
          <button
            tabIndex={0}
            type="button"
            className="tech-chip-btn"
            onClick={() => setIndex(firstUnanswered)}
          >
            First unanswered
          </button>
        )}
        <ol className="space-y-3">
          {set.questions.map(({ questionId, prompt }, i) => (
            <li key={questionId} className="space-y-2 rounded-xl border border-edge bg-panel p-4">
              <h3 className="font-semibold">
                {i + 1}. <InlineText text={prompt} />
              </h3>
              <p className="whitespace-pre-wrap break-words text-sm text-ink2">
                {answers[i]?.text}
              </p>
              {answers[i]?.audio && <AudioPreview audio={answers[i].audio} />}
              {!answers[i]?.audio && !answers[i]?.text?.trim() && (
                <p className="text-sm text-warn">Answer required</p>
              )}
              <button
                tabIndex={submitting ? -1 : 0}
                type="button"
                className="tech-chip-btn"
                disabled={submitting}
                onClick={() => setIndex(i)}
              >
                Edit answer {i + 1}
              </button>
            </li>
          ))}
        </ol>
        {tooLarge && (
          <p role="alert">Recordings exceed 40 MB together. Shorten or remove a recording.</p>
        )}
        {error && (
          <p role="alert" className="text-bad">
            {error}
          </p>
        )}
        <button
          tabIndex={submitting || !complete || tooLarge ? -1 : 0}
          type="button"
          className="tech-primary-btn disabled:opacity-50"
          disabled={submitting || !complete || tooLarge}
          onClick={() => void submit()}
        >
          {submitting ? 'Submitting…' : 'Submit answers to ' + interviewer}
        </button>
      </div>
    );

  return (
    <div className="space-y-3 rounded-xl border border-edge bg-panel p-4">
      <div className="flex flex-wrap justify-between gap-2">
        <p className="text-sm font-medium text-accent">
          Question {index + 1} of {answers.length}
        </p>
        {progress}
      </div>
      <h2 className="font-semibold">
        <InlineText text={set.questions[index]?.prompt ?? ''} />
      </h2>
      <textarea
        aria-label="Your answer"
        className="w-full rounded-md border border-edge bg-panel2 p-3 text-sm"
        value={answer.text ?? ''}
        maxLength={12000}
        rows={6}
        onChange={(event) => change({ text: event.target.value })}
        placeholder="Write your answer or record it below."
      />
      <p className="text-end text-xs tabular-nums text-ink2">
        {answer.text?.length ?? 0} / 12,000 characters
      </p>
      <CandidateRecording
        key={answer.questionId}
        audio={answer.audio}
        onChange={(audio) => change({ audio })}
        onBusy={setBusy}
      />
      <div className="flex flex-wrap items-center gap-2 border-t border-edge pt-3">
        <button
          tabIndex={busy || index === 0 ? -1 : 0}
          type="button"
          className="tech-chip-btn"
          disabled={busy || index === 0}
          onClick={() => setIndex(index - 1)}
        >
          Previous
        </button>
        <button
          tabIndex={busy ? -1 : 0}
          type="button"
          className="tech-primary-btn"
          disabled={busy}
          onClick={() => setIndex(index + 1)}
        >
          {index + 1 === answers.length ? 'Review answers' : 'Next question'}
        </button>
        {index + 1 < answers.length && (
          <button
            tabIndex={busy ? -1 : 0}
            type="button"
            className="tech-chip-btn"
            disabled={busy}
            onClick={() => setIndex(answers.length)}
          >
            Review answers
          </button>
        )}
        {nextUnanswered !== undefined && nextUnanswered !== index + 1 && (
          <button
            tabIndex={busy ? -1 : 0}
            type="button"
            className="tech-chip-btn"
            disabled={busy}
            onClick={() => setIndex(nextUnanswered)}
          >
            Next unanswered
          </button>
        )}
      </div>
    </div>
  );
}
