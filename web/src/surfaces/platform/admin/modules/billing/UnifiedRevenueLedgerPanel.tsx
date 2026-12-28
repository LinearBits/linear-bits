import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCwIcon } from 'lucide-react';
import { AdminTable, type AdminColumn } from '@admin/shell/AdminTable';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, ErrorRetry, inputCls, Pager } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import { formatMoney } from '@admin/lib/format';
import { useLatestRequest } from '@admin/lib/latestRequest';
import {
  fetchUnifiedRevenueLedger,
  type UnifiedRevenueRow,
  type UnifiedRevenueTotal,
} from './revenueLedgersApi';
import { PAGE_SIZE, stamp, StatusBadge } from './revenueLedgerPrimitives';

/**
 * Unified revenue reconciliation ledger across both LinearBits Stripe postings
 * (`pad_stripe`) and ERP SaaS subscription invoices (`erp_saas`), backed by
 * `GET /api/admin/billing/unified-ledger` (`billing.unified_revenue_ledger`).
 */
export function UnifiedRevenueLedgerPanel() {
  const searchInput = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<'all' | 'pad_stripe' | 'erp_saas'>('all');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<UnifiedRevenueRow[]>([]);
  const [totals, setTotals] = useState<UnifiedRevenueTotal[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const req = useLatestRequest();

  const load = useCallback(async () => {
    const token = req.begin();
    setLoading(true);
    setError(null);
    const res = await fetchUnifiedRevenueLedger({
      source,
      q,
      start: page * PAGE_SIZE,
      end: (page + 1) * PAGE_SIZE,
    });
    if (!req.isLatest(token)) return;
    setLoading(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setRows(res.data.rows);
    setTotals(res.data.totals);
    setTotal(res.data.total);
  }, [page, q, req, source]);

  useEffect(() => {
    void load();
  }, [load]);

  const columns = useMemo<AdminColumn<UnifiedRevenueRow>[]>(
    () => [
      {
        id: 'source',
        header: 'Source',
        cell: (row) => (
          <span className={consoleChrome.badge}>
            {row.source === 'erp_saas' ? 'ERP SaaS' : 'Pad Stripe'}
          </span>
        ),
      },
      {
        id: 'tenant',
        header: 'Tenant',
        cell: (row) => (
          <span className="block max-w-[12rem] truncate font-medium text-ink">
            {row.tenant_name || row.tenant_id}
          </span>
        ),
      },
      {
        id: 'kind',
        header: 'Entry',
        cell: (row) => <span className="text-ink2">{row.entry_kind}</span>,
      },
      {
        id: 'amount',
        header: 'Amount',
        className: 'text-right tabular-nums',
        cell: (row) => (
          <span
            className={row.amount_minor < 0 ? 'font-semibold text-bad' : 'font-semibold text-ink'}
          >
            {formatMoney(row.amount_minor, { currency: row.currency })}
          </span>
        ),
      },
      {
        id: 'invoice',
        header: 'Invoice / Ref',
        hideBelow: 'md',
        cell: (row) => (
          <span className="font-mono text-[11px] text-ink2">
            {row.erp_invoice_number || row.external_id || '—'}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: (row) => <StatusBadge status={row.status} />,
      },
      {
        id: 'occurred',
        header: 'Occurred',
        className: 'whitespace-nowrap text-ink2',
        cell: (row) => stamp(row.occurred_at),
      },
    ],
    [],
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-y-auto">
      <div className="flex flex-wrap items-center gap-1.5">
        <select
          aria-label="Revenue source"
          value={source}
          onChange={(e) => {
            setSource(e.target.value as 'all' | 'pad_stripe' | 'erp_saas');
            setPage(0);
          }}
          className={cn(inputCls, 'min-h-8 w-auto')}
        >
          <option value="all">All sources</option>
          <option value="pad_stripe">Pad Stripe</option>
          <option value="erp_saas">ERP SaaS</option>
        </select>
        <input
          ref={searchInput}
          type="search"
          aria-label="Filter unified ledger"
          placeholder="Invoice, tenant, Stripe ID…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(0);
          }}
          className={cn(inputCls, 'min-h-8 min-w-0 flex-[1_1_13rem]')}
        />
        <button
          tabIndex={loading ? -1 : 0}
          type="button"
          className={btnCls}
          onClick={() => void load()}
          disabled={loading}
        >
          <RefreshCwIcon
            className={cn('h-3.5 w-3.5', loading && 'animate-spin')}
            aria-hidden="true"
          />
          Refresh
        </button>
        {source !== 'all' || q ? (
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            onClick={() => {
              searchInput.current?.focus();
              setSource('all');
              setQ('');
              setPage(0);
            }}
          >
            Clear filters
          </button>
        ) : null}
        {!error && !loading && totals.length > 0 ? (
          <div className="flex min-w-0 basis-full flex-wrap items-center gap-1.5 border-t border-edge pt-2 tabular-nums [overflow-wrap:anywhere]">
            {totals.map((t) => (
              <span key={`${t.source}:${t.currency}`} className={consoleChrome.badge}>
                {t.source === 'erp_saas' ? 'ERP' : 'Pad'} ·{' '}
                {formatMoney(t.amount_minor, { currency: t.currency })} ({t.count})
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {error ? (
        <ErrorRetry message={error} onRetry={() => void load()} />
      ) : (
        <AdminTable
          label="Unified revenue ledger"
          columns={columns}
          rows={loading ? [] : rows}
          loading={loading}
          empty={
            source !== 'all' || q.trim()
              ? 'No revenue entries match these filters.'
              : 'No unified revenue entries recorded yet.'
          }
          rowKey={(r) => `${r.source}:${r.external_id}:${r.occurred_at}`}
          minWidth="32rem"
          className="min-h-36 rounded-md border border-edge"
        />
      )}
      <Pager
        className="flex flex-wrap gap-1.5"
        page={page}
        pageSize={PAGE_SIZE}
        total={total}
        onPage={setPage}
        disabled={loading}
      />
    </div>
  );
}
