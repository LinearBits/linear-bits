import { useMemo } from 'react';
import { countLabel } from '@/lib/utils/plural';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { prepHomeHref, prepRunHref } from '@/surfaces/learning/learn/tech/prep/prepRoute';
import { summarizeDue, waitLabel } from '@/surfaces/learning/learn/tech/prep/topicReviewCards';
import { useTopicReviews } from '@/surfaces/learning/learn/tech/prep/useTopicReviews';
import { LearnWidget } from './widgets/LearnWidget';

/** Encyclopedia questions whose review is due, beside the problem reviews. */
export function DashboardTopicReviewsWidget({
  onNavigate,
}: {
  onNavigate: (href: string) => void;
}) {
  const enabled = useFeatureFlag('tech');
  const { cards, settled } = useTopicReviews();
  const { scheduled, due, dueTopics, nextDue } = useMemo(() => summarizeDue(cards), [cards]);
  if (!enabled || !settled) return null;

  if (due > 0) {
    return (
      <LearnWidget id="topic-reviews" title="Interview topics">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="lw-due">
            <strong>{due}</strong>
            <span>
              {due === 1 ? 'question' : 'questions'} due in {countLabel(dueTopics, 'topic')}
            </span>
          </p>
          <button
            tabIndex={0}
            type="button"
            className="lw-btn"
            onClick={() => onNavigate(prepRunHref({ kind: 'due' }))}
          >
            Review
          </button>
        </div>
      </LearnWidget>
    );
  }
  return (
    <LearnWidget
      id="topic-reviews"
      title="Interview topics"
      action={
        <button
          tabIndex={0}
          type="button"
          className="lw-inline-link"
          onClick={() => onNavigate(prepHomeHref())}
        >
          Practice
        </button>
      }
      teach={
        scheduled === 0
          ? 'React, SQL, system design and more. Questions you practice come back here for review.'
          : `Nothing due.${nextDue === null ? '' : ` Next question in ${waitLabel(nextDue - Date.now())}.`}`
      }
    />
  );
}
