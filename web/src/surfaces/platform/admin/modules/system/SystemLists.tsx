import { useCallback, useMemo } from 'react';
import { MailIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import type { CsvColumn } from '@admin/lib/csv';
import { AdminTable, type AdminColumn } from '@admin/shell/AdminTable';
import { consoleChrome } from '@admin/shell/console/consoleChrome';
import { Pager } from '@admin/shell/forms/adminFormUi';
import { AdminDisclosure } from '@admin/shell/InfoPopover';
import { Sheet } from '@admin/shell/overlays';
import { BarStrip } from '@admin/shell/StatCard';
import {
  collectSystemRows,
  fetchSystemMail,
  MAIL_STATUSES,
  SYSTEM_PAGE_SIZE,
  type MailRow,
} from './systemApi';
import {
  DetailList,
  ExportCsvButton,
  FilterRow,
  FilterSelect,
  ListFooter,
  SearchBox,
  StatusBadge,
  stamp,
  Unavailable,
  useSystemCsvExport,
  useSystemFetch,
  useSystemParams,
  When,
} from './systemUi';
import { SystemListBody, systemErrorOf } from './SystemListBody';

export { WebhooksPanel } from './SystemWebhooksPanel';
export {
  AckBadge,
  acknowledgementText,
  AlertsPanel,
  withAcknowledgement,
  type AckStamp,
} from './SystemAlertsPanel';

const MAIL_COLUMNS: AdminColumn<MailRow>[] = [
  {
    id: 'created',
    header: 'Queued',
    cell: (row) => <When iso={row.created_at} />,
    className: 'whitespace-nowrap',
  },
  { id: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
  {
    id: 'event',
    header: 'Kind',
    cell: (row) => <span className="font-mono text-[11px] text-ink">{row.event}</span>,
  },
  {
    id: 'to',
    header: 'Recipient',
    cell: (row) => <span className="block max-w-[16rem] truncate">{row.to}</span>,
  },
  {
    id: 'subject',
    header: 'Subject',
    hideBelow: 'lg',
    cell: (row) => <span className="line-clamp-1 max-w-[20rem]">{row.subject}</span>,
  },
  { id: 'attempts', header: 'Tries', align: 'right', cell: (row) => row.attempts },
  {
    id: 'error',
    header: 'Last error',
    hideBelow: 'xl',
    cell: (row) =>
      row.last_error ? (
        <span className="line-clamp-1 max-w-[18rem] text-bad" title={row.last_error}>
          {row.last_error}
        </span>
      ) : (
        <span className="text-ink3">—</span>
      ),
  },
  {
    id: 'sent',
    header: 'Sent',
    hideBelow: 'md',
    cell: (row) => <When iso={row.delivered_at} />,
    className: 'whitespace-nowrap',
  },
];

const MAIL_CSV_COLUMNS: readonly CsvColumn<MailRow>[] = [
  { header: 'id', value: (row) => row.id },
  { header: 'created_at', value: (row) => row.created_at },
  { header: 'status', value: (row) => row.status },
  { header: 'event', value: (row) => row.event },
  { header: 'workspace', value: (row) => row.workspace },
  { header: 'cadence', value: (row) => row.cadence },
  { header: 'to', value: (row) => row.to },
  { header: 'subject', value: (row) => row.subject },
  { header: 'attempts', value: (row) => row.attempts },
  { header: 'last_error', value: (row) => row.last_error },
  { header: 'scheduled_for', value: (row) => row.scheduled_for },
  { header: 'next_attempt_at', value: (row) => row.next_attempt_at },
  { header: 'delivered_at', value: (row) => row.delivered_at },
  { header: 'dead_lettered_at', value: (row) => row.dead_lettered_at },
  { header: 'suppressed_at', value: (row) => row.suppressed_at },
];

export function MailPanel({ reload, onRetry }: { reload: number; onRetry: () => void }) {
  const { params, update, page, setPage } = useSystemParams();
  const q = params.get('q') ?? '';
  const status = params.get('status') ?? '';
  const kind = params.get('kind') ?? '';
  const openId = params.get('open');
  const load = useCallback(
    () => fetchSystemMail({ page, q, status, kind }),
    [page, q, status, kind],
  );
  const state = useSystemFetch(load, reload);
  const data = state.data;
  const open = data?.rows.find((row) => String(row.id) === openId) ?? null;
  const csv = useSystemCsvExport();
  const exportCsv = () =>
    void csv.run({
      what: 'mail rows',
      name: 'mail-outbox',
      surface: 'system_mail',
      filters: { q, status, kind },
      columns: MAIL_CSV_COLUMNS,
      collect: () => collectSystemRows((paging) => fetchSystemMail({ ...paging, q, status, kind })),
    });

  const kinds = useMemo(
    () => (data?.summary.kinds ?? []).map((k) => ({ value: k, label: k })),
    [data?.summary.kinds],
  );
  const statuses = data?.summary.statuses ?? {};

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <FilterRow label="Filter mail outbox">
        <SearchBox
          label="Search recipient, subject or kind"
          placeholder="Recipient, subject, kind…"
          value={q}
          onCommit={(value) => update({ q: value || null })}
        />
        <FilterSelect
          label="Status"
          value={status}
          allLabel="All statuses"
          options={MAIL_STATUSES.map((s) => ({ value: s, label: s }))}
          onChange={(value) => update({ status: value || null })}
        />
        <FilterSelect
          label="Kind"
          value={kind}
          allLabel="All kinds"
          options={kinds}
          onChange={(value) => update({ kind: value || null })}
        />
        <ExportCsvButton
          label="Export mail CSV"
          busy={csv.busy}
          disabled={!data || !data.available || data.total === 0}
          onClick={exportCsv}
        />
        <div className="ms-auto flex flex-wrap items-center gap-1" aria-label="Last 7 days">
          <span className="text-[10px] uppercase tracking-[0.08em] text-ink3">7d</span>
          {MAIL_STATUSES.filter((s) => (statuses[s] ?? 0) > 0).map((s) => (
            <button
              tabIndex={0}
              key={s}
              type="button"
              onClick={() => update({ status: status === s ? null : s })}
              className={cn(
                'rounded-full',
                status === s &&
                  'ring-2 ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]',
              )}
              aria-pressed={status === s}
            >
              <span className="sr-only">Filter </span>
              <StatusBadge status={s} />
              <span className="ms-1 text-[11px] tabular-nums text-ink2">{statuses[s]}</span>
            </button>
          ))}
        </div>
      </FilterRow>
      <SystemListBody
        state={{ status: state.status, error: systemErrorOf(state), hasData: data !== null }}
        onRetry={onRetry}
      >
        {data && !data.available ? (
          <Unavailable what="The mail outbox" />
        ) : data ? (
          <>
            <AdminTable
              label="Mail outbox"
              rows={data.rows}
              columns={MAIL_COLUMNS}
              rowKey={(row) => String(row.id)}
              onRowClick={(row) => update({ open: String(row.id) }, false)}
              activeKey={openId}
              loading={state.status === 'loading'}
              empty="No mail matches these filters."
              minWidth="48rem"
            />
            <ListFooter total={data.total}>
              <Pager
                page={page}
                pageSize={SYSTEM_PAGE_SIZE}
                total={data.total}
                onPage={setPage}
                disabled={state.status === 'loading'}
              />
            </ListFooter>
            <SendsStrip days={data.summary.sendsByDay} lifecycle={data.summary.lifecycle} />
          </>
        ) : null}
      </SystemListBody>
      <Sheet
        open={open !== null}
        onClose={() => update({ open: null }, false)}
        icon={MailIcon}
        title={open ? open.event : 'Mail'}
        {...(open ? { description: open.to } : {})}
      >
        {open ? (
          <DetailList
            items={[
              ['Status', <StatusBadge key="s" status={open.status} />],
              [
                'Outbox id',
                <span key="id" className="font-mono">
                  {open.id}
                </span>,
              ],
              ['Kind', open.event],
              ['Workspace', open.workspace],
              ['Cadence', open.cadence],
              ['Recipient', open.to],
              ['Subject', open.subject || '—'],
              ['Attempts', open.attempts],
              ['Last error', open.last_error || '—'],
              ['Queued', stamp(open.created_at)],
              ['Scheduled for', stamp(open.scheduled_for)],
              ['Next attempt', stamp(open.next_attempt_at)],
              ['Delivered', stamp(open.delivered_at)],
              ['Dead-lettered', stamp(open.dead_lettered_at)],
              ['Suppressed', stamp(open.suppressed_at)],
            ]}
          />
        ) : null}
        <AdminDisclosure summary="What is not shown here" className="mt-3">
          <p className="text-[11px] text-ink3">
            The message body, dedupe key and unsubscribe link are never returned by the API.
          </p>
        </AdminDisclosure>
      </Sheet>
    </div>
  );
}

function SendsStrip({
  days,
  lifecycle,
}: {
  days: { day: string; count: number }[];
  lifecycle: Record<string, number>;
}) {
  const life = Object.entries(lifecycle);
  if (days.length === 0 && life.length === 0) return null;
  const ordered = [...days].sort((a, b) => a.day.localeCompare(b.day));
  const sent = ordered.reduce((sum, d) => sum + d.count, 0);
  const latest = ordered.at(-1);
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-[color:color-mix(in_srgb,var(--border)_70%,transparent)] px-3 py-1.5 text-[11px] text-ink3">
      {ordered.length > 0 ? (
        <span className="inline-flex items-center gap-2">
          <span>Provider sends</span>
          <BarStrip
            data={ordered.map((d) => d.count)}
            className="h-6 w-28"
            label={`Provider sends per day (${ordered.map((d) => d.day.slice(5)).join(', ')})`}
          />
          <span className="tabular-nums">
            <b className="text-ink2">{sent.toLocaleString()}</b> in {ordered.length}d
            {latest ? (
              <>
                {' '}
                · {latest.day.slice(5)} <b className="text-ink2">{latest.count}</b>
              </>
            ) : null}
          </span>
        </span>
      ) : null}
      {life.length > 0 ? (
        <span className="inline-flex flex-wrap items-center gap-1">
          <span className="me-0.5">Lifecycle (7d)</span>
          {life.map(([k, n]) => (
            <span key={k} className={cn(consoleChrome.badge, 'gap-1')}>
              {k} <b className="tabular-nums text-ink2">{n}</b>
            </span>
          ))}
        </span>
      ) : null}
    </div>
  );
}
