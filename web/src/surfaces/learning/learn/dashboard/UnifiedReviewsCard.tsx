import { lazy, Suspense, useId, useMemo, useState } from 'react';
import { LayersIcon, RefreshCwIcon, SparklesIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { prepRunHref } from '@/surfaces/learning/learn/tech/prep/prepRoute';
import { summarizeDue } from '@/surfaces/learning/learn/tech/prep/topicReviewCards';
import { useTopicReviews } from '@/surfaces/learning/learn/tech/prep/useTopicReviews';
import { DashboardReviewsWidget } from './DashboardReviewsWidget';
import type { DashboardDue } from './useDashboardAggregates';

const DashboardTopicReviewsWidget = lazy(() =>
  import('./DashboardTopicReviewsWidget').then((m) => ({
    default: m.DashboardTopicReviewsWidget,
  })),
);

type ReviewTab = 'all' | 'dsa' | 'tech';

export interface UnifiedReviewsCardProps {
  readonly due: DashboardDue | null;
  readonly dueCount: number;
  readonly memorization: { resolved: boolean; allowed: boolean };
  readonly onStartReview: () => void;
  readonly onNavigate: (href: string) => void;
}

/**
 * Unifies DSA spaced repetition reviews and Tech Encyclopedia FSRS reviews into
 * one calm, tabbed review hub with combined due count and 1-click session start.
 */
export function UnifiedReviewsCard({
  due,
  dueCount,
  memorization,
  onStartReview,
  onNavigate,
}: UnifiedReviewsCardProps) {
  const [tab, setTab] = useState<ReviewTab>('all');
  const tabsId = useId();
  const techEnabled = useFeatureFlag('tech');
  const { cards, settled } = useTopicReviews();
  const topicSummary = useMemo(() => summarizeDue(cards), [cards]);

  const dsaDue = due ? dueCount : 0;
  const techDue = techEnabled && settled ? topicSummary.due : 0;
  const totalDue = dsaDue + techDue;

  return (
    <section
      data-testid="unified-reviews-card"
      aria-label="Unified interview review queue"
      className="flex flex-col gap-3 rounded-lg border border-border-default bg-surface-100 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <RefreshCwIcon className="size-4 text-accent" aria-hidden="true" />
          <h3 className="m-0 text-sm font-semibold text-ink">Spaced Review Queue</h3>
          <span
            className={cn(
              'rounded-md border px-2 py-0.5 font-mono text-xs tabular-nums font-medium',
              totalDue > 0
                ? 'border-accent/30 bg-accent-bg text-accent'
                : 'border-edge bg-panel2 text-ink3',
            )}
          >
            {totalDue > 0 ? `${countLabel(totalDue, 'card')} due` : 'Caught up'}
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Review deck filter"
          className="inline-flex items-center gap-1 rounded-md border border-edge bg-panel2/70 p-0.5"
        >
          {(
            [
              { id: 'all', label: 'All', count: totalDue },
              { id: 'dsa', label: 'DSA', count: dsaDue },
              ...(techEnabled
                ? [{ id: 'tech' as const, label: 'Tech & System', count: techDue }]
                : []),
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                id={`${tabsId}-${item.id}`}
                role="tab"
                type="button"
                tabIndex={active ? 0 : -1}
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={cn(
                  'inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors',
                  active ? 'bg-panel text-ink shadow-xs' : 'text-ink3 hover:text-ink',
                )}
              >
                <span>{item.label}</span>
                {item.count > 0 ? (
                  <span className="font-mono text-xs tabular-nums text-accent">{item.count}</span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {totalDue > 0 && tab === 'all' ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-edge bg-panel2/50 px-3 py-2 text-xs">
          <span className="text-ink2">
            Clear your due recall before learning new problems to lock in long-term retention.
          </span>
          <div className="flex items-center gap-2">
            {dsaDue > 0 ? (
              <button
                tabIndex={0}
                type="button"
                onClick={onStartReview}
                className="inline-flex items-center gap-1.5 rounded-md bg-primary-solid px-2.5 py-1.5 text-xs font-semibold text-primary-solid-foreground transition-[background-color,transform] duration-150 hover:bg-primary-solid-hover active:scale-[0.98]"
              >
                <LayersIcon className="size-3.5" aria-hidden="true" />
                <span>Review DSA ({dsaDue})</span>
              </button>
            ) : null}
            {techDue > 0 ? (
              <button
                tabIndex={0}
                type="button"
                onClick={() => onNavigate(prepRunHref({ kind: 'due' }))}
                className="inline-flex items-center gap-1.5 rounded-md border border-accent/40 bg-accent-bg px-2.5 py-1.5 text-xs font-semibold text-accent transition-[border-color,transform] duration-150 hover:border-accent active:scale-[0.98]"
              >
                <SparklesIcon className="size-3.5" aria-hidden="true" />
                <span>Review Tech ({techDue})</span>
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="flex flex-col gap-3">
        {tab === 'all' || tab === 'dsa' ? (
          <DashboardReviewsWidget
            due={due}
            dueCount={dueCount}
            memorization={memorization}
            onStartReview={onStartReview}
          />
        ) : null}
        {(tab === 'all' || tab === 'tech') && techEnabled ? (
          <Suspense fallback={null}>
            <DashboardTopicReviewsWidget onNavigate={onNavigate} />
          </Suspense>
        ) : null}
      </div>
    </section>
  );
}
