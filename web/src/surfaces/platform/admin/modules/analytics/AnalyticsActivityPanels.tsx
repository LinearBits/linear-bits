import {
  CalendarCheckIcon,
  CalendarClockIcon,
  CalendarRangeIcon,
  CalendarXIcon,
  EyeIcon,
  RepeatIcon,
  RouteIcon,
  ShapesIcon,
  SparklesIcon,
  TargetIcon,
  UserMinusIcon,
} from 'lucide-react';
import {
  ActiveFilter,
  Metric,
  MetricGrid,
  num,
  pct,
  ReportTable,
  Section,
  ShareBar,
  txt,
} from './analyticsUi';
import { type EngagementReport } from './engagementApi';
import {
  FEATURE_NAMES,
  feature,
  definition,
  words,
  ratio,
  FilterButton,
  IdButton,
} from './AnalyticsCorePanels';

export function SchedulingPanel({ report }: { report: EngagementReport }) {
  const scheduling = report.scheduling;
  return (
    <Section
      title="Booking links"
      info={{
        summary:
          'Scheduling here means personal availability and booking links. Statuses are current snapshots, so older custom periods can change when a booking is updated.',
        note: 'Returning bookers count linked accounts with an earlier booking; guest email addresses are excluded. The application has no saved study-schedule completion record to report.',
      }}
    >
      <MetricGrid>
        <Metric
          label="Scheduling views"
          value={feature(report.features, 'schedule_viewed').uses}
          icon={EyeIcon}
          detail="Consented booking-page visits"
        />
        <Metric
          label="Bookings created"
          value={scheduling.bookingsCreated}
          icon={CalendarClockIcon}
          detail="Server-recorded reservations"
        />
        <Metric
          label="Bookings completed"
          value={scheduling.bookingsCompleted}
          icon={CalendarCheckIcon}
          tone="good"
          detail="Completed bookings whose end time falls in the period"
        />
        <Metric
          label="Due booking completion"
          value={
            scheduling.bookingsDue > 0
              ? ((scheduling.bookingsCompleted / scheduling.bookingsDue) * 100).toFixed(1) + '%'
              : '—'
          }
          icon={TargetIcon}
          tone="good"
          ring={{
            value: scheduling.bookingsCompleted,
            max: scheduling.bookingsDue,
            label: 'Completed',
          }}
          detail="Completed among noncanceled bookings ended by now in the period"
        />
        <Metric
          label="Upcoming confirmed"
          value={scheduling.upcomingConfirmed}
          icon={CalendarRangeIcon}
          tone="info"
          detail="Current status for bookings created by the period end"
        />
        <Metric
          label="Canceled bookings"
          value={scheduling.bookingsCanceled}
          icon={CalendarXIcon}
          tone="warn"
          detail="Currently canceled and updated in the period"
        />
        <Metric
          label="No-shows"
          value={scheduling.noShows}
          icon={UserMinusIcon}
          tone="bad"
          detail="Ended in the period"
        />
        <Metric
          label="Returning known bookers"
          value={scheduling.returningKnownBookers}
          icon={RepeatIcon}
          ring={{
            value: scheduling.returningKnownBookers,
            max: scheduling.uniqueKnownBookers,
            label: 'Returning',
          }}
          detail={`${scheduling.uniqueKnownBookers} known bookers created a booking in the period`}
        />
      </MetricGrid>
    </Section>
  );
}

type ResourceRow = EngagementReport['featureResources'][number];

function resourceKind(row: ResourceRow): string {
  return row.context || row.action || words(row.name);
}

const RESOURCE_DETAIL = {
  title: (row: ResourceRow) => row.contentId || resourceKind(row),
  subtitle: (row: ResourceRow) => `${words(row.name)} · ${resourceKind(row)}`,
  icon: ShapesIcon,
  fields: (row: ResourceRow) => [
    { label: 'Uses per visitor', value: ratio(row.uses, row.users) },
    { label: 'Visitors who opened a problem', value: pct(row.laterProblemUsers, row.users) },
    { label: 'Visitors who ran code', value: pct(row.laterRunUsers, row.users) },
  ],
};

function resourceColumns(kind: string, resource: string, opens: string) {
  return [
    txt(kind, resourceKind),
    txt(resource, (row: ResourceRow) => row.contentId),
    num('Visitors', (row: ResourceRow) => row.users),
    num(opens, (row: ResourceRow) => row.uses),
    num('Later problem users', (row: ResourceRow) => row.laterProblemUsers),
    num('Later run users', (row: ResourceRow) => row.laterRunUsers),
  ];
}

export function ContentPanel({
  report,
  pickPattern,
}: {
  report: EngagementReport;
  pickPattern: (id: string) => void;
}) {
  const rows = (names: string[]) =>
    report.featureResources.filter((row) => names.includes(row.name));
  const resourceKey = (row: ResourceRow) =>
    `${row.name}|${row.context}|${row.action}|${row.contentId}`;
  const followUp = {
    summary: 'Consented interactions with each resource.',
    note: 'Later problem and run users acted in the same session within one hour; these associations do not prove that the resource caused the action.',
  };
  return (
    <div className="space-y-5">
      <Section title="Library tracks, categories, and lessons" info={followUp}>
        <ReportTable
          label="Library tracks, categories, and lessons"
          rows={rows(['library_viewed'])}
          rowKey={resourceKey}
          columns={resourceColumns('Kind', 'Resource', 'Opens')}
          detail={RESOURCE_DETAIL}
        />
      </Section>
      <Section title="Big O and complexity" info={followUp}>
        <ReportTable
          label="Big O and complexity"
          rows={rows(['big_o_viewed', 'room_3d_activated']).filter((row) => {
            const kind = resourceKind(row);
            return kind === 'big-o-city' || kind === 'big o viewed' || kind === 'open';
          })}
          rowKey={resourceKey}
          columns={resourceColumns('Kind', 'Resource', 'Opens')}
          detail={RESOURCE_DETAIL}
        />
      </Section>
      <Section title="Memory alphabet tools" info={followUp}>
        <ReportTable
          label="Memory alphabet tools"
          rows={rows(['alphabet_viewed'])}
          rowKey={resourceKey}
          columns={resourceColumns('Kind', 'Tool', 'Opens')}
          detail={RESOURCE_DETAIL}
        />
      </Section>
      <Section title="3D rooms by world" info={followUp}>
        <ReportTable
          label="3D rooms by world"
          rows={rows(['room_3d_activated'])}
          rowKey={resourceKey}
          columns={resourceColumns('World', 'Room', 'Activations')}
          detail={RESOURCE_DETAIL}
        />
      </Section>
      <Section
        title="Problem patterns"
        info={{
          summary: 'Learners, problem opens and coding attempts per pattern.',
          note: 'Uses the problem catalog when a consented event has no explicit pattern, so older problem opens still count.',
        }}
      >
        <ReportTable
          label="Problem patterns"
          rows={report.patterns}
          rowKey={(row) => row.id}
          columns={(c) => [
            {
              header: 'Pattern',
              cell: (row) => <IdButton label={row.id} onClick={() => pickPattern(row.id)} />,
              sort: (row) => row.id,
            },
            c.num('Visitors', (row) => row.users),
            c.num('Problem opens', (row) => row.opens),
            c.num('Coding attempts', (row) => row.attempts),
          ]}
          detail={{
            title: (row) => row.id,
            subtitle: () => 'Problem pattern',
            icon: ShapesIcon,
            fields: (row) => [
              { label: 'Opens per visitor', value: ratio(row.opens, row.users) },
              { label: 'Attempts per open', value: ratio(row.attempts, row.opens) },
            ],
            actions: (row) => (
              <FilterButton label="Filter to this pattern" onClick={() => pickPattern(row.id)} />
            ),
          }}
        />
      </Section>
    </div>
  );
}

type FeatureRow = {
  label: string;
  name: string;
  users: number;
  uses: number;
  eligibleUsers: number;
  share: number | null;
  returning: number;
  completion: number | null;
  journey: EngagementReport['featureJourneys'][number] | undefined;
};

export function FeaturesPanel({
  report,
  selectedFeature,
  selectFeature,
  clearFeature,
}: {
  report: EngagementReport;
  selectedFeature: string;
  selectFeature: (label: string) => void;
  clearFeature: () => void;
}) {
  const allRows: FeatureRow[] = FEATURE_NAMES.map(([label, name]) => {
    const count = feature(report.features, name);
    const journey = report.featureJourneys.find((row) => row.name === name);
    const hasCompletion = name === 'animation_started' || name === 'dojo_started';
    return {
      label,
      name,
      users: count.users,
      uses: count.uses,
      eligibleUsers: count.eligibleUsers,
      share: count.eligibleUsers > 0 ? count.eligibleAdopters / count.eligibleUsers : null,
      returning: journey?.returningUsers ?? 0,
      completion:
        hasCompletion && journey && journey.contexts > 0
          ? journey.completedContexts / journey.contexts
          : null,
      journey,
    };
  });
  const visible = selectedFeature
    ? allRows.filter((row) => row.label === selectedFeature)
    : allRows;
  const selectedName = visible.length === 1 && selectedFeature ? visible[0]!.name : '';
  const inUse = allRows.filter((row) => row.users > 0).length;
  const top = [...allRows].sort((a, b) => b.users - a.users || b.uses - a.uses)[0];
  const editorControls = ['run', 'submit', 'reset']
    .map((action) => ({ action, ...feature(report.features, 'editor_action', action) }))
    .filter((row) => row.uses > 0);
  return (
    <div className="space-y-5">
      {selectedFeature && (
        <ActiveFilter
          label="Feature"
          value={selectedFeature}
          clearLabel="Show all features"
          onClear={clearFeature}
        />
      )}
      <MetricGrid className="xl:grid-cols-3">
        <Metric
          label="Learning feature activations"
          value={report.trends.featureActivations}
          icon={SparklesIcon}
          compare={[report.trends.featureActivations, report.trends.previousActivations]}
        />
        <Metric
          label="Features in use"
          value={`${inUse} of ${FEATURE_NAMES.length}`}
          icon={ShapesIcon}
          tone="info"
          ring={{ value: inUse, max: FEATURE_NAMES.length, label: 'In use' }}
          detail="Learning features with at least one learner this period"
        />
        <Metric
          label="Most adopted feature"
          value={top && top.users > 0 ? top.users : '—'}
          icon={TargetIcon}
          tone="good"
          detail={top && top.users > 0 ? `${top.label} · unique learners` : 'No feature use yet'}
        />
      </MetricGrid>
      <Section
        title="Learning feature use"
        info={{
          summary:
            'Unique learners and uses per learning feature, and the share of eligible active learners who adopted it.',
          points: ['Click a feature for its follow-up, or to focus this tab on it.'],
          note: definition(
            report,
            'featureShare',
            'Eligible active users had consented activity and a plan with access to the feature.',
          ),
        }}
      >
        <ReportTable
          label="Learning feature use"
          rows={visible}
          rowKey={(row) => row.name}
          minWidth="48rem"
          columns={(c) => [
            c.txt('Feature', (row) => row.label),
            c.num('Unique users', (row) => row.users),
            c.num('Total uses', (row) => row.uses),
            c.num('Eligible active users', (row) => row.eligibleUsers),
            {
              header: 'Share of eligible active users',
              cell: (row) => (row.share === null ? '—' : Math.round(row.share * 100) + '%'),
              sort: (row) => row.share,
              numeric: true,
            },
            c.num('Returning users', (row) => row.returning),
            {
              header: 'Completion rate',
              cell: (row) =>
                row.completion === null ? '—' : (row.completion * 100).toFixed(1) + '%',
              sort: (row) => row.completion,
              numeric: true,
            },
          ]}
          detail={{
            title: (row) => row.label,
            subtitle: () => 'Learning feature',
            icon: ShapesIcon,
            fields: (row) => [
              { label: 'Event', value: <code className="font-mono">{row.name}</code> },
              { label: 'Use contexts', value: row.journey?.contexts ?? 0 },
              { label: 'Problem-linked contexts', value: row.journey?.problemLinked ?? 0 },
              { label: 'Later coding attempts', value: row.journey?.laterAttempts ?? 0 },
              {
                label: 'Later verified solves',
                value: row.journey?.problemLinked ? row.journey.laterVerifiedSolves : '—',
              },
            ],
            actions: (row) =>
              selectedFeature === row.label ? null : (
                <FilterButton
                  label="Focus on this feature"
                  onClick={() => selectFeature(row.label)}
                />
              ),
          }}
        />
      </Section>
      <Section
        title="Learning feature follow-up"
        info={{
          summary:
            'What learners did after using a feature: coding attempts and verified solves on the same problem.',
          note: 'A context is one learner, session, feature and content combination. Follow-up coding uses the same problem within seven days, or the same session within one hour when no problem ID exists. Solves require a matching problem and verified judge evidence; these associations do not prove causation. Animation and Dojo completion matches a start in the same session before the period ends.',
        }}
      >
        <ReportTable
          label="Learning feature follow-up"
          rows={report.featureJourneys.filter((row) => !selectedName || row.name === selectedName)}
          rowKey={(row) => row.name}
          columns={(c) => [
            c.txt('Feature action', (row) => words(row.name)),
            c.num('Use contexts', (row) => row.contexts),
            c.num('Problem-linked contexts', (row) => row.problemLinked),
            c.num('Later coding attempts', (row) => row.laterAttempts),
            {
              header: 'Later verified solves',
              cell: (row) =>
                row.problemLinked > 0 ? row.laterVerifiedSolves.toLocaleString() : '—',
              sort: (row) => (row.problemLinked > 0 ? row.laterVerifiedSolves : null),
              numeric: true,
            },
          ]}
          detail={{
            title: (row) => words(row.name),
            subtitle: () => 'Feature follow-up',
            icon: RouteIcon,
            fields: (row) => [
              { label: 'Attempts per context', value: ratio(row.laterAttempts, row.contexts) },
              { label: 'Completed contexts', value: row.completedContexts },
              { label: 'Returning users', value: row.returningUsers },
            ],
          }}
        />
      </Section>
      <Section
        title="Most used learning resources"
        info={{ summary: 'The 30 resources with the most uses across learning features.' }}
      >
        <ReportTable
          label="Most used learning resources"
          rows={report.featureResources
            .filter((row) => !selectedName || row.name === selectedName)
            .sort((a, b) => b.uses - a.uses)
            .slice(0, 30)}
          rowKey={(row) => `${row.name}|${row.context}|${row.action}|${row.contentId}`}
          columns={(c) => [
            c.txt('Feature action', (row) => words(row.name)),
            c.txt('Context', (row) => row.context || row.action),
            c.txt('Problem or resource', (row) => row.contentId),
            c.num('Uses', (row) => row.uses),
            c.num('Users', (row) => row.users),
          ]}
          detail={RESOURCE_DETAIL}
        />
      </Section>
      <Section title="Code editor controls">
        <ReportTable
          label="Code editor controls"
          rows={editorControls}
          rowKey={(row) => row.action}
          minWidth="24rem"
          columns={(c) => [
            c.txt('Control', (row) => row.action),
            c.num('Unique users', (row) => row.users),
            c.num('Uses', (row) => row.uses),
          ]}
          detail={false}
        />
      </Section>
    </div>
  );
}

export function JourneysPanel({ report }: { report: EngagementReport }) {
  const funnelTop = report.funnel[0]?.users ?? 0;
  return (
    <div className="space-y-5">
      <Section
        title="Sequential onboarding funnel"
        info={{
          summary:
            'The cohort begins with consented onboarding room views in this period, including guest profiles.',
          note: 'Steps follow the current two-screen room and finish flow; later app and coding actions must occur in order before the period ends. Partial cohorts remain incomplete.',
        }}
      >
        <ReportTable
          label="Sequential onboarding funnel"
          rows={report.funnel.map((row, index) => ({ ...row, index }))}
          rowKey={(row) => `${row.index}|${row.step}`}
          columns={(c) => [
            c.txt('Step', (row) => row.step),
            {
              header: 'Learners',
              cell: (row) => <ShareBar value={row.users} max={funnelTop} />,
              sort: (row) => row.users,
            },
            {
              header: 'From previous step',
              cell: (row) => {
                const previous = row.index > 0 ? report.funnel[row.index - 1]?.users : 0;
                return previous ? Math.round((row.users / previous) * 100) + '%' : '—';
              },
              numeric: true,
            },
          ]}
          detail={false}
        />
      </Section>
      <Section
        title="Common navigation paths"
        info={{ summary: 'Section-to-section moves within observed sessions.' }}
      >
        <ReportTable
          label="Common navigation paths"
          rows={report.navigation}
          rowKey={(row) => `${row.from}→${row.to}`}
          columns={(c) => [
            c.txt('From', (row) => row.from),
            c.txt('To', (row) => row.to),
            c.num('Users', (row) => row.users),
            c.num('Moves', (row) => row.moves),
          ]}
          detail={{
            title: (row) => `${row.from} → ${row.to}`,
            subtitle: () => 'Navigation move',
            icon: RouteIcon,
            fields: (row) => [{ label: 'Moves per learner', value: ratio(row.moves, row.users) }],
          }}
        />
      </Section>
      <Section
        title="Section discovery and follow-up"
        info={{
          summary: 'Who found each section, where sessions started and ended, and who coded next.',
          note: 'First observed means no earlier retained view of this section; event retention limits the history. Last observed is the final screen in an observed session and may include normal exits. Coding follow-up requires a run or submission in the same session within one hour.',
        }}
      >
        <ReportTable
          label="Section discovery and follow-up"
          rows={report.sections}
          rowKey={(row) => row.id}
          minWidth="44rem"
          columns={(c) => [
            c.txt('Section', (row) => row.id),
            c.num('Visitors', (row) => row.visitors),
            c.num('Views', (row) => row.views),
            c.num('Session entrances', (row) => row.entrances),
            c.num('First observed visitors', (row) => row.firstObserved),
            c.num('Last observed', (row) => row.lastObserved),
            c.num('Coded within 1h', (row) => row.codingAfter),
          ]}
          detail={{
            title: (row) => row.id,
            subtitle: () => 'App section',
            icon: RouteIcon,
            fields: (row) => [
              { label: 'Views per visitor', value: ratio(row.views, row.visitors) },
              { label: 'Sessions that started here', value: pct(row.entrances, row.views) },
              { label: 'Visitors new to it', value: pct(row.firstObserved, row.visitors) },
              { label: 'Visitors who coded within 1h', value: pct(row.codingAfter, row.visitors) },
            ],
          }}
        />
      </Section>
      <Section
        title="Three-section paths"
        info={{ summary: 'The most common runs of three sections in a row.' }}
      >
        <ReportTable
          label="Three-section paths"
          rows={report.navigationPaths}
          rowKey={(row) => `${row.first}→${row.second}→${row.third}`}
          columns={(c) => [
            c.txt('First', (row) => row.first),
            c.txt('Second', (row) => row.second),
            c.txt('Third', (row) => row.third),
            c.num('Users', (row) => row.users),
            c.num('Paths', (row) => row.paths),
          ]}
          detail={{
            title: (row) => `${row.first} → ${row.second} → ${row.third}`,
            subtitle: () => 'Navigation path',
            icon: RouteIcon,
          }}
        />
      </Section>
    </div>
  );
}
