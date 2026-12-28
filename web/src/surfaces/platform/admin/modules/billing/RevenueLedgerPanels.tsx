import { useCallback, useMemo } from 'react';
import { AlertTriangleIcon, UsersIcon } from 'lucide-react';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { AdminTable, type AdminColumn, type AdminTableDetail } from '@admin/shell/AdminTable';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { InfoButton } from '@admin/shell/InfoPopover';
import { StatCard, TrendLine } from '@admin/shell/StatCard';
import { consoleChrome } from '@admin/shell/console';
import { Pager } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import { downloadCsv } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import { LedgerSearchBox } from './LedgerSearchBox';
import {
  fetchPastDueQueue,
  fetchPayingSeries,
  walkLedger,
  type PastDueRow,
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
  SHORT_DATE,
  stamp,
  StatusBadge,
  useCsvExport,
  useLedgerParams,
  usePagedLedger,
  when,
} from './revenueLedgerPrimitives';

export { RefundsLedgerPanel } from './RefundsLedgerPanel';
export { SubscriptionEventsPanel } from './SubscriptionEventsPanel';
export { UnifiedRevenueLedgerPanel } from './UnifiedRevenueLedgerPanel';

// ---------------------------------------------------------------------------
// Dunning queue
// ---------------------------------------------------------------------------

const PAST_DUE_KEYS = ['pastdue_q'] as const;

/**
 * `/api/admin/billing/past-due` takes no `q`, so the search narrows the rows
 * on screen (and the export's walk) in the browser, by email, name, id or plan.
 */
export function matchesPastDue(row: PastDueRow, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return [row.email, row.display_name, row.profile_id, row.plan_id].some((field) =>
    field.toLowerCase().includes(needle),
  );
}

export function PastDueQueuePanel({
  onOpenCustomer,
  canOpenAccounts = false,
}: {
  onOpenCustomer?: (id: string) => void;
  /** Adds "Open in Accounts" to a record's sidebar (Users view grant). */
  canOpenAccounts?: boolean;
}) {
  const [filters, setFilters] = useLedgerParams(PAST_DUE_KEYS);
  const q = filters.pastdue_q;
  const fetchPage = useCallback(
    (paging: { start: number; end: number }) => fetchPastDueQueue(paging),
    [],
  );
  const { page, setPage, data, loading, error, load } = usePagedLedger(fetchPage, '');
  const visibleRows = useMemo(
    () => (data?.rows ?? []).filter((row) => matchesPastDue(row, q)),
    [data?.rows, q],
  );
  const csv = useCsvExport();

  const exportCsv = () =>
    void csv.run(
      'past-due subscribers',
      async () => {
        const walked = await walkLedger((paging) => fetchPastDueQueue(paging));
        if (!walked.ok) return walked;
        const rows = walked.data.rows.filter((row) => matchesPastDue(row, q));
        return { ...walked, data: { ...walked.data, rows } };
      },
      (count) => recordConsoleExport('revenue_past_due', count, { q }),
      (rows) =>
        downloadCsv(
          'past-due',
          [
            { header: 'profile_id', value: (r: PastDueRow) => r.profile_id },
            { header: 'email', value: (r) => r.email },
            { header: 'display_name', value: (r) => r.display_name },
            { header: 'plan_id', value: (r) => r.plan_id },
            { header: 'billing_interval', value: (r) => r.billing_interval },
            { header: 'current_period_end', value: (r) => r.current_period_end },
            { header: 'past_due_since', value: (r) => r.past_due_since },
            { header: 'days_overdue', value: (r) => r.days_overdue },
            {
              header: 'grace_days_remaining',
              value: (r) => r.grace_days_remaining ?? Math.max(0, 14 - r.days_overdue),
            },
            { header: 'has_stripe_customer', value: (r) => r.has_stripe_customer },
          ],
          rows,
        ),
    );

  const columns = useMemo<AdminColumn<PastDueRow>[]>(
    () => [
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
        id: 'plan',
        header: 'Plan',
        hideBelow: 'md',
        cell: (row) => [row.plan_id || '—', row.billing_interval].filter(Boolean).join(' · '),
      },
      {
        id: 'period',
        header: 'Period end',
        cell: (row) => (
          <span className="whitespace-nowrap">{stamp(row.current_period_end, SHORT_DATE)}</span>
        ),
      },
      {
        id: 'overdue',
        header: 'Overdue',
        align: 'right',
        cell: (row) => {
          const graceLeft = row.grace_days_remaining ?? Math.max(0, 14 - row.days_overdue);
          return (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span
                className={cn('font-semibold', row.days_overdue >= 7 ? 'text-bad' : 'text-warn')}
              >
                {row.days_overdue}d
              </span>
              <span
                className={cn(
                  'rounded-full border px-1.5 py-0.5 text-[10px] font-medium',
                  graceLeft <= 3 ? 'border-bad/40 text-bad' : 'border-edge text-ink3',
                )}
              >
                {graceLeft}d grace
              </span>
            </span>
          );
        },
      },
      {
        id: 'since',
        header: 'Past due since',
        hideBelow: 'lg',
        cell: (row) => (
          <span className="whitespace-nowrap text-ink3">
            {row.past_due_since ? stamp(row.past_due_since, SHORT_DATE) : 'not logged'}
          </span>
        ),
      },
    ],
    [onOpenCustomer],
  );

  const detail = useMemo<AdminTableDetail<PastDueRow>>(
    () => ({
      icon: AlertTriangleIcon,
      title: customerLabel,
      subtitle: (row) => `${row.days_overdue} day${row.days_overdue === 1 ? '' : 's'} overdue`,
      badges: (row) => (
        <>
          <StatusBadge status="past_due" />
          {row.plan_id ? <span className={consoleChrome.badge}>{row.plan_id}</span> : null}
        </>
      ),
      render: (row) => (
        <>
          <AdminDetailSection
            title="Renewal"
            fields={[
              {
                label: 'Plan',
                value: [row.plan_id, row.billing_interval].filter(Boolean).join(' · ') || null,
              },
              { label: 'Period ended', value: when(row.current_period_end) },
              { label: 'Past due since', value: when(row.past_due_since) ?? 'Not logged' },
              {
                label: 'Overdue',
                value: (
                  <span
                    className={cn(
                      'font-semibold',
                      row.days_overdue >= 7 ? 'text-bad' : 'text-warn',
                    )}
                  >
                    {row.days_overdue} day{row.days_overdue === 1 ? '' : 's'}
                  </span>
                ),
              },
              {
                label: 'Grace remaining',
                value: `${row.grace_days_remaining ?? Math.max(0, 14 - row.days_overdue)} day(s) of 14d window`,
              },
              {
                label: 'Stripe customer',
                value: row.has_stripe_customer ? 'Yes' : 'No — nothing to retry',
              },
              { label: 'Profile ID', value: <Mono>{row.profile_id}</Mono> },
            ]}
          />
          <p className="text-[11px] leading-4 text-ink3">
            Stripe keeps retrying the card; the decline reason lives in Stripe. Open the customer
            for their payments, credits and plan.
          </p>
        </>
      ),
      actions: (row) => (
        <CustomerActions
          profileId={row.profile_id}
          canOpenAccounts={canOpenAccounts}
          copy={{ label: 'Copy profile ID', text: row.profile_id }}
        />
      ),
    }),
    [canOpenAccounts],
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-y-auto">
      <div className="flex flex-wrap items-end gap-1.5">
        <LedgerSearchBox
          label="Search past due"
          value={q}
          placeholder="Email, name, id or plan"
          onSubmit={(value) => setFilters({ pastdue_q: value })}
        />
        <ExportButton
          label="Export past-due CSV"
          busy={csv.busy || loading}
          disabled={!data || data.total === 0}
          onClick={exportCsv}
        />
        <RefreshIcon label="Refresh past-due queue" busy={loading} onClick={() => void load()} />
        <InfoButton
          label="About the past-due queue"
          icon={AlertTriangleIcon}
          align="end"
          info={{
            title: 'Past due',
            summary:
              'Renewals Stripe is retrying, oldest first — the dunning queue. The decline reason lives in Stripe.',
            points: [
              'Click a row for the renewal’s dates and Stripe state; the customer opens in Override for payments and credits.',
              'Search matches email, name, profile id or plan on the loaded page.',
              'CSV exports the whole queue through the same search, recorded in the audit log first.',
            ],
            note: 'An account with no Stripe customer has nothing for Stripe to retry.',
          }}
        />
      </div>
      {q ? (
        <p className="text-[11px] text-ink3">
          Search narrows the loaded page in the browser; the queue itself is not searched.
        </p>
      ) : null}
      <LedgerFrame
        loading={loading}
        error={error}
        hasData={data !== null}
        onRetry={() => void load()}
      >
        <p className={consoleChrome.metaLabel}>
          {(data?.total ?? 0).toLocaleString()} past due
          {q ? ` · ${visibleRows.length} on this page match` : ''}
        </p>
        <AdminTable
          label="Past-due subscribers"
          rows={visibleRows}
          columns={columns}
          rowKey={(row) => row.profile_id}
          loading={loading}
          minWidth="24rem"
          className="min-h-36 rounded-md border border-edge"
          detail={detail}
          {...(onOpenCustomer
            ? { onRowClick: (row: PastDueRow) => onOpenCustomer(row.profile_id) }
            : {})}
          empty={q ? 'No past-due subscriber on this page matches.' : 'No renewals are failing.'}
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

// ---------------------------------------------------------------------------
// Paying-account trend
// ---------------------------------------------------------------------------

const TREND_DAYS = 90;

/**
 * Daily paying (active) accounts over 90 days, reconstructed server-side from
 * the subscription event log. Accounts, not money: nothing stores what each
 * account paid on each past day.
 */
export function PayingTrend() {
  const trendQuery = useAccountQuery(
    accountQuery(
      ['admin', 'billing', 'paying-series', TREND_DAYS],
      async () => {
        const res = await fetchPayingSeries(TREND_DAYS);
        if (!res.ok) throw new Error(res.error || 'Trend unavailable');
        return res.data;
      },
      { staleTime: 0 },
    ),
  );
  const series = trendQuery.data ?? null;
  const error = trendQuery.error ? trendQuery.error.message || 'Trend unavailable' : '';
  if (error) {
    return (
      <p role="status" className="text-[11px] text-ink3">
        Paying-account trend unavailable: {error}
      </p>
    );
  }
  const info = {
    summary:
      'Accounts on an active paid subscription each day, rebuilt from the subscription event log.',
    note: 'Accounts, not money: nothing stores what each account paid on each past day.',
  };
  if (!series) {
    return (
      <StatCard label="Paying accounts" value="" loading icon={UsersIcon} tone="good" info={info} />
    );
  }
  const values = series.points.map((p) => p.paying);
  const first = values[0] ?? series.current;
  const change = series.current - first;
  return (
    <StatCard
      label="Paying accounts"
      value={series.current.toLocaleString()}
      sub={`Active subscriptions over the last ${series.days} days`}
      icon={UsersIcon}
      tone="good"
      delta={{ value: change, label: `${series.days}d` }}
      info={info}
    >
      {values.length > 1 ? (
        <TrendLine
          data={values}
          tone="good"
          className="h-10 w-full"
          label={`Paying accounts per day, last ${series.days} days`}
        />
      ) : (
        <p className="text-[11px] text-ink3">No trend data yet</p>
      )}
    </StatCard>
  );
}
