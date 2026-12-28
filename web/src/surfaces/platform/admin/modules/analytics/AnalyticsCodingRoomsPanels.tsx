import { useMemo, useState } from 'react';
import {
  AlertTriangleIcon,
  BadgeCheckIcon,
  BarChart3Icon,
  CheckCircle2Icon,
  CircleDashedIcon,
  DoorOpenIcon,
  HourglassIcon,
  ListChecksIcon,
  MousePointerClickIcon,
  PlayIcon,
  RepeatIcon,
  TargetIcon,
  XCircleIcon,
} from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { consoleChrome } from '@admin/shell/console';
import { type AdminDetailField } from '@admin/shell/detail/AdminDetailHost';
import { inputCls } from '@admin/shell/forms/adminFormUi';
import {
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
import {
  definition,
  feature,
  FilterButton,
  IdButton,
  OpenProblemLink,
  ratio,
} from './analyticsCoreHelpers';
import { type EngagementReport } from './engagementApi';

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
      <OpenProblemLink id={row.id} />
    </>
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
