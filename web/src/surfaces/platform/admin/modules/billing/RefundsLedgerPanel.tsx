import { useCallback, useMemo } from 'react';
import { ReceiptTextIcon } from 'lucide-react';
import { AdminTable, type AdminColumn, type AdminTableDetail } from '@admin/shell/AdminTable';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { consoleChrome } from '@admin/shell/console';
import { Field, inputCls, Pager } from '@admin/shell/forms/adminFormUi';
import { downloadCsv } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import { formatMoney } from '@admin/lib/format';
import { LedgerSearchBox } from './LedgerSearchBox';
import {
  fetchRefundLedger,
  walkLedger,
  type RefundCurrencyTotal,
  type RefundLedgerRow,
} from './revenueLedgersApi';
import {
  CustomerActions,
  CustomerCell,
  customerLabel,
  ExportButton,
  LedgerFrame,
  Mono,
  PAGE_SIZE,
  RefreshIcon,
  stamp,
  StatusBadge,
  useCsvExport,
  useLedgerParams,
  usePagedLedger,
  when,
} from './revenueLedgerPrimitives';

const REFUND_KEYS = ['refunds_q', 'refunds_since'] as const;

function refundTotalsLine(totals: RefundCurrencyTotal[], total: number): string {
  if (!total) return '0 refunds';
  const money = totals
    .map((t) => formatMoney(t.amount_cents, { currency: t.currency || 'usd' }))
    .join(' + ');
  return `${total.toLocaleString()} refund${total === 1 ? '' : 's'} · ${money}`;
}

export function RefundsLedgerPanel({
  onOpenCustomer,
  canOpenAccounts = false,
}: {
  onOpenCustomer?: (id: string) => void;
  /** Adds "Open in Accounts" to a record's sidebar (Users view grant). */
  canOpenAccounts?: boolean;
}) {
  const [filters, setFilters] = useLedgerParams(REFUND_KEYS);
  const q = filters.refunds_q;
  const since = filters.refunds_since;
  const fetchPage = useCallback(
    (paging: { start: number; end: number }) =>
      fetchRefundLedger({ q, ...(since ? { since } : {}), ...paging }),
    [q, since],
  );
  const { page, setPage, data, loading, error, load } = usePagedLedger(
    fetchPage,
    JSON.stringify([q, since]),
  );
  const csv = useCsvExport();

  const columns = useMemo<AdminColumn<RefundLedgerRow>[]>(
    () => [
      {
        id: 'created',
        header: 'Date',
        cell: (row) => <span className="whitespace-nowrap text-ink3">{stamp(row.created_at)}</span>,
      },
      {
        id: 'customer',
        header: 'Customer',
        cell: (row) => (
          <CustomerCell
            email={row.email}
            name={row.display_name}
            profileId={row.profile_id}
            openable={Boolean(onOpenCustomer)}
          />
        ),
      },
      {
        id: 'amount',
        header: 'Amount',
        align: 'right',
        cell: (row) => (
          <span className="font-semibold text-ink">
            {formatMoney(row.amount_cents, { currency: row.currency || 'usd' })}
          </span>
        ),
      },
      {
        id: 'reason',
        header: 'Reason',
        hideBelow: 'md',
        cell: (row) => (
          <span className="block max-w-[14rem] truncate" title={row.note || row.reason}>
            {row.reason || '—'}
            {row.note ? (
              <span className="block truncate text-[10px] text-ink3">{row.note}</span>
            ) : null}
          </span>
        ),
      },
      { id: 'status', header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
      {
        id: 'actor',
        header: 'By',
        hideBelow: 'lg',
        cell: (row) => <span className="text-ink3">{row.actor_email || '—'}</span>,
      },
    ],
    [onOpenCustomer],
  );

  const detail = useMemo<AdminTableDetail<RefundLedgerRow>>(
    () => ({
      icon: ReceiptTextIcon,
      title: customerLabel,
      subtitle: (row) =>
        `${formatMoney(row.amount_cents, { currency: row.currency || 'usd' })} refund · ${stamp(row.created_at)}`,
      badges: (row) => <StatusBadge status={row.status} />,
      render: (row) => (
        <>
          <AdminDetailSection
            title="Refund"
            fields={[
              {
                label: 'Amount',
                value: formatMoney(row.amount_cents, { currency: row.currency || 'usd' }),
              },
              { label: 'Reason', value: row.reason || null },
              ...(row.note ? [{ label: 'Note', value: row.note, wide: true }] : []),
              { label: 'Issued by', value: row.actor_email || null },
              { label: 'When', value: when(row.created_at) },
            ]}
          />
          <AdminDetailSection
            title="References"
            fields={[
              {
                label: 'Stripe refund',
                value: row.stripe_refund_id ? <Mono>{row.stripe_refund_id}</Mono> : null,
              },
              {
                label: 'Stripe charge',
                value: row.stripe_charge_id ? <Mono>{row.stripe_charge_id}</Mono> : null,
              },
              { label: 'Refund ID', value: <Mono>{row.id}</Mono> },
              { label: 'Profile ID', value: row.profile_id ? <Mono>{row.profile_id}</Mono> : null },
            ]}
          />
        </>
      ),
      actions: (row) => (
        <CustomerActions
          profileId={row.profile_id}
          canOpenAccounts={canOpenAccounts}
          copy={{ label: 'Copy Stripe refund ID', text: row.stripe_refund_id }}
        />
      ),
    }),
    [canOpenAccounts],
  );

  const exportCsv = () =>
    void csv.run(
      'refunds',
      () =>
        walkLedger((paging) => fetchRefundLedger({ q, ...(since ? { since } : {}), ...paging })),
      (count) => recordConsoleExport('revenue_refunds', count, { q, since }),
      (rows) =>
        downloadCsv(
          'refunds',
          [
            { header: 'created_at', value: (r: RefundLedgerRow) => r.created_at },
            { header: 'email', value: (r) => r.email },
            { header: 'profile_id', value: (r) => r.profile_id },
            { header: 'amount_cents', value: (r) => r.amount_cents },
            { header: 'currency', value: (r) => r.currency },
            { header: 'reason', value: (r) => r.reason },
            { header: 'note', value: (r) => r.note },
            { header: 'status', value: (r) => r.status },
            { header: 'actor_email', value: (r) => r.actor_email },
            { header: 'stripe_refund_id', value: (r) => r.stripe_refund_id },
            { header: 'stripe_charge_id', value: (r) => r.stripe_charge_id },
          ],
          rows,
        ),
    );

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-y-auto">
      <div className="flex flex-wrap items-end gap-1.5">
        <LedgerSearchBox
          label="Search refunds"
          value={q}
          placeholder="Email, operator or Stripe id"
          onSubmit={(value) => setFilters({ refunds_q: value })}
        />
        <Field label="Since" className="min-w-0 max-w-full">
          <input
            className={inputCls}
            type="date"
            value={since}
            onChange={(event) => setFilters({ refunds_since: event.target.value })}
          />
        </Field>
        <ExportButton
          label="Export refunds CSV"
          busy={csv.busy || loading}
          disabled={!data || data.total === 0}
          onClick={exportCsv}
        />
        <RefreshIcon label="Refresh refunds" busy={loading} onClick={() => void load()} />
      </div>
      <LedgerFrame
        loading={loading}
        error={error}
        hasData={data !== null}
        onRetry={() => void load()}
      >
        <p className={consoleChrome.metaLabel}>
          {refundTotalsLine(data?.totals ?? [], data?.total ?? 0)}
        </p>
        <AdminTable
          label="Refund ledger"
          rows={data?.rows ?? []}
          columns={columns}
          rowKey={(row) => row.id}
          loading={loading}
          minWidth="30rem"
          className="min-h-36 rounded-md border border-edge"
          detail={detail}
          {...(onOpenCustomer
            ? {
                onRowClick: (row: RefundLedgerRow) => {
                  if (row.profile_id) onOpenCustomer(row.profile_id);
                },
              }
            : {})}
          empty={q || since ? 'No refunds match.' : 'No refunds have been issued.'}
        />
        <Pager
          className="flex flex-wrap gap-1.5"
          page={page}
          pageSize={PAGE_SIZE}
          total={data?.total ?? 0}
          onPage={setPage}
          disabled={loading}
        />
      </LedgerFrame>
    </div>
  );
}
