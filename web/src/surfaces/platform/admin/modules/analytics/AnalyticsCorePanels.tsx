import { useMemo, useState } from 'react';
import {
  ActivityIcon,
  AlertTriangleIcon,
  BadgeCheckIcon,
  BarChart3Icon,
  CheckCircle2Icon,
  CircleDashedIcon,
  DoorOpenIcon,
  ExternalLinkIcon,
  EyeIcon,
  FilterIcon,
  GaugeIcon,
  HourglassIcon,
  ListChecksIcon,
  LogInIcon,
  MousePointerClickIcon,
  PlayIcon,
  RepeatIcon,
  SparklesIcon,
  TargetIcon,
  TimerIcon,
  UserCheckIcon,
  UserMinusIcon,
  UserPlusIcon,
  UsersIcon,
  XCircleIcon,
} from 'lucide-react';
import { pagePath } from '@/lib/navigation/appRoute';
import { cn } from '@admin/lib/cn';
import { consoleChrome } from '@admin/shell/console';
import { AdminDetailSection, type AdminDetailField } from '@admin/shell/detail/AdminDetailHost';
import { btnCls, inputCls } from '@admin/shell/forms/adminFormUi';
import { TrendLine } from '@admin/shell/StatCard';
import {
  DailySeries,
  Metric,
  MetricGrid,
  num,
  pct,
  rankEngagementRooms,
  ReportTable,
  ROOM_SECTION_INFO,
  Section,
  txt,
  type RoomRankMetric,
} from './analyticsUi';
import { type EngagementReport } from './engagementApi';

export const FEATURE_NAMES = [
  ['Memory rooms', 'room_opened'],
  ['Animations', 'animation_started'],
  ['Dojo', 'dojo_started'],
  ['Similarity', 'similarity_opened'],
  ['Code explanations', 'explanation_requested'],
  ['3D rooms', 'room_3d_activated'],
  ['Collaboration', 'collaboration_started'],
  ['Interviews', 'interview_started'],
  ['Scheduling', 'schedule_viewed'],
  ['Library', 'library_viewed'],
  ['Big O', 'big_o_viewed'],
  ['Memory alphabets', 'alphabet_viewed'],
] as const;

export function feature(rows: EngagementReport['features'], name: string, action = '') {
  const found = rows.find((row) => row.name === name && row.action === (action || '*'));
  return {
    uses: found?.uses ?? 0,
    users: found?.users ?? 0,
    eligibleUsers: found?.eligibleUsers ?? 0,
    eligibleAdopters: found?.eligibleAdopters ?? 0,
  };
}

/** The server's definition of a metric, or the console's own wording when it sends none. */
export function definition(report: EngagementReport, key: string, fallback: string): string {
  return report.definitions?.[key] || fallback;
}

/** `room_3d_activated` → `room 3d activated`. */
export function words(name: string): string {
  return name.replaceAll('_', ' ');
}

export function ratio(value: number, total: number): string {
  return total > 0 ? (value / total).toFixed(1) : '—';
}

function problemHref(id: string): string {
  return `${pagePath('workspace')}?item=${encodeURIComponent(id)}&focus=problem`;
}

/** "Filter the whole report to this" — the sidebar's main action on a content row. */
export function FilterButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button tabIndex={0} type="button" className={btnCls} onClick={onClick}>
      <FilterIcon className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </button>
  );
}

export function IdButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      tabIndex={0}
      type="button"
      className="text-left text-accent hover:underline"
      onClick={onClick}
    >
      {label}
    </button>
  );
}

type ProblemRow = EngagementReport['problems'][number];

function problemFields(row: ProblemRow): AdminDetailField[] {
  return [
    { label: 'Opens per visitor', value: ratio(row.opens, row.uniqueVisitors) },
    { label: 'Reported failure share', value: pct(row.failedAttempts, row.attempts) },
    { label: 'Reported pass share', value: pct(row.reportedPasses, row.attempts) },
    { label: 'Openers who solved', value: pct(row.completedOpeners, row.uniqueVisitors) },
    {
      label: 'No coding within 7 days',
      value:
        row.maturedOpeners > 0
          ? `${row.abandonedOpeners} of ${row.maturedOpeners} matured openers (${pct(row.abandonedOpeners, row.maturedOpeners)})`
          : 'No opener has had seven days yet',
    },
  ];
}

function problemActions(row: ProblemRow, pickProblem: (id: string) => void) {
  return (
    <>
      <FilterButton label="Filter to this problem" onClick={() => pickProblem(row.id)} />
      <a href={problemHref(row.id)} target="_blank" rel="noreferrer" className={btnCls}>
        <ExternalLinkIcon className="h-3.5 w-3.5" aria-hidden="true" />
        Open problem
      </a>
    </>
  );
}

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

export function CodingPanel({
  report,
  pickProblem,
}: {
  report: EngagementReport;
  pickProblem: (id: string) => void;
}) {
  const openerPairs = report.problems.reduce((sum, row) => sum + row.uniqueVisitors, 0);
  const completedOpeners = report.problems.reduce((sum, row) => sum + row.completedOpeners, 0);
  const coding = report.coding;
  const challenging = [...report.problems]
    .filter((row) => row.attempts >= 3)
    .sort(
      (a, b) =>
        b.failedAttempts / b.attempts - a.failedAttempts / a.attempts ||
        b.failedAttempts - a.failedAttempts,
    )
    .slice(0, 10);
  const problemDetail = {
    title: (row: ProblemRow) => row.id,
    subtitle: () => 'Coding problem',
    icon: BarChart3Icon,
    badges: (row: ProblemRow) => (
      <span className={consoleChrome.badge}>{row.verifiedSolves} verified</span>
    ),
    fields: problemFields,
    actions: (row: ProblemRow) => problemActions(row, pickProblem),
  };
  return (
    <div className="space-y-5">
      <MetricGrid>
        <Metric
          label="Run button uses"
          value={feature(report.features, 'editor_action', 'run').uses}
          icon={MousePointerClickIcon}
          detail="Consented client events; a click may be refused before execution"
        />
        <Metric
          label="Observed code executions"
          value={coding.executions}
          icon={PlayIcon}
          detail={`${coding.executionsPerActiveUser.toFixed(1)} per active learner · ${coding.uniqueRunners.toLocaleString()} learners ran code`}
        />
        <Metric
          label="Observed accepted runs"
          value={coding.successfulExecutions}
          icon={CheckCircle2Icon}
          tone="good"
          ring={{ value: coding.successfulExecutions, max: coding.executions, label: 'Accepted' }}
          detail="Client-observed output matches; not a verified solve"
        />
        <Metric
          label="Observed failed runs"
          value={coding.failedExecutions}
          icon={XCircleIcon}
          tone="warn"
          ring={{ value: coding.failedExecutions, max: coding.executions, label: 'Failed' }}
        />
        <Metric
          label="Runner errors"
          value={coding.runnerErrors}
          icon={AlertTriangleIcon}
          tone="bad"
          detail="Infrastructure or runner failure"
        />
        <Metric
          label="Ungraded executions"
          value={coding.ungradedExecutions}
          icon={CircleDashedIcon}
          tone="neutral"
          detail="No accepted or rejected verdict"
        />
        <Metric
          label="Learner-reported graded submissions"
          value={report.problems.reduce((sum, row) => sum + row.attempts, 0)}
          icon={ListChecksIcon}
          info={{
            summary: definition(
              report,
              'attempts',
              'Learner-reported graded submissions; only verified solves come from judge challenges.',
            ),
          }}
        />
        <Metric
          label="Verified problem solves"
          value={report.problems.reduce((sum, row) => sum + row.verifiedSolves, 0)}
          icon={BadgeCheckIcon}
          tone="good"
          detail="Distinct learners per problem with consumed judge evidence"
        />
        <Metric
          label="Opened problem completion"
          value={openerPairs > 0 ? ((completedOpeners / openerPairs) * 100).toFixed(1) + '%' : '—'}
          icon={TargetIcon}
          tone="info"
          ring={{ value: completedOpeners, max: openerPairs, label: 'Completed' }}
          detail="Openers with a later verified solve in this period"
        />
        <Metric
          label="Reported submissions before first solve"
          value={coding.averageReportedAttemptsBeforeFirstSolve.toFixed(1)}
          icon={HourglassIcon}
          tone="neutral"
          detail="Average among verified learner-problem solves in this period"
        />
        <Metric
          label="Repeated failures without observed success"
          value={coding.repeatWithoutProgressUsers}
          icon={RepeatIcon}
          tone="warn"
          detail="Learners with at least three failed observed runs on one problem"
        />
      </MetricGrid>
      <Section
        title="Coding problems"
        info={{
          summary:
            'Every problem with consented activity in the period: opens, visitors, reported submissions and verified solves.',
          points: [
            'Click a problem id to filter the whole report to it; click the row for its rates.',
          ],
          note: 'Submission verdicts come from learner-synced history; only verified solves use server-consumed judge challenges. No coding in 7 days means no observed run, submission or solve after a consented open — a signal, not confirmed abandonment.',
        }}
      >
        <ReportTable
          label="Coding problems"
          rows={report.problems}
          rowKey={(row) => row.id}
          minWidth="56rem"
          columns={(c) => [
            {
              header: 'Problem',
              cell: (row) => <IdButton label={row.id} onClick={() => pickProblem(row.id)} />,
              sort: (row) => row.id,
            },
            c.num('Opens', (row) => row.opens),
            c.num('Visitors', (row) => row.uniqueVisitors),
            c.num('Reported submissions', (row) => row.attempts),
            c.num('Reported failures', (row) => row.failedAttempts),
            c.num('Reported passes', (row) => row.reportedPasses),
            c.num('Verified solves', (row) => row.verifiedSolves),
            c.num('Revisit users', (row) => row.revisitUsers),
            c.num('Completed openers', (row) => row.completedOpeners),
            {
              header: 'No coding in 7 days',
              cell: (row) =>
                row.maturedOpeners > 0 ? `${row.abandonedOpeners} / ${row.maturedOpeners}` : '—',
              sort: (row) =>
                row.maturedOpeners > 0 ? row.abandonedOpeners / row.maturedOpeners : null,
              numeric: true,
            },
          ]}
          detail={problemDetail}
        />
      </Section>
      <Section
        title="Problems with the highest reported failure share"
        info={{
          summary:
            'The ten problems with at least three reported submissions whose submissions fail most often.',
        }}
      >
        <ReportTable
          label="Problems with the highest reported failure share"
          rows={challenging}
          rowKey={(row) => row.id}
          columns={(c) => [
            c.txt('Problem', (row) => row.id),
            c.num('Reported failures', (row) => row.failedAttempts),
            c.num('Reported submissions', (row) => row.attempts),
            {
              header: 'Failure share',
              cell: (row) => ((row.failedAttempts / row.attempts) * 100).toFixed(1) + '%',
              sort: (row) => row.failedAttempts / row.attempts,
              numeric: true,
            },
          ]}
          detail={problemDetail}
        />
      </Section>
    </div>
  );
}

type RoomRow = EngagementReport['rooms'][number];

export function RoomsPanel({
  report,
  pickRoom,
}: {
  report: EngagementReport;
  pickRoom: (id: string) => void;
}) {
  const [rankBy, setRankBy] = useState<RoomRankMetric>('uniqueVisitors');
  const { popular, least } = useMemo(
    () => rankEngagementRooms(report.rooms, rankBy),
    [report.rooms, rankBy],
  );
  const columns = useMemo(
    () => [
      {
        header: 'Problem room',
        cell: (row: RoomRow) => <IdButton label={row.id} onClick={() => pickRoom(row.id)} />,
        sort: (row: RoomRow) => row.id,
      },
      txt('Scene', (row: RoomRow) => row.sceneId),
      num('Unique visitors', (row: RoomRow) => row.uniqueVisitors),
      num('Visits', (row: RoomRow) => row.visits),
      num('Repeat visits', (row: RoomRow) => row.repeatVisits),
      num('Interactions', (row: RoomRow) => row.interactions),
      num('Learners who then coded', (row: RoomRow) => row.codingAfterRoomUsers),
      num('Later verified solves', (row: RoomRow) => row.verifiedSolvesAfterRoom),
    ],
    [pickRoom],
  );
  const detail = useMemo(
    () => ({
      title: (row: RoomRow) => row.id,
      subtitle: (row: RoomRow) => (row.sceneId ? `Scene ${row.sceneId}` : 'Memory room'),
      icon: DoorOpenIcon,
      fields: (row: RoomRow) => [
        { label: 'Visits per visitor', value: ratio(row.visits, row.uniqueVisitors) },
        { label: 'Interactions per visit', value: ratio(row.interactions, row.visits) },
        {
          label: 'Visitors who then coded',
          value: pct(row.codingAfterRoomUsers, row.uniqueVisitors),
        },
        {
          label: 'Visitors who then solved',
          value: pct(row.verifiedSolvesAfterRoom, row.uniqueVisitors),
        },
      ],
      actions: (row: RoomRow) => (
        <FilterButton label="Filter to this problem" onClick={() => pickRoom(row.id)} />
      ),
    }),
    [pickRoom],
  );
  return (
    <div className="space-y-5">
      <label className="flex items-center gap-2 text-xs text-ink3">
        Rank rooms by
        <select
          aria-label="Rank rooms by"
          value={rankBy}
          onChange={(event) => setRankBy(event.target.value as typeof rankBy)}
          className={cn(inputCls, 'w-auto')}
        >
          <option value="uniqueVisitors">Unique visitors</option>
          <option value="visits">Visits</option>
          <option value="repeatVisits">Repeat visits</option>
          <option value="interactions">Interactions</option>
          <option value="verifiedSolvesAfterRoom">Later verified solves</option>
        </select>
      </label>
      <Section title="Highest-ranked memory rooms" info={ROOM_SECTION_INFO}>
        <ReportTable
          label="Highest-ranked memory rooms"
          rows={popular}
          rowKey={(row) => row.id}
          minWidth="48rem"
          columns={columns}
          detail={detail}
        />
      </Section>
      <Section title="Least visited published memory rooms" info={ROOM_SECTION_INFO}>
        <ReportTable
          label="Least visited published memory rooms"
          rows={least}
          rowKey={(row) => row.id}
          minWidth="48rem"
          columns={columns}
          detail={detail}
        />
      </Section>
    </div>
  );
}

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
