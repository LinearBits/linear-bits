import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { CheckIcon, Loader2Icon, WebhookIcon } from 'lucide-react';
import { DataInput } from '@linearbits/design/ui/DataInput';
import { TimestampInfo } from '@linearbits/design/ui/TelemetryPrimitives';
import { cn } from '@linearbits/shared/ui/cn';
import type { CsvColumn } from '@admin/lib/csv';
import { AdminTable, type AdminColumn } from '@admin/shell/AdminTable';
import { consoleChrome } from '@admin/shell/console/consoleChrome';
import { btnCls, Pager } from '@admin/shell/forms/adminFormUi';
import { AdminDisclosure } from '@admin/shell/InfoPopover';
import { Sheet } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import {
  collectSystemRows,
  dismissSystemWebhook,
  fetchSystemWebhooks,
  SYSTEM_PAGE_SIZE,
  WEBHOOK_STATUSES,
  type WebhookProvider,
  type WebhookRow,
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

/**
 * How long a Stripe 'processing' claim is live (server stripeWebhookClaimLease).
 * Past it the handler that took it died, and the event can be dismissed.
 */
const WEBHOOK_CLAIM_LEASE_MS = 15 * 60_000;

/** A Stripe event an owner may dismiss: failed, or stuck processing past its claim lease. */
function webhookDismissable(row: WebhookRow): boolean {
  if (row.status === 'failed') return true;
  if (row.status !== 'processing' || !row.processed_at) return false;
  return Date.now() - Date.parse(row.processed_at) > WEBHOOK_CLAIM_LEASE_MS;
}

/** A failed or stuck event an owner dismissed: unchanged, no longer paging. */
function webhookDismissed(row: WebhookRow): boolean {
  return (row.status === 'failed' || row.status === 'processing') && !!row.dismissed_at;
}

function dismissalText(row: WebhookRow): string {
  if (!webhookDismissed(row)) return '—';
  return `${stamp(row.dismissed_at)}${row.dismissed_by ? ` by ${row.dismissed_by}` : ''}`;
}

const WEBHOOK_COLUMNS: AdminColumn<WebhookRow>[] = [
  {
    id: 'at',
    header: 'Last handled',
    cell: (row) => <When iso={row.processed_at} />,
    className: 'whitespace-nowrap',
  },
  {
    id: 'status',
    header: 'Status',
    cell: (row) => (
      <span className="inline-flex flex-wrap items-center gap-1">
        <StatusBadge status={row.status} />
        {webhookDismissed(row) ? (
          <span className={consoleChrome.badge} title={`Dismissed ${dismissalText(row)}`}>
            dismissed
          </span>
        ) : null}
      </span>
    ),
  },
  {
    id: 'type',
    header: 'Type',
    cell: (row) => <span className="font-mono text-[11px] text-ink">{row.event_type || '—'}</span>,
  },
  {
    id: 'id',
    header: 'Event id',
    cell: (row) => (
      <span className="block max-w-[16rem] truncate font-mono text-[11px]">{row.event_id}</span>
    ),
  },
  {
    id: 'error',
    header: 'Error',
    hideBelow: 'lg',
    cell: (row) =>
      row.error ? (
        <span className="line-clamp-1 max-w-[20rem] text-bad" title={row.error}>
          {row.error}
        </span>
      ) : (
        <span className="text-ink3">—</span>
      ),
  },
];

const WEBHOOK_CSV_COLUMNS: readonly CsvColumn<WebhookRow>[] = [
  { header: 'event_id', value: (row) => row.event_id },
  { header: 'provider', value: (row) => row.provider },
  { header: 'event_type', value: (row) => row.event_type },
  { header: 'status', value: (row) => row.status },
  { header: 'error', value: (row) => row.error },
  { header: 'processed_at', value: (row) => row.processed_at },
  { header: 'dismissed_at', value: (row) => row.dismissed_at },
  { header: 'dismissed_by', value: (row) => row.dismissed_by },
];

export function WebhooksPanel({ reload, onRetry }: { reload: number; onRetry: () => void }) {
  const { params, update, page, setPage } = useSystemParams();
  const provider: WebhookProvider = params.get('provider') === 'resend' ? 'resend' : 'stripe';
  const q = params.get('q') ?? '';
  const status = params.get('status') ?? '';
  const openId = params.get('open');
  const load = useCallback(
    () => fetchSystemWebhooks({ provider, page, q, status }),
    [provider, page, q, status],
  );
  const state = useSystemFetch(load, reload);
  const { toast } = useToast();
  // A dismissal lands on the listed row without a refetch, like an alert
  // acknowledgement does.
  const [dismissals, setDismissals] = useState<
    Record<string, Pick<WebhookRow, 'dismissed_at' | 'dismissed_by'>>
  >({});
  const [dismissBusy, setDismissBusy] = useState<string | null>(null);
  const rows = useMemo(
    () =>
      (state.data?.rows ?? []).map((row) => {
        const patch = dismissals[row.event_id];
        if (!patch || !webhookDismissable(row) || row.dismissed_at) return row;
        // A failure after the click cleared that dismissal on the server, and
        // this one pages again: the stale stamp must not hide it.
        const failedAt = row.processed_at ? Date.parse(row.processed_at) : Number.NaN;
        const dismissedAt = patch.dismissed_at ? Date.parse(patch.dismissed_at) : Number.NaN;
        if (!Number.isNaN(failedAt) && !Number.isNaN(dismissedAt) && failedAt > dismissedAt) {
          return row;
        }
        return { ...row, ...patch };
      }),
    [state.data, dismissals],
  );
  const data = state.data ? { ...state.data, rows } : null;
  const open = rows.find((row) => row.event_id === openId) ?? null;
  const summary = Object.entries(data?.summary ?? {});
  const dismiss = useCallback(
    async (row: WebhookRow) => {
      setDismissBusy(row.event_id);
      try {
        const res = await dismissSystemWebhook(row.event_id);
        if (!res.ok) {
          toast(res.error || `Could not dismiss ${row.event_id}`, 'bad');
          return;
        }
        const { dismissed_at, dismissed_by } = res.data;
        setDismissals((current) => ({
          ...current,
          [row.event_id]: { dismissed_at, dismissed_by },
        }));
        toast(`Dismissed ${row.event_id}. It no longer pages.`, 'good');
      } finally {
        setDismissBusy(null);
      }
    },
    [toast],
  );
  const csv = useSystemCsvExport();
  const exportCsv = () =>
    void csv.run({
      what: 'webhook events',
      name: `${provider}-webhooks`,
      surface: 'system_webhooks',
      filters: { provider, q, status },
      columns: WEBHOOK_CSV_COLUMNS,
      collect: () =>
        collectSystemRows((paging) => fetchSystemWebhooks({ ...paging, provider, q, status })),
    });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <FilterRow label="Filter webhook events">
        <FilterSelect
          label="Provider"
          value={provider}
          options={[
            { value: 'stripe', label: 'Stripe' },
            { value: 'resend', label: 'Resend' },
          ]}
          onChange={(value) =>
            update({ provider: value === 'resend' ? 'resend' : null, status: null })
          }
        />
        <SearchBox
          label="Search event id or type"
          placeholder="Event id or type…"
          value={q}
          onCommit={(value) => update({ q: value || null })}
        />
        <FilterSelect
          label="Status"
          value={status}
          allLabel="All statuses"
          options={WEBHOOK_STATUSES[provider].map((s) => ({ value: s, label: s }))}
          onChange={(value) => update({ status: value || null })}
        />
        <ExportCsvButton
          label="Export webhooks CSV"
          busy={csv.busy}
          disabled={!data || !data.available || data.total === 0}
          onClick={exportCsv}
        />
        {summary.length > 0 ? (
          <div className="ms-auto flex flex-wrap items-center gap-1">
            <span className="text-[10px] uppercase tracking-[0.08em] text-ink3">7d</span>
            {summary.map(([s, n]) => (
              <span key={s} className="inline-flex items-center gap-1">
                <StatusBadge status={s} />
                <span className="text-[11px] tabular-nums text-ink2">{n}</span>
              </span>
            ))}
          </div>
        ) : null}
      </FilterRow>
      <SystemListBody
        state={{ status: state.status, error: systemErrorOf(state), hasData: data !== null }}
        onRetry={onRetry}
      >
        {data && !data.available ? (
          <Unavailable
            what={provider === 'stripe' ? 'Stripe webhook receipts' : 'Resend webhook receipts'}
            detail={
              provider === 'resend'
                ? 'Resend receipts live with the Jobs service; this database no longer carries them.'
                : undefined
            }
          />
        ) : data ? (
          <>
            <AdminTable
              label={provider === 'stripe' ? 'Stripe webhook events' : 'Resend webhook events'}
              rows={data.rows}
              columns={WEBHOOK_COLUMNS}
              rowKey={(row) => row.event_id}
              onRowClick={(row) => update({ open: row.event_id }, false)}
              activeKey={openId}
              loading={state.status === 'loading'}
              empty="No events match these filters."
              minWidth="40rem"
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
          </>
        ) : null}
      </SystemListBody>
      <Sheet
        open={open !== null}
        onClose={() => update({ open: null }, false)}
        icon={WebhookIcon}
        title={open ? open.event_type || 'Webhook event' : 'Webhook event'}
        {...(open ? { description: open.event_id } : {})}
      >
        {open ? (
          <DetailList
            items={[
              ['Provider', open.provider === 'resend' ? 'Resend' : 'Stripe'],
              ['Status', <StatusBadge key="s" status={open.status} />],
              [
                'Event id',
                <DataInput
                  key="id"
                  readOnly
                  mono
                  copy
                  aria-label="Event id"
                  value={open.event_id}
                />,
              ],
              ['Type', open.event_type || '—'],
              [
                'Last handled',
                open.processed_at ? (
                  <TimestampInfo value={open.processed_at} displayAs="local" />
                ) : (
                  '—'
                ),
              ],
              ['Error', open.error || '—'],
              ...(webhookDismissable(open) && provider === 'stripe'
                ? ([['Dismissed', dismissalText(open)]] as [string, ReactNode][])
                : []),
            ]}
          />
        ) : null}
        {open && webhookDismissable(open) && provider === 'stripe' && !open.dismissed_at ? (
          <div className="mt-3 flex flex-col gap-1.5">
            <p className="text-[11px] text-ink3">
              A failed event, or one stuck processing after its handler died, pages once a day until
              it is processed. Dismiss it once you have handled it another way, for example when
              Stripe can no longer resend it. It stays listed here, and pages again if it fails
              again.
            </p>
            <button
              tabIndex={0}
              type="button"
              className={cn(btnCls, 'self-start')}
              disabled={dismissBusy !== null}
              onClick={() => void dismiss(open)}
            >
              {dismissBusy === open.event_id ? (
                <Loader2Icon className="h-3 w-3 animate-spin" aria-hidden="true" />
              ) : (
                <CheckIcon className="h-3 w-3" aria-hidden="true" />
              )}
              Dismiss
            </button>
          </div>
        ) : null}
        <AdminDisclosure summary="What is not shown here" className="mt-3">
          <p className="text-[11px] text-ink3">
            The ledger keeps one timestamp per event, overwritten when it is processed. Payloads and
            claim tokens are never returned by the API.
          </p>
        </AdminDisclosure>
      </Sheet>
    </div>
  );
}
