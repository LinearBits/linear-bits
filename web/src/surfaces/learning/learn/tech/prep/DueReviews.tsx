import { Button } from '@linearbits/design/ui/formControls';
import { countLabel } from '@/lib/utils/plural';
import type { dueByTopic } from './prepQuestions';

/** Questions whose review has come round, and the one button that starts them. */
export function DueReviews({
  topics,
  onReview,
}: {
  topics: ReturnType<typeof dueByTopic>;
  onReview: () => void;
}) {
  const total = topics.reduce((sum, topic) => sum + topic.due, 0);
  if (total === 0) return null;
  return (
    <section className="prep-due" aria-labelledby="prep-due-title">
      <div>
        <h3 id="prep-due-title">{countLabel(total, 'question')} due</h3>
        <p>
          {topics
            .slice(0, 4)
            .map((topic) => `${topic.skill.name} ${topic.due}`)
            .join(', ')}
          {topics.length > 4 ? ` and ${countLabel(topics.length - 4, 'more topic')}` : ''}
        </p>
      </div>
      <Button variant="primary" size="md" onClick={onReview}>
        Review now
      </Button>
    </section>
  );
}
