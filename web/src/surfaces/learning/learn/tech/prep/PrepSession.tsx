import { useEffect, useRef, useState } from 'react';
import { ArrowRightIcon, Loader2Icon } from 'lucide-react';
import { ExpandingTextArea } from '@linearbits/design/ui/ExpandingTextArea';
import { Button } from '@linearbits/design/ui/formControls';
import { Meter } from '@linearbits/design/ui/feedback';
import type { TechSkillDef } from '@/content/techSkills.data';
import type { TechPrepRating } from '@/platform/api/techPrepApi';
import { useAccountQuery } from '@/platform/api/query/accountQuery';
import { countLabel } from '@/lib/utils/plural';
import { InlineText } from './InlineText';
import {
  buildDueQueue,
  buildPracticeQueue,
  dueByTopic,
  type PrepQuestionPool,
  prepQuestionsQuery,
  PREP_LEVEL_LABELS,
  type PrepQuestion,
} from './prepQuestions';
import { prepRunHref, type PrepRun } from './prepRoute';
import { answerPrepQuestion, startPrepSession, type PrepSessionState } from './prepSessionState';
import { RecallAnswer } from './RecallAnswer';
import { waitLabel, type TopicReviewCards } from './topicReviewCards';

/** A review stops here so a long absence does not turn into one endless sitting. */
const MAX_DUE_PER_SESSION = 30;

function typingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    target.closest('input, textarea, select, button, a, summary, [contenteditable="true"]') !== null
  );
}

function QuestionStep({
  question,
  card,
  initialDraft,
  paused,
  onDefer,
  onGrade,
  onOpenConcept,
}: {
  question: PrepQuestion;
  card: TopicReviewCards[string] | undefined;
  initialDraft: string;
  paused: boolean;
  onDefer: ((draft: string) => void) | undefined;
  onGrade: (rating: TechPrepRating) => void;
  onOpenConcept: (skillId: string, conceptId: string) => void;
}) {
  const [draft, setDraft] = useState(initialDraft);
  const [revealed, setRevealed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const answer = useRef<HTMLDivElement>(null);
  const grade = useRef(onGrade);
  grade.current = onGrade;

  useEffect(() => {
    if (paused) return;
    if (revealed) {
      answer.current?.focus({ preventScroll: true });
      return;
    }
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView?.({ block: 'nearest' });
  }, [paused, revealed]);

  useEffect(() => {
    if (paused) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing || event.repeat)
        return;
      const ticking = event.target instanceof HTMLInputElement && event.target.type === 'checkbox';
      if (typingTarget(event.target) && !(ticking && event.key !== ' ')) return;
      if (!revealed && event.key === ' ') {
        event.preventDefault();
        setRevealed(true);
      } else if (revealed && ['1', '2', '3', '4'].includes(event.key)) {
        event.preventDefault();
        grade.current(Number(event.key) as TechPrepRating);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paused, revealed]);

  return (
    <div className="prep-step">
      <p className="prep-step__context">
        <span>{question.skillName}</span>
        <span>{PREP_LEVEL_LABELS[question.level]}</span>
      </p>
      <h3 ref={heading} tabIndex={-1} className="prep-step__question">
        <InlineText text={question.question} />
      </h3>
      {revealed ? (
        <div
          ref={answer}
          tabIndex={-1}
          className="prep-step__answer"
          aria-label="Answer"
          role="group"
        >
          {draft.trim() ? (
            <div className="prep-step__draft">
              <h4>You wrote</h4>
              <p>{draft}</p>
            </div>
          ) : null}
          <RecallAnswer question={question} card={card} onGrade={onGrade} />
          {question.concept ? (
            <button
              tabIndex={0}
              type="button"
              className="topic-link"
              onClick={() => onOpenConcept(question.skillId, question.concept!.id)}
            >
              Read “{question.concept.title}” in the {question.skillName} guide
            </button>
          ) : null}
        </div>
      ) : (
        <>
          <ExpandingTextArea
            aria-label="Your answer (optional)"
            placeholder="Say it out loud, or write it here"
            minRows={3}
            maxRows={12}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                setRevealed(true);
              }
            }}
          />
          <div className="prep-step__reveal">
            <Button
              variant="primary"
              size="md"
              aria-keyshortcuts="Space"
              onClick={() => setRevealed(true)}
            >
              Show answer
            </Button>
            {onDefer ? (
              <Button variant="outline" size="md" onClick={() => onDefer(draft)}>
                Answer later
              </Button>
            ) : null}
            <span className="prep-keys">
              <kbd>Space</kbd> shows the answer, then <kbd>1</kbd> to <kbd>4</kbd> grade it
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function SessionSummary({
  session,
  questions,
  cards,
  onAgain,
  onReview,
  onExit,
  onOpenConcept,
}: {
  session: PrepSessionState;
  questions: readonly PrepQuestion[];
  cards: TopicReviewCards;
  onAgain: () => void;
  onReview: (questions: readonly PrepQuestion[]) => void;
  onExit: () => void;
  onOpenConcept: (skillId: string, conceptId: string) => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const answered = questions.filter((question) => session.firstGrades.has(question.id));
  const known = answered.filter((question) => session.firstGrades.get(question.id)! >= 3);
  const shaky = answered.filter((question) => session.firstGrades.get(question.id)! < 3);
  const now = Date.now();
  const next = answered
    .map((question) => cards[question.id]?.due ?? Infinity)
    .reduce((soonest, due) => Math.min(soonest, due), Infinity);
  return (
    <div className="prep-summary">
      <h3 ref={heading} tabIndex={-1}>
        You knew {known.length} of {answered.length}
      </h3>
      {Number.isFinite(next) ? (
        <p>
          The first one comes back {next <= now ? 'now' : `in ${waitLabel(next - now)}`}. Learn
          shows it when it is due.
        </p>
      ) : null}
      {shaky.length > 0 ? (
        <section aria-labelledby="prep-shaky-title">
          <h4 id="prep-shaky-title">Read these again</h4>
          <ul>
            {shaky.map((question) => (
              <li key={question.id}>
                <span>
                  <InlineText text={question.question} />
                </span>
                {question.concept ? (
                  <button
                    tabIndex={0}
                    type="button"
                    className="topic-link"
                    onClick={() => onOpenConcept(question.skillId, question.concept!.id)}
                  >
                    {question.skillName}: {question.concept.title}
                  </button>
                ) : (
                  <span className="prep-summary__topic">{question.skillName}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <div className="prep-summary__actions">
        <Button variant="primary" size="md" onClick={onAgain}>
          Practice more
        </Button>
        {shaky.length > 0 ? (
          <Button variant="outline" size="md" onClick={() => onReview(shaky)}>
            Practice missed questions
          </Button>
        ) : null}
        <Button variant="outline" size="md" onClick={onExit}>
          Done
        </Button>
      </div>
    </div>
  );
}

interface PrepSessionProps {
  run: PrepRun;
  skillById: ReadonlyMap<string, TechSkillDef>;
  cards: TopicReviewCards;
  /** The learner's schedule has loaded, so the queue can be chosen from it. */
  settled: boolean;
  onGrade: (question: PrepQuestion, rating: TechPrepRating) => void;
  onExit: () => void;
  onOpenConcept: (skillId: string, conceptId: string) => void;
}

function sessionTitle(run: PrepRun, skillById: ReadonlyMap<string, TechSkillDef>): string {
  if (run.kind === 'due') return 'Review';
  const names = run.skillIds.flatMap((id) => skillById.get(id)?.name ?? []);
  return names.length === 1 ? `${names[0]} practice` : 'Practice';
}

function SessionLoading() {
  return (
    <div className="prep-session" role="status">
      <Loader2Icon className="size-5 animate-spin motion-reduce:animate-none" aria-hidden />
      <span className="sr-only">Loading questions</span>
    </div>
  );
}

/** One question at a time: answer, check, grade. The grade decides when it returns. */
export function PrepSession(props: PrepSessionProps) {
  const [round, setRound] = useState(0);
  if (!props.settled) return <SessionLoading />;
  return (
    <SessionRound
      key={`${prepRunHref(props.run)}#${round}`}
      {...props}
      onAgain={() => setRound((count) => count + 1)}
    />
  );
}

type SessionRoundProps = PrepSessionProps & { onAgain: () => void };

/** Fixes the topics when the round starts: grading changes what is due, not what was asked. */
function SessionRound(props: SessionRoundProps) {
  const { run, skillById, cards, onExit } = props;
  const [skills] = useState(() =>
    run.kind === 'due'
      ? dueByTopic(cards, skillById).map((topic) => topic.skill)
      : run.skillIds.flatMap((id) => skillById.get(id) ?? []),
  );
  const pool = useAccountQuery(prepQuestionsQuery(skills));
  if (pool.data) return <SessionQuestions {...props} pool={pool.data} />;
  if (pool.isFetching || !pool.isError) return <SessionLoading />;
  return (
    <div className="prep-session" role="alert">
      <h2 className="prep-session__title">{sessionTitle(run, skillById)}</h2>
      <p>These questions did not load. Check your connection and try again.</p>
      <div className="prep-summary__actions">
        <Button variant="primary" size="md" onClick={() => void pool.refetch()}>
          Try again
        </Button>
        <Button variant="outline" size="md" onClick={onExit}>
          Back
        </Button>
      </div>
    </div>
  );
}

function SessionQuestions({
  run,
  skillById,
  cards,
  pool,
  onGrade,
  onExit,
  onAgain,
  onOpenConcept,
}: SessionRoundProps & { pool: PrepQuestionPool }) {
  const [questions] = useState(() =>
    run.kind === 'due'
      ? buildDueQueue(pool.all, cards, MAX_DUE_PER_SESSION)
      : buildPracticeQueue(pool.practice, cards, run.length, run.level),
  );
  const [session, setSession] = useState<PrepSessionState>(() => startPrepSession(questions));
  const [paused, setPaused] = useState(false);
  const [drafts, setDrafts] = useState<Map<string, string>>(() => new Map());
  const question = session.queue[0];
  const step = session.firstGrades.size;

  const defer = (draft: string) => {
    if (!question || session.queue.length < 2) return;
    setDrafts((prev) => new Map(prev).set(question.id, draft));
    setSession({ ...session, queue: [...session.queue.slice(1), question] });
  };

  const grade = (rating: TechPrepRating) => {
    if (!question) return;
    if (drafts.has(question.id)) {
      const remainingDrafts = new Map(drafts);
      remainingDrafts.delete(question.id);
      setDrafts(remainingDrafts);
    }
    onGrade(question, rating);
    setSession((state) => answerPrepQuestion(state, rating));
  };

  if (session.total === 0) {
    return (
      <div className="prep-session">
        <h2 className="prep-session__title">
          {run.kind === 'due' ? 'Nothing is due' : 'No questions at this level'}
        </h2>
        <p>
          {run.kind === 'due'
            ? 'You are caught up. Pick topics to practice something new.'
            : 'Pick another level or add a topic.'}
        </p>
        <Button variant="primary" size="md" onClick={onExit}>
          Choose topics <ArrowRightIcon className="size-4" aria-hidden />
        </Button>
      </div>
    );
  }
  return (
    <div className="prep-session">
      <header className="prep-session__head">
        <h2 className="prep-session__title">{sessionTitle(run, skillById)}</h2>
        {question ? (
          <>
            <Meter value={step} max={session.total} height={4} label="Questions answered" />
            <span className="prep-session__count">
              {Math.min(step + 1, session.total)} of {session.total}
            </span>
            <Button variant="outline" size="sm" onClick={() => setPaused(!paused)}>
              {paused ? 'Resume' : 'Pause'}
            </Button>
            <Button variant="outline" size="sm" onClick={onExit}>
              End
            </Button>
          </>
        ) : (
          <span className="prep-session__count">{countLabel(session.total, 'question')}</span>
        )}
      </header>
      {question ? (
        <div hidden={paused}>
          <QuestionStep
            key={`${question.id}:${session.firstGrades.has(question.id)}`}
            question={question}
            card={cards[question.id]}
            paused={paused}
            initialDraft={drafts.get(question.id) ?? ''}
            onDefer={session.queue.length > 1 ? defer : undefined}
            onGrade={grade}
            onOpenConcept={onOpenConcept}
          />
        </div>
      ) : (
        <SessionSummary
          onReview={(missed) => setSession(startPrepSession(missed))}
          session={session}
          questions={questions}
          cards={cards}
          onAgain={onAgain}
          onExit={onExit}
          onOpenConcept={onOpenConcept}
        />
      )}
    </div>
  );
}
