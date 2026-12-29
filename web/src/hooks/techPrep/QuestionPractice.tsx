import { useEffect, useState, useSyncExternalStore, type ReactNode, type Ref } from 'react';
import { InlineText } from '@/components/shared/InlineText';
import { createRuntimeToken } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useTechPrepController } from '@/hooks/techPrep/useTechPrepController';
import { useTopicReviews } from '@/hooks/techPrep/useTopicReviews';
import {
  previewTopicGrades,
  TOPIC_RATINGS,
  waitLabel,
  type TopicReviewCard,
} from '@/hooks/techPrep/topicReviewCards';
import type { TechPrepRating } from '@/platform/api/techPrepApi';
import type { FlattenedInterviewQuestion } from '@/content/techInterviewQuestions';

export type InterviewQuestion = Pick<
  FlattenedInterviewQuestion,
  | 'id'
  | 'kind'
  | 'question'
  | 'conciseAnswer'
  | 'deepAnswer'
  | 'keyPoints'
  | 'followUps'
  | 'redFlags'
>;

interface Attempt {
  draft: string;
  revealed: boolean;
  rated?: string;
}

const empty: Attempt = { draft: '', revealed: false };
const attempts = createRuntimeToken<Map<string, Attempt>>('learn/interview-attempts');
const changed = 'learn-interview-attempt-changed';

function subscribe(notify: () => void) {
  window.addEventListener(changed, notify);
  return () => window.removeEventListener(changed, notify);
}

function useAttempt(key: string) {
  const store = useAppRuntime().get(attempts, (runtime) => {
    const data = new Map<string, Attempt>();
    runtime.onAccountReset(() => data.clear());
    return data;
  });
  const read = () => store.get(key) ?? empty;
  const state = useSyncExternalStore(subscribe, read, () => empty);
  function update(next: Attempt) {
    store.set(key, next);
    window.dispatchEvent(new Event(changed));
  }
  return { state, update, read };
}

interface Props {
  skillId: string;
  question: InterviewQuestion;
  onOpenBank?: () => void;
}

export function QuestionPractice(props: Props) {
  const controller = useTechPrepController();
  const reviews = useTopicReviews();
  const { skillId, question } = props;
  return (
    <PracticePanel
      {...props}
      scope={controller.viewerScope}
      card={reviews.cards[question.id]}
      onGrade={(rating) => {
        reviews.grade({ skillId, id: question.id }, rating);
        if (!controller.isQuestionPracticed(skillId, question.id))
          controller.toggleQuestionPracticed(skillId, question.id);
      }}
    />
  );
}

export function PracticePanel({
  scope,
  skillId,
  question,
  card,
  onGrade,
  onOpenBank,
  review,
  evaluate,
  revealRef,
}: Props & {
  revealRef?: Ref<HTMLButtonElement>;
  scope: string;
  card: TopicReviewCard | undefined;
  onGrade: (rating: TechPrepRating) => void;
  review?: boolean;
  evaluate?: (draft: string) => ReactNode;
}) {
  const { state, update, read } = useAttempt(JSON.stringify([scope, skillId, question.id]));
  const { draft, revealed, rated } = state;
  const [freshReview, setFreshReview] = useState(review);
  useEffect(() => {
    if (freshReview) {
      update({ draft, revealed: false });
      setFreshReview(false);
    }
  }, [freshReview, draft, update]);
  const reflection = question.kind === 'resume_verify';
  const waits = previewTopicGrades(card);
  const toggle = () => update({ ...state, revealed: !revealed });
  function rate(rating: TechPrepRating, label: string) {
    if (read().rated || !read().revealed) return;
    update({ ...state, rated: label });
    onGrade(rating);
  }
  return (
    <section className="space-y-3 text-xs text-ink2" aria-label="Interview practice">
      <h3 className="text-sm font-semibold leading-snug text-ink">
        <InlineText text={question.question} />
      </h3>
      <textarea
        rows={3}
        aria-label="Your practice answer"
        value={draft}
        readOnly={!!rated}
        onChange={(event) => update({ ...state, draft: event.target.value })}
        placeholder="Answer aloud or write a draft here. Your voice stays off the record."
        className="w-full resize-y rounded-md border border-edge bg-panel p-2.5 text-sm text-ink focus:border-accent"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          tabIndex={0}
          ref={revealRef}
          type="button"
          className="rounded-md border border-accent/50 bg-accent-bg px-3 py-2 font-semibold text-accent hover:border-accent"
          aria-expanded={revealed}
          onClick={toggle}
        >
          {revealed ? 'Hide answer' : reflection ? 'Reveal talking points' : 'Reveal answer'}
        </button>
        {onOpenBank && (
          <button
            tabIndex={0}
            type="button"
            className="px-2 py-1 text-accent hover:underline"
            onClick={onOpenBank}
          >
            Open in Interview Bank →
          </button>
        )}
        {rated && (
          <button
            tabIndex={0}
            type="button"
            className="text-accent hover:underline"
            onClick={() => update(empty)}
          >
            Try again
          </button>
        )}
      </div>
      {rated && (
        <p role="status" className="text-good">
          {rated} ·{' '}
          {card ? 'Next review in ' + waitLabel(card.due - Date.now()) : 'Review scheduled'}
        </p>
      )}
      {revealed && !freshReview && (
        <div className="space-y-3 rounded-md border border-edge bg-panel2/40 p-3 leading-relaxed">
          {!reflection && (
            <p>
              <InlineText text={question.conciseAnswer} />
            </p>
          )}
          <ul className="list-disc space-y-1 pl-4">
            {question.keyPoints.map((point) => (
              <li key={point}>
                <InlineText text={point} />
              </li>
            ))}
          </ul>
          {question.followUps.map((prompt) => (
            <p key={prompt}>
              <strong className="text-accent">Follow-up</strong> {prompt}
            </p>
          ))}
          {question.deepAnswer !== question.conciseAnswer && !reflection && (
            <details>
              <summary className="cursor-pointer text-accent">Full explanation</summary>
              <p className="mt-2">
                <InlineText text={question.deepAnswer} />
              </p>
            </details>
          )}
          {reflection ? (
            <p>Use a real example from your work and explain what you would change.</p>
          ) : (
            !rated && (
              <div
                className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
                role="group"
                aria-label="Rate your recall"
              >
                {TOPIC_RATINGS.map(({ rating, label }) => (
                  <button
                    tabIndex={0}
                    key={rating}
                    type="button"
                    onClick={() => rate(rating, label)}
                    className="rounded border border-edge bg-panel px-2 py-1.5 hover:border-accent"
                  >
                    <span className="block font-semibold text-ink">{label}</span>
                    {waitLabel(waits[rating])}
                  </button>
                ))}
              </div>
            )
          )}
        </div>
      )}
      {!reflection && evaluate?.(draft)}
    </section>
  );
}
