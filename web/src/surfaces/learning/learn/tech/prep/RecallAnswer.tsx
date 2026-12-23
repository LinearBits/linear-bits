import { useId, useMemo, useState } from 'react';
import type { TechPrepRating } from '@/platform/api/techPrepApi';
import { cn } from '@/lib/utils/cn';
import { InlineText } from './InlineText';
import type { PrepQuestion } from './prepQuestions';
import {
  previewTopicGrades,
  TOPIC_RATINGS,
  waitLabel,
  type TopicReviewCard,
} from './topicReviewCards';

function ratingFor(covered: number, total: number): TechPrepRating | null {
  if (covered === 0) return null;
  if (covered === total) return 3;
  return covered * 2 >= total ? 2 : 1;
}

/**
 * The answer, the points to check yours against, and the four grades. Ticking
 * points suggests a grade; the learner still picks it.
 */
export function RecallAnswer({
  question,
  card,
  onGrade,
}: {
  question: PrepQuestion;
  card: TopicReviewCard | undefined;
  onGrade: (rating: TechPrepRating) => void;
}) {
  const [covered, setCovered] = useState<ReadonlySet<string>>(new Set());
  const waits = useMemo(() => previewTopicGrades(card), [card]);
  const gradeLabelId = useId();
  const suggested = ratingFor(covered.size, question.points.length);

  const toggle = (point: string) => {
    const next = new Set(covered);
    if (!next.delete(point)) next.add(point);
    setCovered(next);
  };

  return (
    <div className="topic-answer">
      <p className="topic-answer__text">
        <InlineText text={question.answer} />
      </p>
      {question.points.length > 0 ? (
        <fieldset className="topic-points">
          <legend>
            Which of these did you say?
            {covered.size > 0 ? (
              <span className="topic-points__count">
                {covered.size} of {question.points.length}
              </span>
            ) : null}
          </legend>
          {question.points.map((point) => (
            <label key={point} className="topic-points__item">
              <input type="checkbox" checked={covered.has(point)} onChange={() => toggle(point)} />
              <span>
                <InlineText text={point} />
              </span>
            </label>
          ))}
        </fieldset>
      ) : null}
      {question.detail || question.redFlags.length > 0 || question.followUps.length > 0 ? (
        <details className="topic-more">
          <summary>Fuller answer, red flags and follow-ups</summary>
          {question.detail ? (
            <p>
              <InlineText text={question.detail} />
            </p>
          ) : null}
          {question.redFlags.length > 0 ? (
            <>
              <h5>What worries an interviewer</h5>
              <ul>
                {question.redFlags.map((flag) => (
                  <li key={flag}>
                    <InlineText text={flag} />
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {question.followUps.length > 0 ? (
            <>
              <h5>What they may ask next</h5>
              <ul>
                {question.followUps.map((followUp) => (
                  <li key={followUp}>
                    <InlineText text={followUp} />
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </details>
      ) : null}
      <div className="topic-grades" role="group" aria-labelledby={gradeLabelId}>
        <p id={gradeLabelId} className="topic-grades__label">
          How well did you know it?
        </p>
        <div className="topic-grades__row">
          {TOPIC_RATINGS.map(({ rating, label }) => (
            <button
              tabIndex={0}
              key={rating}
              type="button"
              className={cn('topic-grade', suggested === rating && 'is-suggested')}
              aria-label={`${label}, ask again in ${waitLabel(waits[rating])}`}
              aria-keyshortcuts={String(rating)}
              onClick={() => onGrade(rating)}
            >
              <span className="topic-grade__label">{label}</span>
              <span className="topic-grade__wait">{waitLabel(waits[rating])}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
