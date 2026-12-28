/**
 * Queue health for the Insights tab: the counts, the demand signals, and the
 * surfaces creating the most work — every tile a filter the operator can apply.
 */
import { ArchiveIcon, CalendarDaysIcon, InboxIcon, StarIcon } from 'lucide-react';
import {
  feedbackKindLabel,
  feedbackPriorityLabel,
  type AdminFeedbackStats,
  type FeedbackApp,
  type FeedbackKind,
  type FeedbackPriority,
} from '@linearbits/shared/feedback/types';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, ErrorRetry, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { BarStrip, StatCard } from '@admin/shell/StatCard';
import { cn } from '@linearbits/shared/ui/cn';
import { Chip } from './feedbackChip';
import {
  ASSIGNED_TONE,
  INTERNAL_TONE,
  KIND_TONE,
  MINE_TONE,
  PRIORITY_TONE,
  TAG_TONE,
  feedbackAppLabel,
  type QueueFilter,
} from './feedbackPresentation';

/** "4.3" / "—": an average over no ratings is not zero, it is unknown. */
function csatAverage(average: number | null | undefined): string {
  return typeof average === 'number' && Number.isFinite(average) ? average.toFixed(1) : '—';
}

export function PulsePanel({
  stats,
  failed,
  onRetry,
  openOnly,
  kindFilter,
  priorityFilter,
  appFilter,
  queueFilter,
  onOpenOnly,
  onKind,
  onPriority,
  onApp,
  onQueue,
  tagFilter = '',
  targetFilterKey = '',
  onTag,
  onTarget,
}: {
  stats: AdminFeedbackStats | null;
  failed: boolean;
  onRetry: () => void;
  openOnly: boolean;
  kindFilter: FeedbackKind | '';
  priorityFilter: FeedbackPriority | '';
  appFilter: FeedbackApp | '';
  queueFilter: QueueFilter;
  onOpenOnly: () => void;
  onKind: (kind: FeedbackKind) => void;
  onPriority: (priority: FeedbackPriority) => void;
  onApp: (app: FeedbackApp) => void;
  onQueue: (queue: Exclude<QueueFilter, ''>) => void;
  tagFilter?: string;
  targetFilterKey?: string;
  onTag?: (tag: string) => void;
  onTarget?: (key: string, label: string) => void;
}) {
  if (failed) {
    return <ErrorRetry message="Could not load the pulse." onRetry={onRetry} />;
  }
  if (!stats) {
    return <LoadingLine>Loading pulse…</LoadingLine>;
  }
  const topApps = Object.entries(stats.byApp)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  // `internal` arrives only from a backend that has the column. An older one
  // omits it, and 0 is a real answer, so the two are told apart rather than
  // rendering "0 team tasks" against a server that never counted them.
  const internal = stats.internal;
  const customer = internal === undefined ? undefined : Math.max(0, stats.total - internal);
  const csat = stats.csat;
  const topTargets = stats.topTargets ?? [];
  const topTags = stats.topTags ?? [];
  const daily = stats.daily.map((d) => d.count);
  // The 14 dense days split in two: the week before the last seven.
  const previousWeek =
    daily.length >= 14 ? daily.slice(-14, -7).reduce((sum, count) => sum + count, 0) : null;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <StatCard
          label="Open"
          value={stats.open.toLocaleString()}
          sub={`of ${stats.total.toLocaleString()} reports`}
          icon={InboxIcon}
          tone="warn"
          ring={{ value: stats.open, max: stats.total, label: 'Open share' }}
          info={{
            summary:
              'Reports whose status still needs action: new, triaged, planned or in progress.',
          }}
        >
          <button
            tabIndex={0}
            type="button"
            aria-pressed={openOnly}
            className={cn(
              btnCls,
              '!min-h-6 !px-2 !py-0.5 text-[11px]',
              openOnly &&
                'border-[color:color-mix(in_srgb,var(--accent)_60%,transparent)] text-accent',
            )}
            onClick={onOpenOnly}
          >
            {openOnly ? 'Showing open only' : 'Show only open'}
          </button>
        </StatCard>
        <StatCard
          label="7 days"
          value={stats.last7Days.toLocaleString()}
          sub={previousWeek === null ? 'Filed this week' : `${previousWeek} the week before`}
          icon={CalendarDaysIcon}
          tone="info"
          trend={daily}
          info={{
            summary:
              'Reports filed in the last seven days, with the 14-day daily trend underneath.',
          }}
        />
        <StatCard
          label="All time"
          value={stats.total.toLocaleString()}
          sub={
            customer !== undefined && internal !== undefined
              ? `${customer} customer · ${internal} team tasks`
              : 'Every report on file'
          }
          icon={ArchiveIcon}
          tone="neutral"
        />
        {csat ? (
          <StatCard
            label="CSAT 90d"
            value={
              <>
                {csatAverage(csat.average)}
                {csat.average !== null ? <span className="text-[11px] text-ink3">/5</span> : null}
              </>
            }
            sub={
              csat.count > 0
                ? `${Math.round((csat.positive / csat.count) * 100)}% positive · ${csat.count} rated`
                : 'No ratings yet'
            }
            icon={StarIcon}
            tone="good"
            {...(csat.count > 0
              ? { ring: { value: csat.positive, max: csat.count, label: 'Positive ratings' } }
              : {})}
            info={{
              summary:
                'Reporter satisfaction: the average 1–5 rating reporters left on their reports in the last 90 days.',
              note: 'Positive means a rating of 4 or 5. With no ratings the average is unknown, not zero.',
            }}
          />
        ) : null}
      </div>
      {daily.length > 0 ? (
        <div>
          <p className={consoleChrome.metaLabel}>Last 14 days</p>
          <BarStrip
            data={daily}
            className="mt-1 h-12 w-full"
            label="Reports filed per day, last 14 days"
          />
        </div>
      ) : null}
      <div className="flex flex-wrap gap-1.5">
        {Object.entries(stats.byKind)
          .sort((a, b) => b[1] - a[1])
          .map(([kind, count]) => (
            <Chip
              key={kind}
              tone={KIND_TONE[kind] ?? ASSIGNED_TONE}
              active={kindFilter === kind}
              onClick={() => onKind(kind as FeedbackKind)}
            >
              {feedbackKindLabel(kind)} {count}
            </Chip>
          ))}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {Object.entries(stats.byPriority)
          .sort((a, b) => b[1] - a[1])
          .map(([priority, count]) => (
            <Chip
              key={priority}
              tone={PRIORITY_TONE[priority] ?? ASSIGNED_TONE}
              active={priorityFilter === priority}
              onClick={() => onPriority(priority as FeedbackPriority)}
            >
              {feedbackPriorityLabel(priority)} {count}
            </Chip>
          ))}
      </div>
      {internal !== undefined ? (
        <div className="flex flex-wrap gap-1.5">
          <Chip
            tone={MINE_TONE}
            active={queueFilter === 'customer'}
            onClick={() => onQueue('customer')}
          >
            Customer {customer}
          </Chip>
          <Chip
            tone={INTERNAL_TONE}
            active={queueFilter === 'internal'}
            onClick={() => onQueue('internal')}
          >
            Tasks {internal}
          </Chip>
        </div>
      ) : null}
      {topTargets.length > 0 ? (
        <div className="space-y-1">
          <p className={consoleChrome.metaLabel}>Most reported content</p>
          <ul className="space-y-0.5">
            {topTargets.map((target) => {
              const key = `${target.type}:${target.id}`;
              const label = target.label?.trim() || target.id;
              return (
                <li key={key}>
                  <button
                    tabIndex={0}
                    type="button"
                    aria-pressed={targetFilterKey === key}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-lg px-1 py-0.5 text-left text-xs transition hover:bg-panel2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]',
                      targetFilterKey === key ? 'text-accent' : 'text-ink2',
                    )}
                    onClick={() => onTarget?.(key, label)}
                  >
                    <span className="shrink-0 font-mono text-[10px] uppercase text-ink3">
                      {target.type}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{label}</span>
                    <span className="shrink-0 tabular-nums text-ink3">
                      {target.open} open · {target.total}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      {topTags.length > 0 ? (
        <div className="space-y-1">
          <p className={consoleChrome.metaLabel}>Top tags</p>
          <div className="flex flex-wrap gap-1.5">
            {topTags.map((row) => (
              <Chip
                key={row.tag}
                tone={TAG_TONE}
                active={tagFilter === row.tag}
                onClick={() => onTag?.(row.tag)}
              >
                #{row.tag} {row.count}
              </Chip>
            ))}
          </div>
        </div>
      ) : null}
      {topApps.length > 0 ? (
        <div className="space-y-1">
          <p className={consoleChrome.metaLabel}>By surface</p>
          {topApps.map(([app, count]) => (
            <button
              tabIndex={0}
              key={app}
              type="button"
              aria-pressed={appFilter === app}
              className={cn(
                'flex w-full items-center gap-2 rounded-lg px-1 py-0.5 text-xs transition hover:bg-panel2',
                appFilter === app ? 'text-accent' : 'text-ink2',
              )}
              onClick={() => onApp(app as FeedbackApp)}
            >
              <span className="w-20 shrink-0 truncate text-left">{feedbackAppLabel(app)}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-panel2">
                <span
                  className="block h-full rounded-full bg-accent"
                  style={{ width: `${Math.round((count / Math.max(1, stats.total)) * 100)}%` }}
                />
              </span>
              <span className="w-6 text-right tabular-nums text-ink3">{count}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
