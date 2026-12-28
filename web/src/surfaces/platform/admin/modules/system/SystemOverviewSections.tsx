import type { ReactNode } from 'react';
import { FileTextIcon, MailIcon, SproutIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import type { AdminColumn, AdminTableDetail } from '@admin/shell/AdminTable';
import { consoleChrome } from '@admin/shell/console/consoleChrome';
import { InfoButton, type AdminInfo } from '@admin/shell/InfoPopover';
import { StatCard, type StatTone } from '@admin/shell/StatCard';
import { ageLabel, type OutboxBacklog, type ReportRun, type SeedRow } from './systemApi';
import { stamp, StatusBadge, When } from './systemUi';

function backlogTone(b: OutboxBacklog): StatTone {
  if (!b.available) return 'neutral';
  if (b.dead_lettered_7d > 0) return 'bad';
  if (b.retrying > 0) return 'warn';
  return 'good';
}

export function BacklogCard({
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

export const SEED_COLUMNS: AdminColumn<SeedRow>[] = [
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

export const SEED_DETAIL: AdminTableDetail<SeedRow> = {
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

export const RUN_COLUMNS: AdminColumn<ReportRun>[] = [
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

export const RUN_DETAIL: AdminTableDetail<ReportRun> = {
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

export function OverviewSection({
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
