import { useCallback, useMemo } from 'react';
import { ActivityIcon } from 'lucide-react';
import { AdminTable, type AdminColumn, type AdminTableDetail } from '@admin/shell/AdminTable';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { consoleChrome } from '@admin/shell/console';
import { Field, inputCls, Pager } from '@admin/shell/forms/adminFormUi';
import { downloadCsv } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import { LedgerSearchBox } from './LedgerSearchBox';
import {
  fetchSubscriptionEvents,
  walkLedger,
  type SubscriptionEventRow,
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
          const detailText = eventDetail(row);
          return (
            <span className="block max-w-[16rem] truncate text-ink3" title={detailText}>
              {detailText || '—'}
            </span>
          );
        },
      },
    ],
    [onOpenCustomer],
  );

  const detail = useMemo<AdminTableDetail<SubscriptionEventRow>>(
    () => ({
      icon: ActivityIcon,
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
