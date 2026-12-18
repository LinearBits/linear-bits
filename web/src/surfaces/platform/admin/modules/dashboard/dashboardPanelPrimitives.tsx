import { SeriesChart } from './DashboardVisuals';
import { type AdminMetrics } from './metricsApi';

export const COUNTS_NOTE =
  'Counted by the API and cached for 1 minute (dashboardCountsTTL), so this card can trail the database by up to a minute.';

export const FUNNEL_NOTE =
  'Server facts only, cached by the API for 2 minutes (analyticsMetricsTTL). Test and anonymous accounts are excluded.';

/** Cards reflow to the panel's width, not the viewport's: panels are columns. */
export const CARD_GRID = 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.5rem),1fr))] gap-2';

/** "of signups · 44%" — every funnel share is against the step before it. */
export function shareOf(part: number, whole: number): string {
  return whole > 0 ? ` · ${Math.round((part / whole) * 100)}%` : '';
}

export function ratio(value: number, max: number, label: string) {
  return max > 0 ? { ring: { value, max, label } } : {};
}

export function SignupTrend({ metrics, className }: { metrics: AdminMetrics; className?: string }) {
  if (!metrics.signupsAvailable) {
    return (
      <p role="status" className="text-xs text-warn">
        Signup trend unavailable
      </p>
    );
  }
  return (
    <SeriesChart
      series={metrics.signups}
      label="Daily signup counts"
      tone="good"
      {...(className ? { className } : {})}
    />
  );
}
