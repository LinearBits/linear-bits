import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ChevronDownIcon } from 'lucide-react';
import type { TechPrepRating } from '@/platform/api/techPrepApi';
import { cn } from '@/lib/utils/cn';
import { InlineText } from './InlineText';
import { PREP_LEVEL_LABELS, type PrepQuestion } from './prepQuestions';
import { RecallAnswer } from './RecallAnswer';
import {
  isTopicCardDue,
  recallStrength,
  waitLabel,
  type TopicReviewCard,
} from './topicReviewCards';

function scheduleNote(card: TopicReviewCard | undefined, now: number): string {
  if (!card) return 'Not tried yet';
  if (isTopicCardDue(card, now)) return 'Due now';
  return `Next review in ${waitLabel(card.due - now)}`;
}

/** One question with its answer hidden until the learner has had a go. */
export function RecallCard({
  question,
  card,
  onGrade,
  focused = false,
  showLevel = false,
  action,
}: {
  question: PrepQuestion;
  card: TopicReviewCard | undefined;
  onGrade: (question: PrepQuestion, rating: TechPrepRating) => void;
  /** Opened from a link to this question. */
  focused?: boolean;
  showLevel?: boolean;
  action?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const answerId = useId();
  const root = useRef<HTMLElement>(null);
  const now = Date.now();
  const strength = isTopicCardDue(card, now) ? 'due' : recallStrength(card);

  useEffect(() => {
    if (focused) root.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [focused]);

  return (
    <article
      ref={root}
      id={`tech-q-${question.id}`}
      className={cn('topic-recall', focused && 'is-focused')}
    >
      <div className="topic-recall__head">
        <h4 className="topic-recall__question">
          <InlineText text={question.question} />
        </h4>
        {action}
      </div>
      <div className="topic-recall__bar">
        <button
          tabIndex={0}
          type="button"
          className="topic-reveal"
          aria-expanded={open}
          aria-controls={answerId}
          onClick={() => setOpen((shown) => !shown)}
        >
          {open ? 'Hide answer' : 'Show answer'}
          <ChevronDownIcon className={cn('size-3.5', open && 'rotate-180')} aria-hidden />
        </button>
        <span className="topic-recall__meta" data-strength={strength} role="status">
          {showLevel ? `${PREP_LEVEL_LABELS[question.level]} · ` : ''}
          {scheduleNote(card, now)}
        </span>
      </div>
      <div id={answerId}>
        {open ? (
          <RecallAnswer
            question={question}
            card={card}
            onGrade={(rating) => {
              onGrade(question, rating);
              setOpen(false);
            }}
          />
        ) : null}
      </div>
    </article>
  );
}
