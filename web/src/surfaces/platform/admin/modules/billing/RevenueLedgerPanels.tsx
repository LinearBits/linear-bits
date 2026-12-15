import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Activity,
  AlertTriangle,
  Download,
  ReceiptText,
  RefreshCw,
  UserRound,
  Users,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { type FetchResult } from '@linearbits/shared/api/client';
import { AdminTable, type AdminColumn, type AdminTableDetail } from '@admin/shell/AdminTable';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { InfoButton } from '@admin/shell/InfoPopover';
import { GuardedLink } from '@admin/shell/navigationGuard';
import { StatCard, TrendLine } from '@admin/shell/StatCard';
import { consoleChrome } from '@admin/shell/console';
import {
  btnCls,
  ErrorRetry,
  Field,
  inputCls,
  LoadingLine,
  Pager,
} from '@admin/shell/forms/adminFormUi';
import { useToast } from '@admin/shell/ToastProvider';
import { cn } from '@admin/lib/cn';
import { downloadCsv } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import { formatDateTime, formatMoney, stampedTime } from '@admin/lib/format';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { CopyTextButton } from './CopyTextButton';
import { LedgerSearchBox } from './LedgerSearchBox';
import {
  fetchPastDueQueue,
  fetchPayingSeries,
  fetchRefundLedger,
  fetchSubscriptionEvents,
  fetchUnifiedRevenueLedger,
  LEDGER_EXPORT_CAP,
  walkLedger,
  type PastDueRow,
  type PayingSeries,
  type RefundCurrencyTotal,
  type RefundLedgerRow,
  type SubscriptionEventRow,
  type UnifiedRevenueRow,
  type UnifiedRevenueTotal,
} from './revenueLedgersApi';

const PAGE_SIZE = 50;

const SHORT_DATE_TIME: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
};
const SHORT_DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };

function stamp(iso: string | null | undefined, options = SHORT_DATE_TIME): string {
  return iso ? formatDateTime(iso, options) : '—';
}

/** "3h ago · Oct 20, 2026, 10:00 AM" for the sidebar, or nothing. */
function when(iso: string | null | undefined): string | null {
  return iso ? stampedTime(iso) || iso : null;
}

/** Stripe's status vocabulary, toned by what it means for revenue. */
function statusTone(status: string): string {
  switch (status) {
    case 'active':
      return 'border-[color:color-mix(in_srgb,var(--good)_40%,transparent)] text-good';
    case 'trialing':
    case 'comp':
      return 'border-[color:color-mix(in_srgb,var(--accent)_40%,transparent)] text-accent';
    case 'past_due':
    case 'unpaid':
    case 'incomplete_expired':
    case 'failed':
      return 'border-[color:color-mix(in_srgb,var(--bad)_40%,transparent)] text-bad';
    case 'canceled':
    case 'cancel_intent':
    case 'pending':
      return 'border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] text-warn';
    default:
      return '';
  }
}

function StatusBadge({ status }: { status: string }) {
  return <span className={cn(consoleChrome.badge, statusTone(status))}>{status || 'none'}</span>;
}

/**
 * The customer cell: a real button so keyboard users can open the account too.
 * It has no click handler of its own on purpose — its click reaches the row,
 * which opens the customer and the details sidebar together, once.
 */
function CustomerCell({
  email,
  name,
  profileId,
  openable,
}: {
  email: string;
  name: string;
  profileId: string;
  openable: boolean;
}) {
  const label = email || name || profileId || 'Deleted account';
  const body = (
    <>
      <span className="line-clamp-2 font-medium text-ink [overflow-wrap:anywhere]" title={label}>
        {label}
      </span>
      {name && email ? (
        <span className="line-clamp-2 text-[11px] text-ink3 [overflow-wrap:anywhere]">{name}</span>
      ) : null}
    </>
  );
  if (!openable || !profileId) return <div className="max-w-[16rem]">{body}</div>;
  return (
    <button
      type="button"
      className="block max-w-[16rem] rounded text-left outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]"
      aria-label={`Open billing for ${label}`}
    >
      {body}
    </button>
  );
}

function customerLabel(row: { email: string; display_name: string; profile_id: string }): string {
  return row.email || row.display_name || row.profile_id || 'Deleted account';
}

function Mono({ children }: { children: ReactNode }) {
  return <span className="break-all font-mono text-[11px]">{children}</span>;
}

/** Sidebar actions every ledger record shares: the account link and its id. */
function CustomerActions({
  profileId,
  canOpenAccounts,
  copy,
}: {
  profileId: string;
  canOpenAccounts: boolean;
  copy?: { label: string; text: string } | undefined;
}) {
  return (
    <>
      {copy?.text ? <CopyTextButton label={copy.label} text={copy.text} /> : null}
      {canOpenAccounts && profileId ? (
        <GuardedLink to={`/admin/users?open=${encodeURIComponent(profileId)}`} className={btnCls}>
          <UserRound className="h-3.5 w-3.5" aria-hidden="true" /> Open in Accounts
        </GuardedLink>
      ) : null}
    </>
  );
}

/** URL-backed filter state: each panel owns a prefix so panels never collide. */
function useLedgerParams<K extends string>(keys: readonly K[]) {
  const [params, setParams] = useSearchParams();
  const values = useMemo(() => {
    const out = {} as Record<K, string>;
    for (const key of keys) out[key] = params.get(key) ?? '';
    return out;
    // `keys` is a module constant at every call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);
  const set = useCallback(
    (patch: Partial<Record<K, string>>) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(patch) as [K, string | undefined][]) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );
  return [values, set] as const;
}

/** One page of a ledger, re-fetched whenever the filter key or page changes. */
function usePagedLedger<T extends { rows: unknown[]; total: number }>(
  fetchPage: (paging: { start: number; end: number }) => Promise<FetchResult<T>>,
  filterKey: string,
) {
  const [page, setPage] = useState(0);
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const request = useLatestRequest();
  const [pagedKey, setPagedKey] = useState(filterKey);
  if (pagedKey !== filterKey) {
    setPagedKey(filterKey);
    setPage(0);
  }
  const load = useCallback(async () => {
    const mine = request.begin();
    setLoading(true);
    const start = page * PAGE_SIZE;
    const res = await fetchPage({ start, end: start + PAGE_SIZE });
    if (!request.isLatest(mine)) return;
    setLoading(false);
    if (!res.ok) {
      setError(res.error || 'Could not load the ledger');
      return;
    }
    if (page > 0 && start >= res.data.total) {
      setPage(Math.max(0, Math.ceil(res.data.total / PAGE_SIZE) - 1));
      return;
    }
    setError('');
    setData(res.data);
  }, [fetchPage, page, request]);
  useEffect(() => {
    void load();
  }, [load]);
  return { page, setPage, data, loading, error, load };
}

function LedgerFrame({
  loading,
  error,
  hasData,
  onRetry,
  children,
}: {
  loading: boolean;
  error: string;
  hasData: boolean;
  onRetry: () => void;
  children: ReactNode;
}) {
  if (loading && !hasData) return <LoadingLine>Loading…</LoadingLine>;
  if (error && !hasData) return <ErrorRetry message={error} onRetry={onRetry} />;
  return (
    <>
      {error ? <ErrorRetry layout="banner" message={error} onRetry={onRetry} /> : null}
      {children}
    </>
  );
}

function ExportButton({
  label,
  busy,
  disabled,
  onClick,
}: {
  label: string;
  busy: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={btnCls}
      disabled={busy || disabled}
      onClick={onClick}
      aria-label={label}
    >
      <Download className="h-3 w-3" aria-hidden="true" /> CSV
    </button>
  );
}

function RefreshIcon({
  label,
  busy,
  onClick,
}: {
  label: string;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className={btnCls} disabled={busy} onClick={onClick} aria-label={label}>
      <RefreshCw className={cn('h-3 w-3', busy && 'animate-spin')} aria-hidden="true" />
    </button>
  );
}

function useCsvExport() {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async <Row,>(
      what: string,
      walk: () => Promise<FetchResult<{ rows: Row[]; total: number; capped: boolean }>>,
      record: (rows: number) => Promise<void>,
      write: (rows: Row[]) => void,
    ) => {
      setBusy(true);
      try {
        const res = await walk();
        if (!res.ok) {
          toast(res.error || `Could not export ${what}`, 'bad');
          return;
        }
        if (res.data.rows.length === 0) {
          toast(`No ${what} match the current filters.`, 'info');
          return;
        }
        // The audit row first: an export the server could not record is not
        // produced at all.
        try {
          await record(res.data.rows.length);
        } catch (err) {
          toast(err instanceof Error ? err.message : `Could not export ${what}`, 'bad');
          return;
        }
        write(res.data.rows);
        toast(
          res.data.capped
            ? `Exported the newest ${res.data.rows.length.toLocaleString()} of ${res.data.total.toLocaleString()} ${what} (cap ${LEDGER_EXPORT_CAP.toLocaleString()}). Narrow the filter for the rest.`
            : `Exported ${res.data.rows.length.toLocaleString()} ${what}`,
          res.data.capped ? 'info' : 'good',
        );
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );
  return { busy, run };
}

// ---------------------------------------------------------------------------
// Refunds
// ---------------------------------------------------------------------------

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
      icon: ReceiptText,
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

// ---------------------------------------------------------------------------
// Subscription events
// ---------------------------------------------------------------------------

const EVENT_KEYS = ['events_type', 'events_q'] as const;

/** The statuses the webhook writes, offered before the server has said which exist. */
const KNOWN_EVENT_TYPES = ['active', 'trialing', 'past_due', 'canceled', 'cancel_intent'];

function eventDetail(row: SubscriptionEventRow): string {
  const parts = [row.cancel_reason, row.save_offer && `offer: ${row.save_offer}`, row.cancel_note];
  return parts.filter(Boolean).join(' · ');
}

export function SubscriptionEventsPanel({
  onOpenCustomer,
  canOpenAccounts = false,
}: {
  onOpenCustomer?: (id: string) => void;
  /** Adds "Open in Accounts" to a record's sidebar (Users view grant). */
  canOpenAccounts?: boolean;
}) {
  const [filters, setFilters] = useLedgerParams(EVENT_KEYS);
  const type = filters.events_type || 'all';
  const q = filters.events_q;
  const fetchPage = useCallback(
    (paging: { start: number; end: number }) => fetchSubscriptionEvents({ type, q, ...paging }),
    [q, type],
  );
  const { page, setPage, data, loading, error, load } = usePagedLedger(
    fetchPage,
    JSON.stringify([type, q]),
  );
  const typeOptions = useMemo(() => {
    const set = new Set([...KNOWN_EVENT_TYPES, ...(data?.types ?? [])]);
    if (type !== 'all') set.add(type);
    return ['all', ...[...set].sort()];
  }, [data?.types, type]);
  const csv = useCsvExport();

  const exportCsv = () =>
    void csv.run(
      'events',
      () => walkLedger((paging) => fetchSubscriptionEvents({ type, q, ...paging })),
      (count) =>
        recordConsoleExport('revenue_events', count, { type: type === 'all' ? '' : type, q }),
      (rows) =>
        downloadCsv(
          'subscription-events',
          [
            { header: 'id', value: (r: SubscriptionEventRow) => r.id },
            { header: 'created_at', value: (r) => r.created_at },
            { header: 'email', value: (r) => r.email },
            { header: 'profile_id', value: (r) => r.profile_id },
            { header: 'status', value: (r) => r.status },
            { header: 'previous_status', value: (r) => r.previous_status },
            { header: 'plan_id', value: (r) => r.plan_id },
            { header: 'previous_plan', value: (r) => r.previous_plan },
            { header: 'stripe_subscription_id', value: (r) => r.stripe_subscription_id },
            { header: 'cancel_reason', value: (r) => r.cancel_reason },
            { header: 'cancel_note', value: (r) => r.cancel_note },
            { header: 'save_offer', value: (r) => r.save_offer },
          ],
          rows,
        ),
    );

  const columns = useMemo<AdminColumn<SubscriptionEventRow>[]>(
    () => [
      {
        id: 'created',
        header: 'When',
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
        id: 'transition',
        header: 'Transition',
        cell: (row) => (
          <span className="inline-flex flex-wrap items-center gap-1">
            {row.previous_status ? (
              <>
                <StatusBadge status={row.previous_status} />
                <span aria-label="to" className="text-ink3">
                  →
                </span>
              </>
            ) : null}
            <StatusBadge status={row.status} />
          </span>
        ),
      },
      {
        id: 'plan',
        header: 'Plan',
        hideBelow: 'md',
        cell: (row) =>
          row.previous_plan && row.previous_plan !== row.plan_id
            ? `${row.previous_plan} → ${row.plan_id || '—'}`
            : row.plan_id || '—',
      },
      {
        id: 'detail',
        header: 'Detail',
        hideBelow: 'lg',
        cell: (row) => {
          const detail = eventDetail(row);
          return (
            <span className="block max-w-[16rem] truncate text-ink3" title={detail}>
              {detail || '—'}
            </span>
          );
        },
      },
    ],
    [onOpenCustomer],
  );

  const detail = useMemo<AdminTableDetail<SubscriptionEventRow>>(
    () => ({
      icon: Activity,
      title: customerLabel,
      subtitle: (row) => `Subscription event · ${stamp(row.created_at)}`,
      badges: (row) => (
        <>
          {row.previous_status ? (
            <>
              <StatusBadge status={row.previous_status} />
              <span aria-label="to" className="text-ink3">
                →
              </span>
            </>
          ) : null}
          <StatusBadge status={row.status} />
        </>
      ),
      render: (row) => (
        <>
          <AdminDetailSection
            title="Change"
            fields={[
              { label: 'Status', value: row.status || null },
              { label: 'Was', value: row.previous_status || null },
              { label: 'Plan', value: row.plan_id || null },
              ...(row.previous_plan && row.previous_plan !== row.plan_id
                ? [{ label: 'Previous plan', value: row.previous_plan }]
                : []),
              { label: 'When', value: when(row.created_at) },
            ]}
          />
          {row.cancel_reason || row.cancel_note || row.save_offer ? (
            <AdminDetailSection
              title="Cancellation"
              fields={[
                { label: 'Reason', value: row.cancel_reason || null },
                { label: 'Save offer', value: row.save_offer || null },
                ...(row.cancel_note ? [{ label: 'Note', value: row.cancel_note, wide: true }] : []),
              ]}
            />
          ) : null}
          <AdminDetailSection
            title="References"
            fields={[
              {
                label: 'Stripe subscription',
                value: row.stripe_subscription_id ? (
                  <Mono>{row.stripe_subscription_id}</Mono>
                ) : null,
              },
              { label: 'Event ID', value: <Mono>{row.id}</Mono> },
              { label: 'Profile ID', value: row.profile_id ? <Mono>{row.profile_id}</Mono> : null },
            ]}
          />
        </>
      ),
      actions: (row) => (
        <CustomerActions
          profileId={row.profile_id}
          canOpenAccounts={canOpenAccounts}
          copy={{ label: 'Copy subscription ID', text: row.stripe_subscription_id }}
        />
      ),
    }),
    [canOpenAccounts],
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-y-auto">
      <div className="flex flex-wrap items-end gap-1.5">
        <Field label="Event type" className="min-w-0 max-w-full">
          <select
            className={inputCls}
            value={type}
            onChange={(event) =>
              setFilters({ events_type: event.target.value === 'all' ? '' : event.target.value })
            }
          >
            {typeOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </Field>
        <LedgerSearchBox
          label="Search events"
          value={q}
          placeholder="Email, plan or subscription id"
          onSubmit={(value) => setFilters({ events_q: value })}
        />
        <ExportButton
          label="Export events CSV"
          busy={csv.busy || loading}
          disabled={!data || data.total === 0}
          onClick={exportCsv}
        />
        <RefreshIcon label="Refresh events" busy={loading} onClick={() => void load()} />
      </div>
      <LedgerFrame
        loading={loading}
        error={error}
        hasData={data !== null}
        onRetry={() => void load()}
      >
        <p className={consoleChrome.metaLabel}>
          {(data?.total ?? 0).toLocaleString()} event{data?.total === 1 ? '' : 's'}
        </p>
        <AdminTable
          label="Subscription events"
          rows={data?.rows ?? []}
          columns={columns}
          rowKey={(row) => String(row.id)}
          loading={loading}
          minWidth="30rem"
          className="min-h-36 rounded-md border border-edge"
          detail={detail}
          {...(onOpenCustomer
            ? {
                onRowClick: (row: SubscriptionEventRow) => {
                  if (row.profile_id) onOpenCustomer(row.profile_id);
                },
              }
            : {})}
          empty={type !== 'all' || q ? 'No events match.' : 'No subscription events recorded yet.'}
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
      icon: AlertTriangle,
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
          icon={AlertTriangle}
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
  const [series, setSeries] = useState<PayingSeries | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    void fetchPayingSeries(TREND_DAYS).then((res) => {
      if (!live) return;
      if (res.ok) {
        setSeries(res.data);
        setError('');
      } else {
        setError(res.error || 'Trend unavailable');
      }
    });
    return () => {
      live = false;
    };
  }, []);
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
      <StatCard label="Paying accounts" value="" loading icon={Users} tone="good" info={info} />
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
      icon={Users}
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
        <button type="button" className={btnCls} onClick={() => void load()} disabled={loading}>
          <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} aria-hidden="true" />
          Refresh
        </button>
        {source !== 'all' || q ? (
          <button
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
