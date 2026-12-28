import { useState, type ReactNode } from 'react';
import {
  AlertTriangleIcon,
  BarChart3Icon,
  CalendarRangeIcon,
  HourglassIcon,
  MailIcon,
  MailCheckIcon,
  MailXIcon,
  MessageSquareTextIcon,
  SendIcon,
  TagsIcon,
  TargetIcon,
  UsersIcon,
} from 'lucide-react';
import { profileCanAccessModule } from '@linearbits/shared/permissions';
import { cn } from '@linearbits/shared/ui/cn';
import { useAuth } from '@admin/shell/adminAuth';
import { consoleChrome } from '@admin/shell/console';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { InfoButton } from '@admin/shell/InfoPopover';
import { GuardedLink } from '@admin/shell/navigationGuard';
import {
  ActiveFilter,
  Cloud,
  Metric,
  MetricGrid,
  pct,
  ReportTable,
  Section,
  ShareBar,
} from './analyticsUi';
import { type EngagementReport } from './engagementApi';
import { FEATURE_NAMES, feature, words } from './AnalyticsCorePanels';

/** The server's metric definitions, by key, as the "About these numbers" popover lists them. */
const DEFINITION_LABELS: Record<string, string> = {
  activeUsers: 'Active users',
  sessions: 'Sessions',
  attempts: 'Submissions',
  retention: 'Retention',
  featureShare: 'Feature share',
  eventRetention: 'Event retention',
};

function useCanOpenFeedback(): boolean {
  const { profile } = useAuth();
  return profileCanAccessModule(profile, 'feedback', 'view');
}

/** A report reference, linked into Feedback only for a viewer who can open it. */
function FeedbackLink({
  id,
  className = 'text-accent hover:underline',
  children,
}: {
  id: string;
  className?: string;
  children: ReactNode;
}) {
  if (!useCanOpenFeedback()) return <span>{children}</span>;
  return (
    <GuardedLink to={`/admin/feedback?open=${encodeURIComponent(id)}`} className={className}>
      {children}
    </GuardedLink>
  );
}

function OpenInFeedback({ id }: { id: string }) {
  if (!useCanOpenFeedback()) return null;
  return (
    <FeedbackLink id={id} className={btnCls}>
      <MessageSquareTextIcon className="h-3.5 w-3.5" aria-hidden="true" />
      Open in Feedback
    </FeedbackLink>
  );
}

function FeedbackRefs({ refs }: { refs: { id: string; reference: string }[] }) {
  if (refs.length === 0) return <span className="text-ink3">—</span>;
  return (
    <span className="flex flex-wrap gap-2">
      {refs.map((ref) => (
        <FeedbackLink key={ref.id} id={ref.id}>
          {ref.reference}
        </FeedbackLink>
      ))}
    </span>
  );
}

type SignalRow = EngagementReport['feedback']['signals'][number];
type IssueRow = EngagementReport['feedback']['issues'][number];
type ActionRow = EngagementReport['feedback']['actions'][number];

export function FeedbackPanel({
  report,
  selectedTheme,
  clearTheme,
}: {
  report: EngagementReport;
  selectedTheme: string;
  clearTheme: () => void;
}) {
  const summary = report.feedback;
  const signals = selectedTheme
    ? summary.signals.filter((row) => row.topic === selectedTheme)
    : summary.signals;
  const actions = selectedTheme
    ? summary.actions.filter((row) => row.issue.includes(selectedTheme))
    : summary.actions;
  const kindMax = Math.max(0, ...summary.kinds.map((row) => row.count));
  return (
    <div className="space-y-5">
      {selectedTheme && (
        <ActiveFilter
          label="Theme"
          value={selectedTheme}
          clearLabel="Show all themes"
          onClear={clearTheme}
        />
      )}
      <MetricGrid>
        <Metric
          label="Reports"
          value={summary.total}
          icon={MessageSquareTextIcon}
          compare={[summary.total, summary.previousTotal]}
          goodWhen="down"
          trend={report.daily.map((day) => day.feedback)}
        />
        <Metric
          label="Critical reports"
          value={summary.critical}
          icon={AlertTriangleIcon}
          tone="warn"
          alarm={summary.critical > 0}
        />
        <Metric
          label="Unresolved reports"
          value={summary.unresolved}
          icon={HourglassIcon}
          tone="warn"
          ring={{ value: summary.unresolved, max: summary.total, label: 'Unresolved' }}
        />
        <Metric label="Tagged themes" value={summary.themes.length} icon={TagsIcon} tone="info" />
      </MetricGrid>
      <Section title="Feedback categories">
        <ReportTable
          label="Feedback categories"
          rows={summary.kinds}
          rowKey={(row) => row.label}
          minWidth="24rem"
          columns={(c) => [
            c.txt('Kind', (row) => row.label),
            {
              header: 'Reports',
              cell: (row) => <ShareBar value={row.count} max={kindMax} />,
              sort: (row) => row.count,
            },
          ]}
          detail={false}
        />
      </Section>
      <Section
        title="Normalized complaints, requests, and praise"
        info={{
          summary:
            'Reports grouped into normalized topics inferred from what was submitted and its target, with the previous period beside them.',
          points: ['Click a topic for its severity and evidence; references open the report.'],
          note: summary.method,
        }}
      >
        <ReportTable
          label="Normalized complaints, requests, and praise"
          rows={signals}
          rowKey={(row) => `${row.kind}|${row.topic}|${row.feature}`}
          minWidth="48rem"
          columns={(c) => [
            c.txt('Kind', (row) => row.kind),
            c.txt('Topic', (row) => row.topic),
            c.txt('Feature', (row) => row.feature),
            c.num('Reports', (row) => row.count),
            c.num('Previous period', (row) => row.previousCount),
            c.num('Unresolved', (row) => row.unresolvedCount),
            { header: 'Evidence', cell: (row) => <FeedbackRefs refs={row.references} /> },
          ]}
          detail={{
            title: (row: SignalRow) => row.topic,
            subtitle: (row: SignalRow) => `${row.kind} · ${row.feature || 'No feature'}`,
            icon: MessageSquareTextIcon,
            badges: (row: SignalRow) =>
              row.potentiallyCritical ? (
                <span
                  className={cn(
                    consoleChrome.badge,
                    'border-[color:color-mix(in_srgb,var(--bad)_40%,transparent)] text-bad',
                  )}
                >
                  Potentially critical
                </span>
              ) : null,
            fields: (row: SignalRow) => [
              { label: 'Severity', value: row.severity },
              { label: 'Change vs previous', value: row.count - row.previousCount },
              { label: 'Unresolved share', value: pct(row.unresolvedCount, row.count) },
            ],
          }}
        />
      </Section>
      <Section
        title="Repeated and urgent issues"
        info={{
          summary:
            'Reports with explicit duplicates or urgent severity, ranked by how many reports point at them.',
        }}
      >
        <ReportTable
          label="Repeated and urgent issues"
          rows={summary.issues}
          rowKey={(row) => row.id}
          columns={(c) => [
            {
              header: 'Reference',
              cell: (row) => <FeedbackLink id={row.id}>{row.reference}</FeedbackLink>,
              sort: (row) => row.reference,
            },
            c.txt('Kind', (row) => row.kind),
            c.txt('Severity', (row) => row.severity),
            c.txt('Status', (row) => words(row.status)),
            c.txt('Target', (row) => row.target),
            c.num('Reports', (row) => row.reports),
          ]}
          detail={{
            title: (row: IssueRow) => row.reference,
            subtitle: (row: IssueRow) => row.target || 'Feedback issue',
            icon: AlertTriangleIcon,
            badges: (row: IssueRow) => (
              <span className={consoleChrome.badge}>{words(row.status)}</span>
            ),
            actions: (row: IssueRow) => <OpenInFeedback id={row.id} />,
          }}
        />
      </Section>
      <Section
        title="Suggested action plan"
        info={{
          summary:
            'Rule-based next steps per issue: affected feature, frequency, impact, priority and direct evidence.',
          points: ['Click an action for the full recommendation, evidence and root-cause note.'],
          note: 'Root causes are unverified until someone confirms them.',
        }}
      >
        <ReportTable
          label="Suggested action plan"
          rows={actions}
          rowKey={(row) => `${row.priority}|${row.issue}`}
          minWidth="64rem"
          columns={(c) => [
            c.txt('Priority', (row) => row.priority),
            c.txt('Issue', (row) => row.issue),
            c.txt('Category', (row) => row.category),
            c.num('Frequency', (row) => row.frequency),
            c.txt('Impact', (row) => row.impact),
            {
              header: 'Suggested action',
              cell: (row) => <span className="line-clamp-2">{row.recommendation}</span>,
              sort: (row) => row.recommendation,
            },
            { header: 'Evidence', cell: (row) => <FeedbackRefs refs={row.references} /> },
            {
              header: 'Root cause',
              cell: (row) => <span className="line-clamp-2">{row.rootCause || '—'}</span>,
            },
          ]}
          detail={{
            title: (row: ActionRow) => row.issue,
            subtitle: (row: ActionRow) => `${row.category} · ${row.priority} priority`,
            icon: TargetIcon,
            render: (row: ActionRow) => (
              <>
                <AdminDetailSection
                  title="Action"
                  fields={[
                    { label: 'Priority', value: row.priority },
                    { label: 'Category', value: row.category },
                    { label: 'Frequency', value: row.frequency.toLocaleString() },
                    { label: 'Impact', value: row.impact },
                    { label: 'Suggested action', value: row.recommendation, wide: true },
                  ]}
                />
                <AdminDetailSection
                  title="Why"
                  fields={[
                    { label: 'Evidence', value: row.evidence, wide: true },
                    { label: 'Root cause', value: row.rootCause, wide: true },
                    {
                      label: 'Reports',
                      value: <FeedbackRefs refs={row.references} />,
                      wide: true,
                    },
                  ]}
                />
              </>
            ),
          }}
        />
      </Section>
    </div>
  );
}

type EmailRow = EngagementReport['email']['categories'][number];

const EMAIL_NAMES: Record<string, string> = {
  product_updates: 'Product updates',
  progress_summary: 'Weekly learning progress',
  review_digest: 'Learning reminders',
};

export function EmailPanel({ report }: { report: EngagementReport }) {
  const eligible = report.email.eligibleAccounts;
  const categories = report.email.categories;
  const delivered = categories.reduce((sum, row) => sum + row.delivered, 0);
  const failed = categories.reduce((sum, row) => sum + row.failed, 0);
  const name = (row: EmailRow) => EMAIL_NAMES[row.category] ?? words(row.category);
  return (
    <div className="space-y-5">
      <MetricGrid>
        <Metric
          label="Email-eligible accounts"
          value={eligible}
          icon={UsersIcon}
          detail="Verified, non-test accounts with an email address"
        />
        <Metric
          label="Optional email subscribers"
          value={categories.reduce((sum, row) => sum + row.subscribers, 0)}
          icon={MailCheckIcon}
          tone="good"
          bars={categories.map((row) => row.subscribers)}
          detail="Category subscriptions; one account may be counted more than once"
        />
        <Metric label="Delivered emails" value={delivered} icon={SendIcon} tone="info" />
        <Metric
          label="Delivery failures"
          value={failed}
          icon={MailXIcon}
          tone="bad"
          ring={{ value: failed, max: delivered + failed, label: 'Failure rate' }}
          detail="Dead-lettered optional messages in this period"
        />
      </MetricGrid>
      <Section
        title="Optional notification categories"
        info={{
          summary: 'Subscribers, preference transitions and delivery per optional email category.',
          points: ['Click a category for its net change and failure rate.'],
          note: 'Opt-in rate uses currently eligible accounts. Period unsubscribe rate is unsubscribe actions divided by emails delivered in the same period; it is directional, since an older email may prompt the action. Transition history begins when each category’s audit migration is applied.',
        }}
      >
        <ReportTable
          label="Optional notification categories"
          rows={categories}
          rowKey={(row) => row.category}
          minWidth="56rem"
          columns={(c) => [
            c.txt('Category', name),
            c.num('Subscribers', (row) => row.subscribers),
            {
              header: 'Opt-in rate',
              cell: (row) => pct(row.subscribers, eligible),
              sort: (row) => (eligible > 0 ? row.subscribers / eligible : null),
              numeric: true,
            },
            c.num('Opt-ins', (row) => row.optIns),
            c.num('Opt-outs', (row) => row.optOuts),
            c.num('Unsubscribes', (row) => row.unsubscribes),
            {
              header: 'Unsubscribe rate',
              cell: (row) => pct(row.unsubscribes, row.delivered),
              sort: (row) => (row.delivered > 0 ? row.unsubscribes / row.delivered : null),
              numeric: true,
            },
            c.num('Delivered', (row) => row.delivered),
            c.num('Failed', (row) => row.failed),
            c.num('Suppressed', (row) => row.suppressed),
          ]}
          detail={{
            title: name,
            subtitle: () => 'Optional email category',
            icon: MailIcon,
            fields: (row) => [
              { label: 'Net subscription change', value: row.optIns - row.optOuts },
              { label: 'Failure rate', value: pct(row.failed, row.delivered + row.failed) },
              {
                label: 'Suppressed share',
                value: pct(row.suppressed, row.delivered + row.failed + row.suppressed),
              },
            ],
          }}
        />
      </Section>
    </div>
  );
}

export function CloudsPanel({
  report,
  pick,
  openTag,
  openFeature,
}: {
  report: EngagementReport;
  pick: (key: 'problem' | 'pattern', value: string) => void;
  openTag: (tag: string) => void;
  openFeature: (feature: string) => void;
}) {
  const [measure, setMeasure] = useState<'users' | 'interactions'>('users');
  const option = (value: typeof measure, label: string) => (
    <button
      tabIndex={0}
      type="button"
      aria-pressed={measure === value}
      className={cn(
        'rounded-md px-2 py-1 font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]',
        measure === value ? 'bg-panel text-accent shadow-theme-sm' : 'text-ink3 hover:text-ink',
      )}
      onClick={() => setMeasure(value)}
    >
      {label}
    </button>
  );
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-ink3">
        <span>Size by</span>
        <span className="inline-flex gap-0.5 rounded-lg border border-edge bg-panel2 p-0.5">
          {option('users', 'Unique users')}
          {option('interactions', 'Interactions')}
        </span>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Cloud
          title="Popular patterns"
          unit={measure === 'users' ? 'users' : 'problem opens and attempts'}
          terms={report.patterns.map((row) => ({
            label: row.id,
            count: measure === 'users' ? row.users : row.opens + row.attempts,
          }))}
          onSelect={(value) => pick('pattern', value)}
        />
        <Cloud
          title="Popular problems"
          unit={measure === 'users' ? 'users' : 'opens and attempts'}
          terms={report.problems
            .map((row) => ({
              label: row.id,
              count: measure === 'users' ? row.uniqueVisitors : row.opens + row.attempts,
            }))
            .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
            .slice(0, 30)}
          onSelect={(value) => pick('problem', value)}
        />
        <Cloud
          title="Learning features"
          unit={measure === 'users' ? 'users' : 'uses'}
          terms={FEATURE_NAMES.map(([label, name]) => ({
            label,
            count:
              measure === 'users'
                ? feature(report.features, name).users
                : feature(report.features, name).uses,
          }))}
          onSelect={openFeature}
        />
        <Cloud
          title="Feedback themes"
          unit="reports"
          terms={report.feedback.themes.map((row) => ({ label: row.label, count: row.count }))}
          onSelect={openTag}
        />
      </div>
    </div>
  );
}

/** The selected window, the comparison window, and what the numbers mean. */
export function ReportWindow({ report }: { report: EngagementReport }) {
  const day = (iso: string) => iso.slice(0, 10);
  const through = (iso: string) => new Date(new Date(iso).getTime() - 1).toISOString().slice(0, 10);
  const filters = [
    report.window.problemId ? `problem ${report.window.problemId}` : '',
    report.window.pattern ? `pattern ${report.window.pattern}` : '',
    report.window.planId ? `plan ${report.window.planId}` : '',
  ].filter(Boolean);
  const definitions = Object.entries(report.definitions ?? {});
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink3">
      <CalendarRangeIcon className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
      <span className="font-semibold text-ink">
        {day(report.window.from)} through {through(report.window.to)} UTC
      </span>
      {report.window.previousFrom && report.window.previousTo ? (
        <span>
          · compared with {day(report.window.previousFrom)} through{' '}
          {through(report.window.previousTo)}
        </span>
      ) : null}
      {filters.length > 0 ? (
        <span className={consoleChrome.badge}>Filtered to {filters.join(', ')}</span>
      ) : null}
      <InfoButton
        label="About these numbers"
        icon={BarChart3Icon}
        info={{
          title: 'About these numbers',
          summary:
            'Account and journey metrics remain global; content filters apply where records carry the selected ID or tag.',
          points: definitions.map(([key, text]) => (
            <span key={key}>
              <strong className="text-ink">{DEFINITION_LABELS[key] ?? key}.</strong> {text}
            </span>
          )),
          note: 'Engagement events default to 90-day retention; older event measures may be incomplete. Each period is compared with the one of the same length just before it.',
        }}
      />
    </div>
  );
}
