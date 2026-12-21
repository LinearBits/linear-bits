import { countLabel } from '@/lib/utils/plural';
import type { RecallCounts } from './topicReviewCards';

/** Where a set of questions stands, as the scheduler sees it. */
export function RecallBar({ counts }: { counts: RecallCounts }) {
  const started = counts.learning + counts.solid;
  const share = (count: number) => `${counts.total ? (count * 100) / counts.total : 0}%`;
  const label = started
    ? [
        counts.solid ? `${counts.solid} solid` : '',
        counts.learning ? `${counts.learning} learning` : '',
        counts.due ? `${counts.due} due` : '',
      ]
        .filter(Boolean)
        .join(', ')
    : countLabel(counts.total, 'question');
  return (
    <span className="recall-bar">
      <span className="recall-bar__track" aria-hidden>
        <span data-strength="solid" style={{ width: share(counts.solid) }} />
        <span data-strength="learning" style={{ width: share(counts.learning) }} />
      </span>
      <span className="recall-bar__label">{label}</span>
    </span>
  );
}
