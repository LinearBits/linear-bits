import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  BarChart3Icon,
  BellIcon,
  CalendarClockIcon,
  CheckIcon,
  DatabaseZapIcon,
  FileTextIcon,
  Loader2Icon,
  MailIcon,
  SproutIcon,
} from 'lucide-react';
import { cn } from '@admin/lib/cn';
import { AdminTable, type AdminColumn, type AdminTableDetail } from '@admin/shell/AdminTable';
import { consoleChrome } from '@admin/shell/console/consoleChrome';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { useAdminDetail, type AdminDetailSpec } from '@admin/shell/detail/adminDetailContext';
import { btnCls, ErrorRetry, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { InfoButton, type AdminInfo } from '@admin/shell/InfoPopover';
import { StatCard, StatGrid, type StatTone } from '@admin/shell/StatCard';
import { useToast } from '@admin/shell/ToastProvider';
import {
  acknowledgeSystemAlert,
  ageLabel,
  alertAcknowledged,
  fetchSystemAlerts,
  fetchSystemJobs,
  type AlertPage,
  type AlertRow,
  type OutboxBacklog,
  type ReportRun,
  type SeedRow,
} from './systemApi';
import { AckBadge, acknowledgementText, withAcknowledgement, type AckStamp } from './SystemLists';
import { stamp, StatusBadge, useSystemFetch, When, type FetchState } from './systemUi';

function backlogTone(b: OutboxBacklog): StatTone {
  if (!b.available) return 'neutral';
  if (b.dead_lettered_7d > 0) return 'bad';
  if (b.retrying > 0) return 'warn';
  return 'good';
}

function BacklogCard({
  label,
  backlog,
  icon,
  to,
  info,
}: {
  label: string;
  backlog: OutboxBacklog;
  icon: typeof MailIcon;
  to?: string;
  info: AdminInfo;
}) {
  if (!backlog.available) {
    return <StatCard label={label} value="—" sub="Not recorded here" icon={icon} tone="neutral" />;
  }
  const open = backlog.pending + backlog.retrying;
  return (
    <StatCard
      label={label}
      value={`${open.toLocaleString()} open`}
      icon={icon}
      tone={backlogTone(backlog)}
      sub={
        <>
          {backlog.retrying} retrying · oldest {ageLabel(backlog.oldest_pending_at)} ·{' '}
          {backlog.dead_lettered_7d} failed 7d · {backlog.delivered_24h} sent 24h
        </>
      }
      info={info}
      {...(to ? { to } : {})}
    />
  );
}

const SEED_COLUMNS: AdminColumn<SeedRow>[] = [
  {
    id: 'name',
    header: 'Seed',
    cell: (row) => <span className="font-mono text-[11px]">{row.name}</span>,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (row) => <StatusBadge status={row.status || 'never run'} />,
  },
  {
    id: 'checksum',
    header: 'Checksum',
    cell: (row) =>
      row.checksum_current ? (
        <span className="text-good">current</span>
      ) : (
        <span className="text-warn">stale</span>
      ),
  },
  { id: 'rows', header: 'Rows', align: 'right', cell: (row) => row.row_count.toLocaleString() },
  { id: 'ran', header: 'Last run', cell: (row) => <When iso={row.last_run_at} /> },
];

const SEED_DETAIL: AdminTableDetail<SeedRow> = {
  icon: SproutIcon,
  title: (row) => row.name,
  subtitle: () => 'Bootstrap seed',
  badges: (row) => (
    <>
      <StatusBadge status={row.status || 'never run'} />
      <span className={cn(consoleChrome.badge, row.checksum_current ? 'text-good' : 'text-warn')}>
        checksum {row.checksum_current ? 'current' : 'stale'}
      </span>
    </>
  ),
  fields: (row) => [
    { label: 'Last run (exact)', value: stamp(row.last_run_at) },
    {
      label: 'What stale means',
      value: row.checksum_current
        ? 'The stored checksum matches the seed compiled into this binary.'
        : 'The seed in this binary differs from the one last applied; the next boot reapplies it.',
      wide: true,
    },
  ],
};

const RUN_COLUMNS: AdminColumn<ReportRun>[] = [
  { id: 'created', header: 'Created', cell: (row) => <When iso={row.created_at} /> },
  { id: 'kind', header: 'Kind', cell: (row) => row.kind },
  { id: 'date', header: 'For', cell: (row) => row.scheduled_date ?? '—' },
  { id: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
  {
    id: 'delivered',
    header: 'Delivered',
    align: 'right',
    cell: (row) => `${row.delivered_count}/${row.recipient_count}`,
  },
  {
    id: 'error',
    header: 'Error',
    hideBelow: 'lg',
    cell: (row) =>
      row.last_error ? (
        <span className="line-clamp-1 max-w-[18rem] text-bad" title={row.last_error}>
          {row.last_error}
        </span>
      ) : (
        <span className="text-ink3">—</span>
      ),
  },
];

const RUN_DETAIL: AdminTableDetail<ReportRun> = {
  icon: FileTextIcon,
  title: (row) => `${row.kind} report${row.scheduled_date ? ` · ${row.scheduled_date}` : ''}`,
  subtitle: (row) => `Run #${row.id}`,
  badges: (row) => <StatusBadge status={row.status} />,
  fields: (row) => [
    { label: 'Run id', value: <span className="font-mono">{row.id}</span> },
    { label: 'Created (exact)', value: stamp(row.created_at) },
    { label: 'Completed', value: stamp(row.completed_at) },
    {
      label: 'Recipients',
      value: `${row.delivered_count} of ${row.recipient_count} delivered`,
    },
    {
      label: 'Last error',
      value: row.last_error ? (
        <span className="whitespace-pre-wrap text-bad">{row.last_error}</span>
      ) : null,
      wide: true,
    },
  ],
};

function Section({
  title,
  info,
  children,
}: {
  title: string;
  info?: AdminInfo;
  children: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-edge bg-panel">
      <div className="flex items-center gap-1 border-b border-[color:color-mix(in_srgb,var(--border)_70%,transparent)] px-3 py-1">
        <h2 className="min-w-0 flex-1 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink3">
          {title}
        </h2>
        {info ? (
          <InfoButton info={{ title, ...info }} label={`About ${title}`} align="end" />
        ) : null}
      </div>
      {children}
    </section>
  );
}

export function SystemOverview({
  reload,
  onRetry,
  onOpenAlerts,
}: {
  reload: number;
  onRetry: () => void;
  onOpenAlerts: () => void;
}) {
  const jobs = useSystemFetch(fetchSystemJobs, reload);
  const loadAlerts = useCallback(() => fetchSystemAlerts({ pageSize: 5 }), []);
  const alerts = useSystemFetch(loadAlerts, reload);

  if (jobs.status === 'error' && !jobs.data) {
    return (
      <div className="p-3">
        <ErrorRetry message={jobs.error} onRetry={onRetry} layout="banner" />
      </div>
    );
  }
  if (!jobs.data) {
    return (
      <div className="p-3">
        <LoadingLine>Loading background state…</LoadingLine>
      </div>
    );
  }
  const j = jobs.data;
  const m = j.migrations;
  const lastRun = j.platformReports.runs[0];
  const currentSeeds = j.seeds.filter((s) => s.checksum_current).length;
  const failedDeliveries = j.platformReports.deliveries.failed ?? 0;

  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
      {jobs.status === 'error' ? (
        <ErrorRetry message={jobs.error} onRetry={onRetry} layout="banner" />
      ) : null}
      <StatGrid className="xl:grid-cols-3">
        <StatCard
          label="Migrations"
          icon={DatabaseZapIcon}
          value={
            m.available ? (m.upToDate ? 'Up to date' : `${m.pendingCount} pending`) : 'Unknown'
          }
          tone={!m.available ? 'warn' : m.upToDate ? 'good' : 'bad'}
          alarm={m.available && m.driftedCount > 0}
          {...(m.available && m.totalCount > 0
            ? { ring: { value: m.appliedCount, max: m.totalCount, label: 'Migrations applied' } }
            : {})}
          sub={
            <>
              applied {m.appliedVersion || '—'} · binary {m.latestVersion || '—'} · {m.appliedCount}
              /{m.totalCount}
              {m.driftedCount > 0 ? ` · ${m.driftedCount} drifted` : ''}
            </>
          }
          info={{
            summary:
              'The last migration applied to this database against the newest one compiled into the running binary.',
            note: 'Drifted means an applied migration file changed after it ran — its checksum no longer matches. Pending ones apply on the next boot or through scripts/migrate-db.sh.',
          }}
        />
        <BacklogCard
          label="Mail outbox"
          icon={MailIcon}
          backlog={j.mailOutbox}
          to="?tab=mail"
          info={{
            summary:
              'Transactional mail waiting to send: pending plus retrying rows, the oldest one, what failed for good in 7 days and what went out in the last 24 hours.',
            note: 'Failed counts dead-lettered rows — the worker gave up after its retries. Open the Mail tab for the rows themselves.',
          }}
        />
        <BacklogCard
          label="Booking outbox"
          icon={CalendarClockIcon}
          backlog={j.calendlyOutbox}
          info={{
            summary:
              'Scheduling notifications waiting to send, with the same retry and dead-letter counts as the mail outbox.',
          }}
        />
        <StatCard
          label="Problem stats"
          icon={BarChart3Icon}
          value={j.problemStats.available ? `${ageLabel(j.problemStats.refreshed_at)} ago` : '—'}
          tone={j.problemStats.available ? 'info' : 'neutral'}
          sub={
            j.problemStats.available
              ? `watermark ${j.problemStats.watermark ? ageLabel(j.problemStats.watermark) + ' ago' : 'none yet'}`
              : 'Not recorded here'
          }
          info={{
            summary:
              'When the problem-stats rollup last refreshed, and the newest activity it has folded in (the watermark).',
            note: 'A refresh that stops moving means the worker that owns it is not running; nothing else reports it.',
          }}
        />
        <StatCard
          label="Daily platform report"
          icon={FileTextIcon}
          value={lastRun ? lastRun.status : j.platformReports.available ? 'No runs yet' : '—'}
          tone={
            lastRun
              ? lastRun.status === 'sent'
                ? 'good'
                : lastRun.status === 'failed'
                  ? 'bad'
                  : 'warn'
              : 'neutral'
          }
          {...(lastRun && lastRun.recipient_count > 0
            ? {
                ring: {
                  value: lastRun.delivered_count,
                  max: lastRun.recipient_count,
                  label: 'Recipients delivered',
                },
              }
            : {})}
          sub={
            lastRun
              ? `${lastRun.delivered_count}/${lastRun.recipient_count} delivered · ${failedDeliveries} failed 30d`
              : 'Not recorded here'
          }
          info={{
            summary:
              "The owner's daily system report: the latest run's status and how many recipients it reached.",
            note: 'Schedule, recipients and Send now live in Site Config → Daily report.',
          }}
        />
        <StatCard
          label="Seeds"
          icon={SproutIcon}
          value={`${currentSeeds}/${j.seeds.length} current`}
          tone={j.seeds.length > 0 && currentSeeds === j.seeds.length ? 'good' : 'warn'}
          {...(j.seeds.length > 0
            ? { ring: { value: currentSeeds, max: j.seeds.length, label: 'Seeds current' } }
            : {})}
          sub="Bootstrap seed checksums vs the binary"
          info={{
            summary:
              'Bootstrap seeds whose stored checksum matches the seed compiled into this binary.',
          }}
        />
      </StatGrid>
      {j.mailOutbox.last_error || j.calendlyOutbox.last_error ? (
        <div className="space-y-1 rounded-lg border border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_5%,transparent)] p-2.5 text-[11px]">
          {j.mailOutbox.last_error ? (
            <p className="break-words">
              <b className="text-bad">Mail outbox last error:</b>{' '}
              <span className="text-ink2">{j.mailOutbox.last_error}</span>
            </p>
          ) : null}
          {j.calendlyOutbox.last_error ? (
            <p className="break-words">
              <b className="text-bad">Booking outbox last error:</b>{' '}
              <span className="text-ink2">{j.calendlyOutbox.last_error}</span>
            </p>
          ) : null}
        </div>
      ) : null}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <Section
          title="Recent alerts"
          info={{
            summary:
              'The five alert keys that fired most recently. Each key is one row, overwritten on every firing.',
            points: [
              'Open an alert for its full message and acknowledgement.',
              'Acknowledge it from the details so the next owner knows it was seen.',
            ],
          }}
        >
          <RecentAlerts state={alerts} onRetry={onRetry} onOpenAlerts={onOpenAlerts} />
        </Section>
        <Section
          title="Platform report runs"
          info={{
            summary: 'The latest daily platform report runs, newest first.',
            points: ['Open a run for its completion time and full error.'],
          }}
        >
          {j.platformReports.available ? (
            <AdminTable
              label="Platform report runs"
              rows={j.platformReports.runs}
              columns={RUN_COLUMNS}
              rowKey={(row) => String(row.id)}
              detail={RUN_DETAIL}
              empty="No report has run yet."
              minWidth="28rem"
              focusable={false}
            />
          ) : (
            <p className={cn(consoleChrome.empty, 'm-2.5')}>
              Platform reports are not recorded here.
            </p>
          )}
        </Section>
      </div>
      <Section
        title="Bootstrap seeds"
        info={{
          summary:
            'Seed runs recorded in seed_runs: status, row count, and whether the checksum matches this binary.',
          note: 'Workers report only through what they write — outboxes, report runs, the stats watermark and seed runs. There is no live worker heartbeat, so a worker with no ledger has no status to show here.',
        }}
      >
        <AdminTable
          label="Bootstrap seeds"
          rows={j.seeds}
          columns={SEED_COLUMNS}
          rowKey={(row) => row.name}
          detail={SEED_DETAIL}
          empty="No seed state recorded."
          minWidth="28rem"
          focusable={false}
        />
      </Section>
    </div>
  );
}

/**
 * The five newest alerts. Each row opens the console's details sidebar, where
 * an unacknowledged alert can be acknowledged without leaving the overview.
 */
function RecentAlerts({
  state,
  onRetry,
  onOpenAlerts,
}: {
  state: FetchState<AlertPage>;
  onRetry: () => void;
  onOpenAlerts: () => void;
}) {
  const host = useAdminDetail();
  const ownerId = useId();
  const { toast } = useToast();
  const [acks, setAcks] = useState<Record<string, AckStamp>>({});
  const [ackBusy, setAckBusy] = useState<string | null>(null);
  const data = state.data;
  const acknowledgements = data?.acknowledgements !== false;
  const rows = useMemo(
    () => (data?.rows ?? []).map((row) => withAcknowledgement(row, acks[row.key])),
    [acks, data?.rows],
  );
  const openKey = host?.spec?.owner === ownerId ? host.spec.key : null;

  const acknowledge = useCallback(
    async (row: AlertRow) => {
      setAckBusy(row.key);
      try {
        const res = await acknowledgeSystemAlert(row.key);
        if (!res.ok) {
          toast(res.error || `Could not acknowledge ${row.key}`, 'bad');
          return;
        }
        const { acknowledged_at, acknowledged_by } = res.data;
        setAcks((current) => ({ ...current, [row.key]: { acknowledged_at, acknowledged_by } }));
        toast(`Acknowledged ${row.key}`, 'good');
      } finally {
        setAckBusy(null);
      }
    },
    [toast],
  );

  const buildSpec = (index: number): AdminDetailSpec | null => {
    const row = rows[index];
    if (!row) return null;
    const acked = alertAcknowledged(row);
    return {
      key: row.key,
      owner: ownerId,
      icon: BellIcon,
      title: <span className="font-mono">{row.key}</span>,
      subtitle: `Fired ${row.fire_count.toLocaleString()} ${row.fire_count === 1 ? 'time' : 'times'}`,
      ...(acknowledgements ? { badges: <AckBadge row={row} /> } : {}),
      body: (
        <AdminDetailSection
          title="Alert"
          fields={[
            { label: 'Alert key', value: <span className="font-mono">{row.key}</span> },
            { label: 'Times fired', value: row.fire_count.toLocaleString() },
            { label: 'Last fired', value: stamp(row.last_fired_at) },
            { label: 'Updated', value: stamp(row.updated_at) },
            ...(acknowledgements
              ? [{ label: 'Acknowledged', value: acknowledgementText(row) }]
              : []),
            {
              label: 'Last message',
              value: row.last_message ? (
                <span className="whitespace-pre-wrap">{row.last_message}</span>
              ) : null,
              wide: true,
            },
          ]}
        />
      ),
      actions: (
        <>
          <button tabIndex={0} type="button" className={btnCls} onClick={onOpenAlerts}>
            All alerts
          </button>
          {acknowledgements && !acked ? (
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              disabled={ackBusy !== null}
              onClick={() => void acknowledge(row)}
            >
              {ackBusy === row.key ? (
                <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Acknowledge
            </button>
          ) : null}
        </>
      ),
      position: `${index + 1} of ${rows.length}`,
      onPrevious: index > 0 ? () => openRef.current(index - 1) : undefined,
      onNext: index < rows.length - 1 ? () => openRef.current(index + 1) : undefined,
    };
  };
  const openAt = (index: number) => {
    const spec = buildSpec(index);
    if (spec && host) host.open(spec);
  };
  const openRef = useRef(openAt);
  openRef.current = openAt;

  const hostRef = useRef(host);
  hostRef.current = host;

  // A refetch or an acknowledgement re-renders the open record in place; an
  // alert the list no longer holds closes.
  useEffect(() => {
    if (!openKey) return;
    const index = rows.findIndex((row) => row.key === openKey);
    if (index >= 0) openRef.current(index);
    else hostRef.current?.close();
  }, [rows, openKey, ackBusy]);

  // Leaving the overview takes its record with it.
  useEffect(
    () => () => {
      const current = hostRef.current;
      if (current?.spec?.owner === ownerId) current.close();
    },
    [ownerId],
  );

  if (data && !data.available) {
    return <p className={cn(consoleChrome.empty, 'm-2.5')}>Ops alerts are not recorded here.</p>;
  }
  if (data && rows.length === 0) {
    return <p className={cn(consoleChrome.empty, 'm-2.5')}>No alert has fired.</p>;
  }
  // The jobs snapshot can land first; an empty list here read as a blank section.
  if (!data && state.status === 'loading') {
    return (
      <div className="p-2.5">
        <LoadingLine>Loading alerts…</LoadingLine>
      </div>
    );
  }
  if (state.status === 'error') {
    return (
      <div className="p-2.5">
        <ErrorRetry message={state.error} onRetry={onRetry} />
      </div>
    );
  }
  return (
    <>
      <ul
        aria-label="Recent alerts"
        className="divide-y divide-[color:color-mix(in_srgb,var(--border)_50%,transparent)]"
      >
        {rows.map((row, index) => {
          const active = openKey === row.key;
          const content = (
            <>
              <span className="font-mono text-[11px] text-ink">{row.key}</span>
              <span className="min-w-0 flex-1 truncate text-ink3" title={row.last_message}>
                {row.last_message}
              </span>
              {acknowledgements && !alertAcknowledged(row) ? (
                <span
                  className="size-1.5 shrink-0 self-center rounded-full bg-warn"
                  title="Not acknowledged"
                  aria-hidden="true"
                />
              ) : null}
              <span className="shrink-0 text-[11px] text-ink3">
                ×{row.fire_count} · <When iso={row.last_fired_at} />
              </span>
            </>
          );
          const rowCls = 'flex w-full items-baseline gap-2 px-3 py-1.5 text-left text-xs';
          return (
            <li key={row.key}>
              {host ? (
                // Outside a details host (a test, a modal) the row stays plain text.
                <button
                  tabIndex={0}
                  type="button"
                  aria-pressed={active}
                  onClick={() => openAt(index)}
                  className={cn(
                    rowCls,
                    'transition hover:bg-[color:color-mix(in_srgb,var(--surface-2)_45%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]',
                    active && 'bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)]',
                  )}
                >
                  {content}
                </button>
              ) : (
                <div className={rowCls}>{content}</div>
              )}
            </li>
          );
        })}
      </ul>
      {data && data.total > 0 ? (
        <button
          tabIndex={0}
          type="button"
          onClick={onOpenAlerts}
          className="border-t border-[color:color-mix(in_srgb,var(--border)_70%,transparent)] px-3 py-1.5 text-left text-[11px] font-semibold text-accent hover:underline"
        >
          All {data.total} alerts →
        </button>
      ) : null}
    </>
  );
}
