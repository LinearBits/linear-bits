import {
  ActivityIcon,
  BadgeCheckIcon,
  DoorOpenIcon,
  GaugeIcon,
  LogInIcon,
  MousePointerClickIcon,
  PlayIcon,
  RepeatIcon,
  SparklesIcon,
  TimerIcon,
  UserCheckIcon,
  UserMinusIcon,
  UserPlusIcon,
  UsersIcon,
} from 'lucide-react';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { TrendLine } from '@admin/shell/StatCard';
import { DailySeries, Metric, MetricGrid, pct, ReportTable, Section } from './analyticsUi';
import { definition, ratio, words } from './analyticsCoreHelpers';
import { type EngagementReport } from './engagementApi';

export function OverviewPanel({ report }: { report: EngagementReport }) {
  const summary = report.overview;
  const trends = report.trends;
  const daily = report.daily;
  return (
    <div className="space-y-5">
      <MetricGrid>
        <Metric
          label="Registered users"
          value={summary.registeredUsers}
          icon={UsersIcon}
          detail="Non-test accounts by the period end"
        />
        <Metric
          label="Active users"
          value={summary.activeUsers}
          icon={ActivityIcon}
          compare={[summary.activeUsers, summary.previousActiveUsers]}
          trend={daily.map((day) => day.activeUsers)}
          detail={`${summary.consentedActiveUsers.toLocaleString()} with analytics consent`}
          info={{
            summary: definition(
              report,
              'activeUsers',
              'Signed-in learners with consented engagement or server-recorded learning activity.',
            ),
          }}
        />
        <Metric
          label="New registrations"
          value={summary.newUsers}
          icon={UserPlusIcon}
          tone="good"
          compare={[summary.newUsers, summary.previousNewUsers]}
          trend={daily.map((day) => day.newUsers)}
        />
        <Metric
          label="Returning users"
          value={summary.returningUsers}
          icon={RepeatIcon}
          tone="info"
          ring={{ value: summary.returningUsers, max: summary.activeUsers, label: 'Of active' }}
        />
        <Metric
          label="DAU / WAU / MAU"
          value={summary.dau + ' / ' + summary.wau + ' / ' + summary.mau}
          icon={GaugeIcon}
          ring={{ value: summary.dau, max: summary.mau, label: 'Stickiness, DAU ÷ MAU' }}
          detail="Ring: stickiness (DAU ÷ MAU)"
        />
        <Metric
          label="Observed sessions"
          value={summary.sessions}
          icon={MousePointerClickIcon}
          tone="neutral"
          info={{
            summary: definition(
              report,
              'sessions',
              'Distinct signed-in browser sessions with consented engagement events.',
            ),
          }}
        />
        <Metric
          label="Observed session minutes"
          value={summary.observedSessionMinutes.toFixed(1)}
          icon={TimerIcon}
          tone="neutral"
          detail="First to last event; not time on page"
        />
        <Metric
          label="Observed logins"
          value={summary.logins}
          icon={LogInIcon}
          tone="neutral"
          detail="Signed-in consented events"
        />
        <Metric
          label="Code executions"
          value={trends.codeRuns}
          icon={PlayIcon}
          compare={[trends.codeRuns, trends.previousCodeRuns]}
        />
        <Metric
          label="Verified solves"
          value={trends.verifiedSolves}
          icon={BadgeCheckIcon}
          tone="good"
          compare={[trends.verifiedSolves, trends.previousVerifiedSolves]}
          trend={daily.map((day) => day.verifiedSolves)}
        />
        <Metric
          label="Memory room visits"
          value={trends.roomVisits}
          icon={DoorOpenIcon}
          tone="info"
          compare={[trends.roomVisits, trends.previousRoomVisits]}
        />
        <Metric
          label="Learning feature activations"
          value={trends.featureActivations}
          icon={SparklesIcon}
          tone="info"
          compare={[trends.featureActivations, trends.previousActivations]}
        />
      </MetricGrid>
      <DailySeries days={daily} />
      <Section
        title="Activity by action"
        info={{
          summary: 'The 30 most used consented engagement actions in the period.',
          points: ['Sort by any column; click an action for its uses per learner and session.'],
        }}
      >
        <ReportTable
          label="Activity by action"
          rows={report.events.slice(0, 30)}
          rowKey={(row) => `${row.name}|${row.feature}|${row.action}|${row.outcome}`}
          columns={(c) => [
            c.txt('Action', (row) => words(row.name)),
            c.txt('Feature', (row) => row.feature),
            c.txt('Outcome', (row) => row.outcome),
            c.num('Uses', (row) => row.uses),
            c.num('Users', (row) => row.users),
            c.num('Sessions', (row) => row.sessions),
          ]}
          detail={{
            title: (row) => words(row.name),
            subtitle: () => 'Activity by action',
            icon: ActivityIcon,
            fields: (row) => [
              { label: 'Event name', value: <code className="font-mono">{row.name}</code> },
              { label: 'Action', value: row.action },
              { label: 'Uses per learner', value: ratio(row.uses, row.users) },
              { label: 'Uses per session', value: ratio(row.uses, row.sessions) },
            ],
          }}
        />
      </Section>
    </div>
  );
}

type CohortRow = EngagementReport['cohorts'][number];

function CohortDetail({ row }: { row: CohortRow }) {
  const share = (value: number | null) =>
    value === null ? 'Pending' : `${value.toLocaleString()} (${pct(value, row.users)})`;
  const curve = [row.users, row.week1, row.week2, row.week3].filter(
    (value): value is number => value !== null,
  );
  return (
    <>
      <AdminDetailSection
        title="First seven days"
        fields={[
          { label: 'Accounts', value: row.users.toLocaleString() },
          { label: 'Ran code', value: share(row.firstRun7d) },
          { label: 'Verified solve', value: share(row.firstSolve7d) },
        ]}
      />
      <AdminDetailSection
        title="Came back"
        fields={[
          { label: 'Week 1', value: share(row.week1) },
          { label: 'Week 2', value: share(row.week2) },
          { label: 'Week 3', value: share(row.week3) },
        ]}
      >
        {curve.length > 1 ? (
          <div className="mt-2 rounded-lg border border-edge p-2">
            <TrendLine data={curve} className="h-14 w-full" label="Cohort return curve" />
            <p className="mt-1 text-[10px] text-ink3">Signup, then weeks 1–3</p>
          </div>
        ) : null}
      </AdminDetailSection>
    </>
  );
}

export function UsersPanel({ report }: { report: EngagementReport }) {
  const summary = report.overview;
  const retention =
    summary.previousActiveUsers > 0
      ? ((summary.retainedUsers / summary.previousActiveUsers) * 100).toFixed(1) + '%'
      : '—';
  const pending = (value: number | null) => (value === null ? 'Pending' : value.toLocaleString());
  return (
    <div className="space-y-5">
      <MetricGrid>
        <Metric
          label="Period-to-period retention"
          value={retention}
          icon={UserCheckIcon}
          tone="good"
          ring={{
            value: summary.retainedUsers,
            max: summary.previousActiveUsers,
            label: 'Retained',
          }}
          detail={`${summary.retainedUsers} of ${summary.previousActiveUsers} previously active learners returned`}
          info={{
            summary: definition(
              report,
              'retention',
              'The preceding period has the same length, immediately before the selected one.',
            ),
          }}
        />
        <Metric
          label="Inactive for 30 days"
          value={summary.inactiveUsers30d}
          icon={UserMinusIcon}
          tone="warn"
          detail="Accounts at least 30 days old with no measured activity in the last 30 days"
        />
        <Metric
          label="Repeated coding practice"
          value={summary.consistentPracticeUsers}
          icon={RepeatIcon}
          detail="Code runs on at least two distinct UTC days in this period"
        />
        <Metric
          label="New learners who returned"
          value={summary.signupReturners}
          icon={UserPlusIcon}
          tone="good"
          ring={{ value: summary.signupReturners, max: summary.newUsers, label: 'Of new' }}
          detail="Activity at least 24 hours after signup, observed by the period end"
        />
        <Metric
          label="Sessions per consented user"
          value={summary.sessionsPerConsentedUser.toFixed(1)}
          icon={MousePointerClickIcon}
          tone="neutral"
        />
        <Metric
          label="Logins per consented user"
          value={summary.loginsPerConsentedUser.toFixed(1)}
          icon={LogInIcon}
          tone="neutral"
        />
      </MetricGrid>
      <Section
        title="Weekly signup cohorts"
        info={{
          summary:
            'Accounts grouped by their signup week, and how many ran code, earned a verified solve, and came back in each of the next three weeks.',
          points: ['Click a cohort for its rates and return curve.'],
          note: 'A cohort reads Pending until its window has fully passed.',
        }}
      >
        <ReportTable
          label="Weekly signup cohorts"
          rows={report.cohorts}
          rowKey={(row) => row.week}
          columns={(c) => [
            c.txt('Signup week (UTC)', (row) => row.week),
            c.num('Accounts', (row) => row.users),
            {
              header: 'Ran code within 7d',
              cell: (row) => pending(row.firstRun7d),
              sort: (row) => row.firstRun7d,
              numeric: true,
            },
            {
              header: 'Verified solve within 7d',
              cell: (row) => pending(row.firstSolve7d),
              sort: (row) => row.firstSolve7d,
              numeric: true,
            },
            {
              header: 'Week 1 returned',
              cell: (row) => pending(row.week1),
              sort: (row) => row.week1,
              numeric: true,
            },
            {
              header: 'Week 2 returned',
              cell: (row) => pending(row.week2),
              sort: (row) => row.week2,
              numeric: true,
            },
            {
              header: 'Week 3 returned',
              cell: (row) => pending(row.week3),
              sort: (row) => row.week3,
              numeric: true,
            },
          ]}
          detail={{
            title: (row) => `Week of ${row.week}`,
            subtitle: (row) => `${row.users.toLocaleString()} signups`,
            icon: UsersIcon,
            render: (row) => <CohortDetail row={row} />,
          }}
        />
      </Section>
    </div>
  );
}
