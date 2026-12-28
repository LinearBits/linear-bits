import {
  BadgeCheckIcon,
  CalendarCheckIcon,
  GraduationCapIcon,
  LayersIcon,
  PuzzleIcon,
  RepeatIcon,
  TrendingUpIcon,
  UserPlusIcon,
} from 'lucide-react';
import { consoleChrome } from '@admin/shell/console';
import { LoadingLine } from '@admin/shell/forms/adminFormUi';
import { StatCard } from '@admin/shell/StatCard';
import { cn } from '@linearbits/shared/ui/cn';
import { MetricSection } from './DashboardVisuals';
import { type AdminMetrics } from './metricsApi';
import {
  CARD_GRID,
  COUNTS_NOTE,
  FUNNEL_NOTE,
  ratio,
  SignupTrend,
} from './dashboardPanelPrimitives';

/**
 * Learning engagement — catalog, new learners and retention from admin metrics.
 *
 * Reads the workbench's copy of `/api/admin/metrics` rather than fetching its
 * own: the dashboard was making the same request twice on every mount, and this
 * panel had no share of the 30s refresh.
 */
export function LearningEngagementPanel({
  metrics,
  error,
}: {
  metrics: AdminMetrics | null;
  error?: string;
}) {
  if (!metrics) {
    if (error)
      return (
        <p className={cn(consoleChrome.empty, 'text-bad')} role="alert">
          {error}
        </p>
      );
    return <LoadingLine>Loading…</LoadingLine>;
  }
  const { content, users } = metrics;
  return (
    <div className="space-y-3 text-xs">
      {error ? (
        <p role="status" className="text-[11px] text-warn">
          Last refresh failed — showing the previous engagement metrics.
        </p>
      ) : null}
      <div className={CARD_GRID}>
        <StatCard
          label="Active problems"
          value={content.problems.toLocaleString()}
          icon={PuzzleIcon}
          tone="info"
          info={{ summary: 'Problems live in the learner catalog.', note: COUNTS_NOTE }}
        />
        <StatCard
          label="Active courses"
          value={content.courses.toLocaleString()}
          icon={GraduationCapIcon}
          tone="accent"
          info={{ summary: 'Courses live in the learner catalog.', note: COUNTS_NOTE }}
        />
        <StatCard
          label="Active items"
          value={content.items.toLocaleString()}
          icon={LayersIcon}
          tone="neutral"
          info={{
            summary: 'Lessons, readings, quizzes and problems inside live courses.',
            note: COUNTS_NOTE,
          }}
        />
        <StatCard
          wrapperClassName="col-span-full"
          label="New learners · 7d"
          value={users.new7d.toLocaleString()}
          sub={`${users.prev7d.toLocaleString()} the week before · ${users.total.toLocaleString()} in all`}
          icon={UserPlusIcon}
          tone="good"
          delta={{ value: users.new7d - users.prev7d, label: 'vs prev 7d', goodWhen: 'up' }}
          info={{
            summary:
              'Accounts created in the last seven days against the seven before, with the 14-day daily series.',
            note: `${COUNTS_NOTE} The daily series is read fresh on every poll.`,
          }}
        >
          <SignupTrend metrics={metrics} className="h-10" />
        </StatCard>
      </div>
      <RetentionSection metrics={metrics} />
    </div>
  );
}

/**
 * The acquisition block the API has always returned beside the funnel: does an
 * activated learner come back, and does a free one become Pro. Hidden on an
 * API that predates it; "unavailable" — never zeros — when its read failed.
 */
function RetentionSection({ metrics }: { metrics: AdminMetrics }) {
  const acquisition = metrics.acquisition;
  if (metrics.acquisitionAvailable === false) {
    return (
      <p role="status" className="text-[11px] text-warn">
        Retention metrics unavailable.
      </p>
    );
  }
  if (!acquisition) return null;
  const { d1, d7, d30, freeToPro, paidD30, activityDays } = acquisition;
  const habit = [
    activityDays.one,
    activityDays.two,
    activityDays.threeToFive,
    activityDays.sixToTen,
    activityDays.elevenPlus,
  ];
  const active = habit.reduce((sum, count) => sum + count, 0);
  const cohort = (label: string, day: number, metric: typeof d1) => (
    <StatCard
      label={label}
      value={metric.eligible > 0 ? metric.retained.toLocaleString() : '—'}
      sub={`of ${metric.eligible.toLocaleString()} back on day ${day}`}
      icon={RepeatIcon}
      tone="info"
      {...ratio(metric.retained, metric.eligible, `${label} retention`)}
    />
  );
  return (
    <MetricSection
      title={`Retention · activated in ${acquisition.windowDays}d`}
      icon={RepeatIcon}
      data-testid="retention"
      aria-label="Retention"
      meta={`${acquisition.activated.toLocaleString()} activated`}
      info={{
        summary: `Members who did something within 24 hours of signing up in the last ${acquisition.windowDays} days, and whether they came back.`,
        points: [
          'D1, D7 and D30 count activity on exactly that day after activation, over members activated long enough ago to be measured.',
          'Free → Pro: activated while free, then started Pro (trial, paid or comp).',
          'Paid D30: first paid 30–90 days ago and active again on day 30.',
          'Active days: how many distinct days each active member did anything in the window — one day is a bounce, eleven or more is a habit.',
        ],
        note: FUNNEL_NOTE,
      }}
    >
      <div className={CARD_GRID}>
        {cohort('Day 1', 1, d1)}
        {cohort('Day 7', 7, d7)}
        {cohort('Day 30', 30, d30)}
        <StatCard
          label="Free → Pro"
          value={freeToPro.converted.toLocaleString()}
          sub={`of ${freeToPro.eligible.toLocaleString()} activated while free`}
          icon={TrendingUpIcon}
          tone="good"
          {...ratio(freeToPro.converted, freeToPro.eligible, 'Free to Pro conversion')}
        />
        <StatCard
          label="Paid D30"
          value={paidD30.retained.toLocaleString()}
          sub={`of ${paidD30.eligible.toLocaleString()} paid 30–90 days ago`}
          icon={BadgeCheckIcon}
          tone="good"
          {...ratio(paidD30.retained, paidD30.eligible, 'Paid members back on day 30')}
        />
        <StatCard
          label={`Active days · ${acquisition.windowDays}d`}
          value={active.toLocaleString()}
          sub={`1 day ${activityDays.one} · 2 ${activityDays.two} · 3–5 ${activityDays.threeToFive} · 6–10 ${activityDays.sixToTen} · 11+ ${activityDays.elevenPlus}`}
          icon={CalendarCheckIcon}
          tone="accent"
          bars={habit}
        />
      </div>
    </MetricSection>
  );
}
