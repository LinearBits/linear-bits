import { DashboardActivityWidget } from './DashboardActivityWidget';
import { DashboardLevelWidget } from './DashboardLevelWidget';
import type { ProgressionView } from '@/hooks/useProgression';

/**
 * "Your progress" — the retrospective half. Nothing here is actionable, which
 * is exactly why it lives behind a drawer: it answers "how far have I come",
 * a question a learner asks on purpose rather than every visit.
 *
 * Lazily mounted on first open, so a learner who never opens it never pays for
 * the 182-cell heatmap.
 */
export default function DrawerProgressDeck({
  activityDays,
  streak,
  progression,
}: {
  activityDays: Record<string, number>;
  streak: number;
  progression: ProgressionView;
}) {
  return (
    <>
      <DashboardActivityWidget activityDays={activityDays} streak={streak} />
      <DashboardLevelWidget progression={progression} />
    </>
  );
}
