import { countLabel } from '@/lib/utils/plural';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { BellIcon, CheckIcon, Loader2Icon } from 'lucide-react';
import { StatusCode } from '@linearbits/design/ui/TelemetryPrimitives';
import { cn } from '@linearbits/shared/ui/cn';
import type { CsvColumn } from '@admin/lib/csv';
import { AdminTable, type AdminColumn } from '@admin/shell/AdminTable';
import { consoleChrome } from '@admin/shell/console/consoleChrome';
import { btnCls, Pager } from '@admin/shell/forms/adminFormUi';
import { InfoButton } from '@admin/shell/InfoPopover';
import { Sheet } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import {
  acknowledgeSystemAlert,
  alertAcknowledged,
  collectSystemRows,
  fetchSystemAlerts,
  shortProfileId,
  SYSTEM_PAGE_SIZE,
  type AlertRow,
} from './systemApi';
import {
  DetailList,
  ExportCsvButton,
  FilterRow,
  ListFooter,
  SearchBox,
  stamp,
  Unavailable,
  useSystemCsvExport,
  useSystemFetch,
  useSystemParams,
  When,
} from './systemUi';
import { SystemListBody, systemErrorOf } from './SystemListBody';

const ALERT_CSV_COLUMNS: readonly CsvColumn<AlertRow>[] = [
  { header: 'key', value: (row) => row.key },
  { header: 'last_fired_at', value: (row) => row.last_fired_at },
  { header: 'fire_count', value: (row) => row.fire_count },
  { header: 'last_message', value: (row) => row.last_message },
  { header: 'updated_at', value: (row) => row.updated_at },
  { header: 'acknowledged_at', value: (row) => row.acknowledged_at },
  { header: 'acknowledged_by', value: (row) => row.acknowledged_by },
];

/** "by profile 3f2a…9c1d": the acknowledger is a profile id, never an email. */
function acknowledgerLabel(row: AlertRow): string {
  return row.acknowledged_by ? ` by profile ${shortProfileId(row.acknowledged_by)}` : '';
}

/** The acknowledgement as one line, for the sheet and the overview's details. */
export function acknowledgementText(row: AlertRow): string {
  if (alertAcknowledged(row)) return `${stamp(row.acknowledged_at)}${acknowledgerLabel(row)}`;
  if (row.acknowledged_at) {
    return `Fired again since ${stamp(row.acknowledged_at)}${acknowledgerLabel(row)}`;
  }
  return 'Not yet';
}

export function AckBadge({ row }: { row: AlertRow }) {
  if (!alertAcknowledged(row)) {
    return (
      <StatusCode
        code="open"
        tone="warn"
        title={
          row.acknowledged_at
            ? `Fired again after it was acknowledged ${stamp(row.acknowledged_at)}`
            : undefined
        }
      />
    );
  }
  return (
    <StatusCode
      code="acknowledged"
      tone="good"
      title={`Acknowledged ${stamp(row.acknowledged_at)}${acknowledgerLabel(row)}`}
    />
  );
}

export type AckStamp = Pick<AlertRow, 'acknowledged_at' | 'acknowledged_by'>;

/**
 * Lays a fresh acknowledgement over a listed row. Only the two stamps move,
 * and only forward: a refetch that already carries a newer acknowledgement
 * (another owner's) wins, and `last_fired_at` always comes from the list so
 * an alert that fires again after the click reads as open.
 */
export function withAcknowledgement(row: AlertRow, patch: AckStamp | undefined): AlertRow {
  if (!patch?.acknowledged_at) return row;
  const listed = row.acknowledged_at ? Date.parse(row.acknowledged_at) : Number.NaN;
  const patched = Date.parse(patch.acknowledged_at);
  // Instants, not strings: fractional seconds vary in width. An unreadable
  // listed stamp loses to the patch; an unreadable patch is never applied.
  if (Number.isNaN(patched)) return row;
  if (!Number.isNaN(listed) && listed >= patched) return row;
  return { ...row, acknowledged_at: patch.acknowledged_at, acknowledged_by: patch.acknowledged_by };
}

export function AlertsPanel({ reload, onRetry }: { reload: number; onRetry: () => void }) {
  const { toast } = useToast();
  const { params, update, page, setPage } = useSystemParams();
  const q = params.get('q') ?? '';
  const unacknowledged = params.get('unacknowledged') === '1';
  const openId = params.get('open');
  // A successful acknowledge lands its stamps on the listed row (keyed by
  // alert key) so a slow refetch cannot flip the row back to open; the rest
  // of the row, `last_fired_at` included, is always the list's.
  const [acks, setAcks] = useState<Record<string, AckStamp>>({});
  const [ackBusy, setAckBusy] = useState<string | null>(null);
  const load = useCallback(
    () => fetchSystemAlerts({ page, q, unacknowledged }),
    [page, q, unacknowledged],
  );
  const state = useSystemFetch(load, reload);
  const data = state.data;
  // Before migration 308 the route lists alerts but cannot record who saw them.
  const acknowledgements = data?.acknowledgements !== false;
  const rows = useMemo(
    () =>
      (data?.rows ?? [])
        .map((row) => withAcknowledgement(row, acks[row.key]))
        .filter((row) => !unacknowledged || !alertAcknowledged(row)),
    [acks, data?.rows, unacknowledged],
  );
  const open = rows.find((row) => row.key === openId) ?? null;
  const csv = useSystemCsvExport();
  const exportCsv = () =>
    void csv.run({
      what: 'alerts',
      name: 'ops-alerts',
      surface: 'system_alerts',
      filters: { q, unacknowledged },
      columns: ALERT_CSV_COLUMNS,
      collect: () =>
        collectSystemRows((paging) => fetchSystemAlerts({ ...paging, q, unacknowledged })),
    });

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

  const columns = useMemo<AdminColumn<AlertRow>[]>(
    () => [
      {
        id: 'fired',
        header: 'Last fired',
        cell: (row) => <When iso={row.last_fired_at} />,
        className: 'whitespace-nowrap',
      },
      {
        id: 'key',
        header: 'Alert',
        cell: (row) => <span className="font-mono text-[11px] text-ink">{row.key}</span>,
      },
      { id: 'count', header: 'Fired', align: 'right', cell: (row) => row.fire_count },
      {
        id: 'message',
        header: 'Last message',
        cell: (row) => (
          <span className="line-clamp-1 max-w-[28rem]" title={row.last_message}>
            {row.last_message || '—'}
          </span>
        ),
      },
      ...(acknowledgements
        ? [{ id: 'ack', header: 'Seen', cell: (row: AlertRow) => <AckBadge row={row} /> }]
        : []),
      {
        id: 'actions',
        header: 'Actions',
        align: 'right',
        cell: (row) =>
          !acknowledgements ? (
            <span className="text-ink3" title="Acknowledgements need migration 308">
              —
            </span>
          ) : alertAcknowledged(row) ? (
            <span className="text-ink3">—</span>
          ) : (
            <button
              tabIndex={0}
              type="button"
              className={cn(btnCls, '!min-h-7 !px-2 !py-0.5')}
              disabled={ackBusy !== null}
              aria-label={`Acknowledge ${row.key}`}
              onClick={(event) => {
                event.stopPropagation();
                void acknowledge(row);
              }}
            >
              {ackBusy === row.key ? (
                <Loader2Icon className="h-3 w-3 animate-spin" aria-hidden="true" />
              ) : (
                <CheckIcon className="h-3 w-3" aria-hidden="true" />
              )}
              Acknowledge
            </button>
          ),
      },
    ],
    [ackBusy, acknowledge, acknowledgements],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <FilterRow label="Filter ops alerts">
        <SearchBox
          label="Search alert key or message"
          placeholder="Alert key or message…"
          value={q}
          onCommit={(value) => update({ q: value || null })}
        />
        <label
          className={cn(
            'flex min-h-8 items-center gap-1.5 text-[11px] text-ink2',
            !acknowledgements && 'cursor-not-allowed opacity-60',
          )}
          title={
            acknowledgements
              ? undefined
              : 'Acknowledgements are not recorded in this database yet (migration 308).'
          }
        >
          <input
            type="checkbox"
            checked={unacknowledged && acknowledgements}
            disabled={!acknowledgements}
            onChange={(event) => update({ unacknowledged: event.target.checked ? '1' : null })}
            className="size-3.5 accent-[var(--accent)]"
          />
          Unacknowledged only
        </label>
        {!acknowledgements ? (
          <span className="text-[11px] text-ink3" role="note">
            Acknowledgements need migration 308.
          </span>
        ) : null}
        <ExportCsvButton
          label="Export alerts CSV"
          busy={csv.busy}
          disabled={!data || !data.available || data.total === 0}
          onClick={exportCsv}
        />
        <span className="ms-auto">
          <InfoButton
            label="How alerts are stored"
            align="end"
            info={{
              title: 'How alerts are stored',
              summary:
                'One row per alert key, overwritten on every firing: the count, the last message and the last time it fired.',
              note: 'An alert that fires again after it was acknowledged reads as open again.',
            }}
          />
        </span>
      </FilterRow>
      <SystemListBody
        state={{ status: state.status, error: systemErrorOf(state), hasData: data !== null }}
        onRetry={onRetry}
      >
        {data && !data.available ? (
          <Unavailable what="Ops alerts" />
        ) : data ? (
          <>
            {data.total === 0 && !q && !unacknowledged ? (
              <div className={cn(consoleChrome.empty, 'm-3')} role="status">
                <p className="font-semibold text-good">No alert has fired</p>
                <p>
                  5xx spikes, failing probes and a Stripe backlog page the operator and land here.
                </p>
              </div>
            ) : (
              <AdminTable
                label="Ops alerts"
                rows={rows}
                columns={columns}
                rowKey={(row) => row.key}
                onRowClick={(row) => update({ open: row.key }, false)}
                activeKey={openId}
                loading={state.status === 'loading'}
                empty={
                  unacknowledged ? 'Every alert is acknowledged.' : 'No alerts match this search.'
                }
                minWidth="40rem"
              />
            )}
            <ListFooter total={data.total}>
              <Pager
                page={page}
                pageSize={SYSTEM_PAGE_SIZE}
                total={data.total}
                onPage={setPage}
                disabled={state.status === 'loading'}
              />
            </ListFooter>
          </>
        ) : null}
      </SystemListBody>
      <Sheet
        open={open !== null}
        onClose={() => update({ open: null }, false)}
        icon={BellIcon}
        title={open ? open.key : 'Alert'}
        {...(open ? { description: `Fired ${countLabel(open.fire_count, 'time')}` } : {})}
      >
        {open ? (
          <DetailList
            items={[
              [
                'Alert key',
                <span key="k" className="font-mono">
                  {open.key}
                </span>,
              ],
              ['Times fired', open.fire_count],
              ['Last fired', stamp(open.last_fired_at)],
              ['Updated', stamp(open.updated_at)],
              ...(acknowledgements
                ? ([['Acknowledged', acknowledgementText(open)]] as [string, ReactNode][])
                : []),
              [
                'Last message',
                <span key="m" className="whitespace-pre-wrap">
                  {open.last_message || '—'}
                </span>,
              ],
            ]}
          />
        ) : null}
        {open && acknowledgements && !alertAcknowledged(open) ? (
          <button
            tabIndex={0}
            type="button"
            className={cn(btnCls, 'mt-3')}
            disabled={ackBusy !== null}
            onClick={() => void acknowledge(open)}
          >
            <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" /> Acknowledge
          </button>
        ) : null}
      </Sheet>
    </div>
  );
}
