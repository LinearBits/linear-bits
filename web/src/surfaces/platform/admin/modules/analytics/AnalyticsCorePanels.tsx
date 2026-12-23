import {
  ActivityIcon,
  CheckCircle2Icon,
  EyeIcon,
  ListChecksIcon,
  LogInIcon,
  PlayIcon,
  RepeatIcon,
  TargetIcon,
  TimerIcon,
  UserPlusIcon,
  UsersIcon,
} from 'lucide-react';
import { consoleChrome } from '@admin/shell/console';
import { Metric, MetricGrid, pct, ReportTable, Section } from './analyticsUi';
import {
  definition,
  FEATURE_NAMES,
  feature,
  FilterButton,
  IdButton,
  ratio,
  words,
} from './analyticsCoreHelpers';
import { OverviewPanel, UsersPanel } from './AnalyticsOverviewUsersPanels';
import { CodingPanel, RoomsPanel } from './AnalyticsCodingRoomsPanels';
import { type EngagementReport } from './engagementApi';

export {
  CodingPanel,
  definition,
  FEATURE_NAMES,
  feature,
  FilterButton,
  IdButton,
  OverviewPanel,
  ratio,
  RoomsPanel,
  UsersPanel,
  words,
};

type PlanRow = EngagementReport['plans'][number];

export function PlansPanel({
  report,
  pickPlan,
}: {
  report: EngagementReport;
  pickPlan: (id: string) => void;
}) {
  const totals = report.plans.reduce(
    (sum, plan) => ({
      views: sum.views + plan.views,
      starts: sum.starts + plan.starts,
      active: sum.active + plan.activeFollowers,
      completed: sum.completed + plan.completions,
      followers: sum.followers + plan.users,
    }),
    { views: 0, starts: 0, active: 0, completed: 0, followers: 0 },
  );
  return (
    <div className="space-y-5">
      <MetricGrid>
        <Metric
          label="Template card impressions"
          value={totals.views}
          icon={EyeIcon}
          detail="Visible cards with analytics consent"
        />
        <Metric
          label="New plan followers"
          value={totals.starts}
          icon={UserPlusIcon}
          tone="good"
          detail="Server-created template plans in this period"
        />
        <Metric
          label="Active followers"
          value={totals.active}
          icon={ActivityIcon}
          tone="info"
          ring={{ value: totals.active, max: totals.followers, label: 'Of followers' }}
          detail="Incomplete plans updated in this period"
        />
        <Metric
          label="Fully marked plans"
          value={totals.completed}
          icon={CheckCircle2Icon}
          tone="good"
          detail="Current server snapshot; all items marked complete"
        />
        <Metric
          label="Current marked completion rate"
          value={
            totals.followers > 0
              ? ((totals.completed / totals.followers) * 100).toFixed(1) + '%'
              : '—'
          }
          icon={TargetIcon}
          ring={{ value: totals.completed, max: totals.followers, label: 'Completed' }}
          detail="Fully marked plans divided by current followers"
        />
      </MetricGrid>
      <Section
        title="Published templates"
        info={{
          summary:
            'Every published learning template: who saw it, followed it, progressed and solved plan problems.',
          points: [
            'Click a title to filter the report to that plan; click the row for its funnel.',
          ],
          note: 'Card impressions, detail views and run actions are consented client events. New followers, progress and marked completions come from saved plans and include learners without analytics consent; view-to-start rates would mix these populations. Verified solves are server-confirmed on plan problems in this period. Inactive 30d is a possible abandonment signal, not a confirmed withdrawal.',
        }}
      >
        <ReportTable
          label="Published templates"
          rows={report.plans}
          rowKey={(row) => row.id}
          minWidth="72rem"
          columns={(c) => [
            {
              header: 'Published template',
              cell: (row) => (
                <IdButton label={row.title || row.id} onClick={() => pickPlan(row.id)} />
              ),
              sort: (row) => row.title || row.id,
            },
            c.num('Card impressions', (row) => row.views),
            c.num('Exposed users', (row) => row.viewers),
            c.num('Detail views', (row) => row.detailViews),
            c.num('New followers', (row) => row.starts),
            c.num('Followers', (row) => row.users),
            c.num('Active', (row) => row.activeFollowers),
            c.num('Fully marked', (row) => row.completions),
            c.num('Marked items', (row) => row.completedItems),
            c.num('Verified solves', (row) => row.verifiedPlanProblems),
            {
              header: 'Average progress',
              cell: (row) => row.averageProgressPct.toFixed(1) + '%',
              sort: (row) => row.averageProgressPct,
              numeric: true,
            },
            c.num('Inactive 30d', (row) => row.abandonedFollowers),
            c.num('Returning runners', (row) => row.returningFollowers),
            c.num('Run starts', (row) => row.runStarts),
            c.num('Run finishes', (row) => row.runFinishes),
          ]}
          detail={{
            title: (row: PlanRow) => row.title || row.id,
            subtitle: () => 'Learning template',
            icon: ListChecksIcon,
            badges: (row: PlanRow) => (
              <span className={consoleChrome.badge}>
                {row.averageProgressPct.toFixed(0)}% avg progress
              </span>
            ),
            fields: (row: PlanRow) => [
              { label: 'Template id', value: <code className="font-mono">{row.id}</code> },
              { label: 'Items marked this period', value: row.itemCompletionsInPeriod },
              { label: 'Detail views per impression', value: pct(row.detailViews, row.views) },
              { label: 'Followers active', value: pct(row.activeFollowers, row.users) },
              { label: 'Runs finished', value: pct(row.runFinishes, row.runStarts) },
            ],
            actions: (row: PlanRow) => (
              <FilterButton label="Filter to this plan" onClick={() => pickPlan(row.id)} />
            ),
          }}
        />
      </Section>
    </div>
  );
}

export function SessionPanel({
  title,
  metrics,
  note,
}: {
  title: string;
  metrics: EngagementReport['collaboration'];
  note: string;
}) {
  return (
    <Section title={title} info={{ summary: note }}>
      <MetricGrid>
        <Metric label="Created sessions" value={metrics.created} icon={PlayIcon} />
        <Metric
          label="Ended sessions"
          value={metrics.ended}
          icon={CheckCircle2Icon}
          tone="good"
          ring={{ value: metrics.ended, max: metrics.created, label: 'Of created' }}
        />
        <Metric
          label="Sessions joined"
          value={metrics.sessionsJoined}
          icon={LogInIcon}
          tone="info"
        />
        <Metric label="Unique participants" value={metrics.uniqueParticipants} icon={UsersIcon} />
        <Metric
          label="Sessions with two or more joined"
          value={metrics.sessionsWithTwoOrMore}
          icon={UsersIcon}
          tone="good"
          ring={{
            value: metrics.sessionsWithTwoOrMore,
            max: metrics.sessionsJoined,
            label: 'Of joined',
          }}
        />
        <Metric
          label="Repeat participants"
          value={metrics.repeatParticipants}
          icon={RepeatIcon}
          tone="info"
          detail="Joined more than one session in the period"
        />
        <Metric
          label="Average ended duration"
          value={metrics.averageEndedMinutes.toFixed(1) + ' min'}
          icon={TimerIcon}
          tone="neutral"
          detail="From creation to ending"
        />
      </MetricGrid>
    </Section>
  );
}
