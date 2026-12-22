import { FeedbackPrompt } from '@linearbits/shared/feedback/FeedbackPrompt';
import type { Item } from '@/content/types';
import { FeatureGate } from '@/shell/config/FeatureGate';

/** "Was this problem clear?" under the brief, in both the book and stacked layouts. */
export function ProblemFeedback({ item }: { item: Item }) {
  return (
    <FeatureGate flags={['feedback']}>
      <FeedbackPrompt
        target={{ type: 'problem', id: item.id, label: item.title }}
        prompt="Was this problem clear?"
      />
    </FeatureGate>
  );
}
