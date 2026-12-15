import { useMemo } from 'react';
import { countLabel } from '@/lib/utils/plural';
import { activityHeatmap, activityTotals, dayKey } from '@/store/persistence/activity';
import { LearnWidget } from './widgets/LearnWidget';
import { heatLevel, streakMilestoneLabel } from './progressSignals';
import './progress-activity.css';

const HEATMAP_WEEKS = 26;

/**
 * Twenty-six weeks of retrieval history in ~71px. Deliberately NOT demoted in
 * the compaction pass: shortening it to a week would trade the page's densest
 * real signal for nothing.
 */
export function DashboardActivityWidget({
  activityDays,
  streak,
}: {
  activityDays: Record<string, number>;
  streak: number;
}) {
  const todayKey = dayKey(new Date());
  const heatmap = useMemo(() => activityHeatmap(activityDays, HEATMAP_WEEKS), [activityDays]);
  const totals = useMemo(() => activityTotals(heatmap), [heatmap]);
  const milestone = streakMilestoneLabel(streak);

  if (totals.activeDays === 0) {
    return (
      <LearnWidget
        id="activity"
        title="Activity"
        teach="No activity yet — solve or review a problem to light up today's square."
      />
    );
  }

  const heatmapSummary =
    `Study activity for the last ${HEATMAP_WEEKS} weeks. ` +
    `${totals.activeDays} active ${totals.activeDays === 1 ? 'day' : 'days'}, ` +
    `${totals.totalEvents} study ${totals.totalEvents === 1 ? 'action' : 'actions'} recorded.`;

  return (
    <LearnWidget
      id="activity"
      title="Activity"
      stat={`${countLabel(HEATMAP_WEEKS, 'week')} · ${totals.activeDays} day${
        totals.activeDays === 1 ? '' : 's'
      } · ${countLabel(totals.totalEvents, 'action')}`}
      teach={`${streak} day streak${milestone ? ` — ${milestone}` : ''}`}
    >
      <div className="learn-progress-heatmap" role="img" aria-label={heatmapSummary}>
        {heatmap.flat().map((cell) => {
          const future = cell.date > todayKey;
          return (
            <i
              key={cell.date}
              className={`learn-progress-heatmap__cell learn-progress-heatmap__cell--${heatLevel(cell.count)}${future ? ' learn-progress-heatmap__cell--future' : ''}`}
              title={
                future
                  ? undefined
                  : `${cell.date}: ${cell.count} ${cell.count === 1 ? 'action' : 'actions'}`
              }
            />
          );
        })}
      </div>
    </LearnWidget>
  );
}
