import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import {
  ActivityIcon,
  AlertTriangleIcon,
  CoinsIcon,
  CreditCardIcon,
  DownloadIcon,
  HourglassIcon,
  PackageIcon,
  PiggyBankIcon,
  ReceiptTextIcon,
  RefreshCwIcon,
  UserRoundIcon,
  UsersIcon,
} from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { fetchBillingCatalog } from '@linearbits/shared/api/billingApi';
import { type Profile } from '@linearbits/shared/api/types';
import { getAdminUser, listAdminUsers } from '@linearbits/shared/api/adminUsersApi';
import { type BillingPlan, type CreditPack } from '@linearbits/shared/billing/types';
import {
  AdminConsoleCanvas,
  consoleChrome,
  type AdminChannelDef,
  type AdminLayoutPreset,
} from '@admin/shell/console';
import {
  btnCls,
  ErrorRetry,
  Field,
  inputCls,
  LoadingLine,
  Pager,
  primaryBtnCls,
} from '@admin/shell/forms/adminFormUi';
import {
  useAdminModulePermission,
  useAdminPermission,
  useIsPlatformOwner,
} from '@admin/shell/useAdminPermission';
import { GuardedLink, useGuardedAction } from '@admin/shell/navigationGuard';
import { AdminTable, type AdminColumn, type AdminTableDetail } from '@admin/shell/AdminTable';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { StatCard, StatGrid } from '@admin/shell/StatCard';
import { useToast } from '@admin/shell/ToastProvider';
import {
  fetchAdminMetrics,
  mrrTileCaption,
  nonUsdRefundNote,
  type AdminMetrics,
} from '@admin/modules/dashboard/metricsApi';
import { UserBillingPanel } from './UserBillingPanel';
import { describeUserLookupError, USERS_GRANT_NOTICE } from './usersGrantNotice';
import { usePlanOptions } from './usePlanOptions';
import { fetchCreditPacksResult } from './billingCatalogApi';
import { cn } from '@admin/lib/cn';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { formatMoney, stampedTime } from '@admin/lib/format';
import { downloadCsv } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import {
  PastDueQueuePanel,
  PayingTrend,
  RefundsLedgerPanel,
  SubscriptionEventsPanel,
  UnifiedRevenueLedgerPanel,
} from './RevenueLedgerPanels';
import { fetchSubscriberExport, SUBSCRIBER_EXPORT_CAP } from './revenueLedgersApi';
import { CopyTextButton } from '@admin/shell/CopyTextButton';
import { recordCardClass, useDetailRows } from '@admin/shell/detail/useDetailRows';

const PAGE_SIZE = 50;

/**
 * What `profiles.subscription_status` actually holds: Stripe's own subscription
 * status (billing/stripe_sync.go stores `string(sub.Status)`) plus the console's
 * manual `comp` / `none`. Same set the revenue SQL counts in
 * internal/admin/ops_metrics.go — not a vocabulary invented here.
 */
const STATUS_OPTIONS = [
  'all',
  'active',
  'trialing',
  'past_due',
  'comp',
  'canceled',
  'none',
] as const;

const CHANNELS: AdminChannelDef[] = [
  { kind: 'money', label: 'Money', icon: PiggyBankIcon, accent: '#34d399', weight: 0.8 },
  {
    kind: 'subscribers',
    label: 'Subscribers',
    icon: UsersIcon,
    accent: '#fbbf24',
    weight: 1.2,
    fill: true,
  },
  {
    kind: 'override',
    label: 'Override',
    icon: CreditCardIcon,
    accent: '#34d399',
    weight: 1.1,
    fill: true,
  },
  {
    kind: 'catalog',
    label: 'Catalog',
    icon: PackageIcon,
    accent: '#38bdf8',
    weight: 0.9,
    fill: true,
  },
  {
    kind: 'pastdue',
    label: 'Past due',
    icon: AlertTriangleIcon,
    accent: '#f87171',
    weight: 0.8,
    fill: true,
  },
  {
    kind: 'refunds',
    label: 'Refunds',
    icon: ReceiptTextIcon,
    accent: '#fb923c',
    weight: 1.1,
    fill: true,
  },
  { kind: 'events', label: 'Events', icon: ActivityIcon, accent: '#a78bfa', weight: 1, fill: true },
  {
    kind: 'unified',
    label: 'Unified Ledger',
    icon: ReceiptTextIcon,
    accent: '#22c55e',
    weight: 1.2,
    fill: true,
  },
];

const PRESETS: AdminLayoutPreset[] = [
  {
    id: 'overview',
    label: 'Overview',
    columns: [
      { kinds: ['money', 'subscribers'], weight: 0.34 },
      { kinds: ['override'], weight: 0.36 },
      { kinds: ['pastdue', 'catalog'], weight: 0.3 },
    ],
    info: {
      summary:
        'Revenue at a glance beside the working surface: the money cards, the subscriber list, the open customer’s billing, and the dunning queue.',
      points: [
        'Pick a subscriber (or a past-due row) to load their billing in Override and their record in the details sidebar.',
        'Money cards come from the ops metrics the dashboard uses; Paying accounts is a 90-day series.',
        'Catalog mirrors what the public pricing page serves right now.',
      ],
      note: 'Platform owner only. Plan overrides, credits, refunds and grants are audited.',
    },
  },
  {
    id: 'ledgers',
    label: 'Ledgers',
    columns: [
      { kinds: ['unified', 'refunds', 'events'], weight: 0.58 },
      { kinds: ['pastdue', 'override'], weight: 0.42 },
    ],
    info: {
      summary:
        'The cross-customer ledgers: every refund, every subscription status change, and the renewals Stripe is retrying.',
      points: [
        'Search and filter each ledger; the filters live in the URL.',
        'Click a row for its Stripe ids and notes in the details sidebar; the customer opens in Override.',
        'Each ledger exports CSV for its current filter (up to 5,000 rows), audited first.',
      ],
      note: 'Refund totals are per currency; a regional refund is never added to a USD sum.',
    },
  },
  {
    id: 'ops',
    label: 'Catalog',
    columns: [
      { kinds: ['catalog', 'money'], weight: 0.45 },
      { kinds: ['subscribers', 'override'], weight: 0.55 },
    ],
    info: {
      summary:
        'The live plans and credit packs next to the money cards — for checking what customers are offered while working an account.',
      points: [
        'Plans and packs here are read-only; Edit in Billing Catalog changes them.',
        'Each list refreshes on its own, so a catalog edit one route away shows up without a reload.',
      ],
    },
  },
  {
    id: 'focus',
    label: 'Overrides',
    columns: [{ kinds: ['subscribers', 'override'], weight: 1 }],
    info: {
      summary:
        'Just the subscriber list and the billing editor, full width — for working through customer billing one account at a time.',
      points: [
        'Search by email, filter by plan or subscription status; Past due is one click.',
        'Override changes the plan, status and period with a confirmation; credits, refunds and grants live in the same panel.',
        'CSV exports the filtered subscribers (needs the Accounts view grant too).',
      ],
      note: 'Unsaved override drafts ask before you switch customers or leave.',
    },
  },
];

export function BillingWorkbench() {
  const location = useLocation();
  const [rows, setRows] = useState<Profile[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Profile | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  // Typing is free; the email is committed by Enter or the Search button. Keyed
  // off a revision so re-submitting the same text still re-runs the query.
  const [appliedSearch, setAppliedSearch] = useState({ email: '', revision: 0 });
  // The unsubmitted email lives here, not in SubscriberFilters' state alone:
  // collapsing the panel unmounts the form, and the text must survive that. A
  // ref, so a keystroke still re-renders only the form.
  const emailDraftRef = useRef('');
  const [planFilter, setPlanFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const isOwner = useIsPlatformOwner();
  // The admin catalog route is CanViewBillingCatalog — a separate module grant
  // from billing. Asking for it without that grant 403s and silently drops the
  // plan filter back to the hardcoded trio (no new plans, retired ones still
  // offered), so fall back to the public catalog instead.
  const canReadAdminCatalog = useAdminModulePermission('billing-catalog', 'view');
  // The customer list is /api/admin/users — the Accounts module's route. Without
  // the Users grant it can only 403, so say which grant to ask for up front
  // rather than firing a request (and a Retry) that is refused every time.
  const canListUsers = useAdminModulePermission('users', 'view');
  const { planIds, assignablePlanIds } = usePlanOptions(canReadAdminCatalog ? 'admin' : 'public');
  const detailRequestRef = useRef(0);
  const listReq = useLatestRequest();
  const guardAction = useGuardedAction();

  const load = useCallback(async () => {
    const reqId = listReq.begin();
    if (!canListUsers) {
      setLoading(false);
      return;
    }
    let movingToAvailablePage = false;
    setLoading(true);
    setListError('');
    try {
      const start = page * PAGE_SIZE;
      const { rows: list, total: t } = await listAdminUsers({
        start,
        end: start + PAGE_SIZE,
        ...(appliedSearch.email ? { email: appliedSearch.email } : {}),
        ...(planFilter === 'all' ? {} : { plan_id: planFilter }),
        ...(statusFilter === 'all' ? {} : { subscription_status: statusFilter }),
      });
      if (!listReq.isLatest(reqId)) return;
      // An override can move the last subscriber off a filtered page; step back
      // to the last page that exists instead of an empty "No subscribers match".
      if (page > 0 && start >= t) {
        movingToAvailablePage = true;
        setPage(Math.max(0, Math.ceil(t / PAGE_SIZE) - 1));
        return;
      }
      setRows(list);
      setTotal(t);
    } catch (err) {
      if (!listReq.isLatest(reqId)) return;
      setRows([]);
      setTotal(0);
      setListError(describeUserLookupError(err, 'Failed to load users'));
    } finally {
      if (listReq.isLatest(reqId) && !movingToAvailablePage) setLoading(false);
    }
  }, [appliedSearch, canListUsers, listReq, page, planFilter, statusFilter]);

  // Back to page one in the same render as the filter change; reset from an effect,
  // `load` would first fire for the old page.
  const filterKey = JSON.stringify([planFilter, statusFilter]);
  const [pagedFilterKey, setPagedFilterKey] = useState(filterKey);
  if (pagedFilterKey !== filterKey) {
    setPagedFilterKey(filterKey);
    setPage(0);
  }

  useEffect(() => {
    void load();
  }, [load]);

  const applySearch = useCallback((email: string) => {
    setPage(0);
    setAppliedSearch((current) => ({ email, revision: current.revision + 1 }));
  }, []);

  const selectedIdRef = useRef<string | null>(null);
  const openUser = useCallback(async (id: string) => {
    const requestId = ++detailRequestRef.current;
    // Re-opening the subscriber already on screen is a refresh, not a selection:
    // blanking it would tear down the editor (and the payments list) mid-task.
    const switching = selectedIdRef.current !== id;
    selectedIdRef.current = id;
    setSelectedId(id);
    if (switching) setDetail(null);
    setDetailError('');
    setDetailLoading(switching);
    try {
      const user = await getAdminUser(id);
      if (requestId !== detailRequestRef.current) return;
      if (!user) {
        setDetail(null);
        setDetailError('Subscriber could not be loaded.');
      } else {
        setDetail(user);
      }
    } catch (err) {
      if (requestId !== detailRequestRef.current) return;
      setDetailError(describeUserLookupError(err, 'Failed to load subscriber'));
    } finally {
      if (requestId === detailRequestRef.current) setDetailLoading(false);
    }
  }, []);

  const requestOpenUser = useCallback(
    (id: string) => {
      guardAction(() => void openUser(id));
    },
    [guardAction, openUser],
  );

  const handledOpenId = useRef<string | null>(null);
  const requestedOpenId = new URLSearchParams(location.search).get('open');
  useEffect(() => {
    // Act on ?open= only when its value changes (a new deep link), not when
    // selectedId changes — otherwise a manual list click re-runs this and reverts the
    // selection back to the (never-cleared) deep-linked id. Keyed on the value, not
    // the whole query: the ledger panels keep their filters in the URL too, and a
    // filter edit must not re-open (and re-prompt for) the deep-linked account.
    if (handledOpenId.current === requestedOpenId) return;
    handledOpenId.current = requestedOpenId;
    if (requestedOpenId) requestOpenUser(requestedOpenId);
  }, [requestedOpenId, requestOpenUser]);

  const { toast } = useToast();
  const [exporting, setExporting] = useState(false);
  const exportSubscribers = useCallback(async () => {
    setExporting(true);
    try {
      const filters = {
        ...(appliedSearch.email ? { email: appliedSearch.email } : {}),
        ...(planFilter === 'all' ? {} : { plan_id: planFilter }),
        ...(statusFilter === 'all' ? {} : { subscription_status: statusFilter }),
      };
      const { rows: all, total: count, capped } = await fetchSubscriberExport(filters);
      // The audit row first: if the server refuses to record the export, no
      // file is produced (the throw lands in the catch below as a toast).
      await recordConsoleExport('revenue_subscribers', all.length, filters);
      downloadCsv(
        'subscribers',
        [
          { header: 'id', value: (u: Profile) => u.id },
          { header: 'email', value: (u) => u.email ?? '' },
          { header: 'display_name', value: (u) => u.display_name },
          { header: 'plan_id', value: (u) => u.plan_id ?? 'free' },
          { header: 'subscription_status', value: (u) => u.subscription_status?.trim() || 'none' },
          { header: 'current_period_end', value: (u) => u.current_period_end ?? '' },
          { header: 'created_at', value: (u) => u.created_at },
        ],
        all,
      );
      toast(
        capped
          ? `Exported the first ${all.length.toLocaleString()} of ${count.toLocaleString()} subscribers (cap ${SUBSCRIBER_EXPORT_CAP.toLocaleString()}). Narrow the filter for the rest.`
          : `Exported ${all.length.toLocaleString()} subscribers`,
        capped ? 'info' : 'good',
      );
    } catch (err) {
      toast(describeUserLookupError(err, 'Could not export subscribers'), 'bad');
    } finally {
      setExporting(false);
    }
  }, [appliedSearch, planFilter, statusFilter, toast]);

  const subscriberColumns = useMemo<AdminColumn<Profile>[]>(
    () => [
      {
        id: 'subscriber',
        header: 'Subscriber',
        // No click handler of its own: the click reaches the row, which opens
        // the subscriber in Override and their record in the sidebar, once.
        cell: (u) => (
          <button
            tabIndex={0}
            type="button"
            className={cn(
              'block w-full max-w-[18rem] rounded text-left font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]',
              selectedId === u.id ? 'text-accent' : 'text-ink',
            )}
            aria-label={'Open billing for ' + (u.email ?? u.display_name ?? u.id)}
          >
            <span className="block truncate" title={u.email ?? u.display_name}>
              {u.email ?? u.display_name}
            </span>
            {u.display_name && u.email ? (
              <span className="block truncate text-[10px] font-normal text-ink3">
                {u.display_name}
              </span>
            ) : null}
          </button>
        ),
      },
      { id: 'plan', header: 'Plan', cell: (u) => u.plan_id ?? 'free' },
      {
        id: 'subscription',
        header: 'Subscription',
        cell: (u) => <span className="text-ink3">{u.subscription_status?.trim() || 'none'}</span>,
      },
    ],
    [selectedId],
  );

  // Override (the editor) sits in a console column, not on the right, so the
  // record itself opens in the details sidebar beside it.
  const subscriberDetail = useMemo<AdminTableDetail<Profile>>(
    () => ({
      icon: CreditCardIcon,
      title: (u) => u.email ?? u.display_name,
      subtitle: (u) => (u.email && u.display_name ? u.display_name : 'Subscriber'),
      badges: (u) => (
        <>
          <span className={consoleChrome.badge}>{u.plan_id ?? 'free'}</span>
          <span className={consoleChrome.badge}>{u.subscription_status?.trim() || 'none'}</span>
          {u.account_status === 'suspended' ? (
            <span
              className={cn(
                consoleChrome.badge,
                'border-[color:color-mix(in_srgb,var(--bad)_40%,transparent)] text-bad',
              )}
            >
              suspended
            </span>
          ) : null}
        </>
      ),
      render: (u) => (
        <>
          <AdminDetailSection
            title="Subscription"
            fields={[
              { label: 'Plan', value: u.plan_id ?? 'free' },
              { label: 'Status', value: u.subscription_status?.trim() || 'none' },
              {
                label: 'Period ends',
                value: u.current_period_end ? stampedTime(u.current_period_end) : null,
              },
            ]}
          />
          <AdminDetailSection
            title="Account"
            fields={[
              { label: 'Name', value: u.display_name || null },
              { label: 'Email', value: u.email ?? null },
              { label: 'Account', value: u.account_status ?? 'active' },
              { label: 'Joined', value: u.created_at ? stampedTime(u.created_at) : null },
              { label: 'Profile ID', value: <span className="break-all font-mono">{u.id}</span> },
            ]}
          />
          <p className="text-[11px] leading-4 text-ink3">
            Plan changes, credits, refunds and grants for this customer are in the Override panel.
          </p>
        </>
      ),
      actions: (u) => (
        <>
          <CopyTextButton label="Copy ID" text={u.id} />
          {canListUsers ? (
            <GuardedLink to={`/admin/users?open=${encodeURIComponent(u.id)}`} className={btnCls}>
              <UserRoundIcon className="h-3.5 w-3.5" aria-hidden="true" /> Open in Accounts
            </GuardedLink>
          ) : null}
        </>
      ),
    }),
    [canListUsers],
  );

  const renderPanel = useCallback(
    (kind: string): ReactNode => {
      switch (kind) {
        case 'subscribers':
          if (!canListUsers) {
            return (
              <p role="status" className={consoleChrome.empty}>
                {USERS_GRANT_NOTICE}
              </p>
            );
          }
          return (
            <div className="flex h-full min-h-0 flex-col gap-2 overflow-y-auto">
              <SubscriberFilters
                emailDraft={emailDraftRef}
                planIds={planIds}
                planFilter={planFilter}
                statusFilter={statusFilter}
                onPlanFilterChange={setPlanFilter}
                onStatusFilterChange={setStatusFilter}
                onSearch={applySearch}
              />
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <p className={consoleChrome.metaLabel}>
                  {total
                    ? `${page * PAGE_SIZE + 1}–${Math.min((page + 1) * PAGE_SIZE, total)} of ${total}`
                    : '0 subscribers'}
                </p>
                <button
                  tabIndex={0}
                  type="button"
                  className={btnCls}
                  disabled={exporting || loading || total === 0}
                  onClick={() => void exportSubscribers()}
                  aria-label="Export subscribers CSV"
                >
                  <DownloadIcon className="h-3 w-3" aria-hidden="true" /> CSV
                </button>
              </div>
              {loading ? (
                <LoadingLine>Loading subscribers…</LoadingLine>
              ) : listError ? (
                // The list is the module's only entry to every refund and plan
                // change, and Prev/Next are both disabled at total 0 — without a
                // retry here a transient failure stranded the whole workflow.
                <ErrorRetry layout="banner" message={listError} onRetry={() => void load()} />
              ) : rows.length === 0 ? (
                <p className={consoleChrome.empty}>No subscribers match.</p>
              ) : (
                <AdminTable
                  label="Subscriber directory"
                  rows={rows}
                  columns={subscriberColumns}
                  rowKey={(u) => u.id}
                  activeKey={selectedId}
                  onRowClick={(u) => requestOpenUser(u.id)}
                  detail={subscriberDetail}
                  minWidth="30rem"
                  className="min-h-40 rounded-xl border border-edge"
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
        case 'override':
          // The billing, credit and token reads are billing view access, so a
          // read-only operator gets the same panel with every write left out.
          if (detailLoading) return <LoadingLine as="p">Loading subscriber…</LoadingLine>;
          if (detailError) {
            return selectedId ? (
              <ErrorRetry message={detailError} onRetry={() => void openUser(selectedId)} />
            ) : (
              <p role="alert" className="text-xs text-bad">
                {detailError}
              </p>
            );
          }
          if (!detail) return <p className={consoleChrome.empty}>Select a subscriber</p>;
          return (
            <UserBillingPanel
              key={detail.id}
              user={detail}
              assignablePlanIds={assignablePlanIds}
              onUpdated={() => {
                void openUser(detail.id);
                void load();
              }}
            />
          );
        case 'money':
          return <MoneyPanel />;
        case 'pastdue':
          return (
            <PastDueQueuePanel onOpenCustomer={requestOpenUser} canOpenAccounts={canListUsers} />
          );
        case 'refunds':
          return (
            <RefundsLedgerPanel onOpenCustomer={requestOpenUser} canOpenAccounts={canListUsers} />
          );
        case 'events':
          return (
            <SubscriptionEventsPanel
              onOpenCustomer={requestOpenUser}
              canOpenAccounts={canListUsers}
            />
          );
        case 'unified':
          return <UnifiedRevenueLedgerPanel />;
        case 'catalog':
          return <CatalogMirrorPanel />;
        default:
          return null;
      }
    },
    [
      applySearch,
      assignablePlanIds,
      canListUsers,
      detail,
      detailError,
      detailLoading,
      exportSubscribers,
      exporting,
      listError,
      load,
      loading,
      openUser,
      page,
      planFilter,
      planIds,
      requestOpenUser,
      rows,
      selectedId,
      statusFilter,
      subscriberColumns,
      subscriberDetail,
      total,
    ],
  );

  return (
    <AdminConsoleCanvas
      moduleId="billing"
      title="Revenue"
      subtitle="Subscribers, plan overrides, revenue, and the live catalog"
      channels={CHANNELS}
      presets={PRESETS}
      defaultPresetId="overview"
      renderPanel={renderPanel}
      barExtra={
        <>
          {isOwner ? (
            <GuardedLink to="/admin/comps" className={btnCls}>
              Comps
            </GuardedLink>
          ) : null}
          {/* Every other panel here owns a Refresh; the subscriber list's only
              re-fire was a filter change, which is not discoverable as a retry. */}
          <button
            tabIndex={loading || !canListUsers ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={loading || !canListUsers}
            onClick={() => void load()}
          >
            <RefreshCwIcon className={cn('h-3 w-3', loading && 'animate-spin')} /> Refresh
          </button>
        </>
      }
    />
  );
}

function SubscriberFilters({
  emailDraft,
  planIds,
  planFilter,
  statusFilter,
  onPlanFilterChange,
  onStatusFilterChange,
  onSearch,
}: {
  /** Seeds the input on mount and follows every keystroke, so a remount keeps the text. */
  emailDraft: { current: string };
  planIds: readonly string[];
  planFilter: string;
  statusFilter: string;
  onPlanFilterChange: (value: string) => void;
  onStatusFilterChange: Dispatch<SetStateAction<string>>;
  onSearch: (email: string) => void;
}) {
  const [emailFilter, setEmailFilter] = useState(() => emailDraft.current);
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSearch(emailFilter.trim());
      }}
    >
      <Field label="Email">
        <input
          className={inputCls}
          value={emailFilter}
          onChange={(e) => {
            emailDraft.current = e.target.value;
            setEmailFilter(e.target.value);
          }}
          placeholder="Search email"
        />
      </Field>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-1.5">
        <Field label="Plan">
          <select
            className={inputCls}
            value={planFilter}
            onChange={(e) => onPlanFilterChange(e.target.value)}
          >
            {['all', ...planIds].map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Status">
          <select
            className={inputCls}
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value)}
          >
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button tabIndex={0} type="submit" className={primaryBtnCls}>
          Search
        </button>
        {/* The one revenue-ops question asked every day, so it is one
            click rather than two inside the Status select. */}
        <button
          tabIndex={0}
          type="button"
          className={cn(
            btnCls,
            statusFilter === 'past_due' &&
              'border-[color:color-mix(in_srgb,var(--bad)_50%,transparent)] text-bad',
          )}
          aria-pressed={statusFilter === 'past_due'}
          onClick={() => onStatusFilterChange((s) => (s === 'past_due' ? 'all' : 'past_due'))}
        >
          Past due
        </button>
      </div>
    </form>
  );
}

/**
 * The three mirror panels below read once on mount, and the operator keeps this
 * screen open while editing plans one route away — so each owns a refresh that
 * doubles as the retry on its own failure branch.
 */
function RefreshButton({
  label,
  busy,
  onClick,
}: {
  label: string;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <button
      tabIndex={busy ? -1 : 0}
      type="button"
      className={btnCls}
      aria-label={label}
      disabled={busy}
      onClick={onClick}
    >
      <RefreshCwIcon className={cn('h-3.5 w-3.5', busy && 'animate-spin')} /> Refresh
    </button>
  );
}

/**
 * The revenue the "Revenue" module never showed. Every number comes from the
 * `ops.revenue` / `ops.refunds` block `/api/admin/metrics` already computes off
 * the live plan catalog — no per-plan fan-out over the user list.
 */
function MoneyPanel() {
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetchAdminMetrics();
    setLoading(false);
    if (res.ok) {
      setMetrics(res.data);
      setError('');
    } else {
      setError(res.error);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const ops = metrics?.ops;
  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <RefreshButton label="Refresh revenue" busy={loading} onClick={() => void load()} />
      </div>
      {/* Its own request: the trend failing must not blank the tiles, nor they it. */}
      <PayingTrend />
      {loading ? (
        <LoadingLine>Loading revenue…</LoadingLine>
      ) : ops ? (
        <>
          {/* A failed refresh keeps the last figures, but must say they are
              the last figures — silently showing them read as "refreshed". */}
          {error ? (
            <p role="alert" className="text-xs text-bad">
              Could not refresh revenue: {error}. Showing the last loaded figures.
            </p>
          ) : null}
          <MoneyTiles ops={ops} />
        </>
      ) : (
        <p role="alert" className="text-xs text-bad">
          {/* A runtime failure to READ ops metrics is not a missing API build —
              blaming the build sent operators to check a deploy that is fine. */}
          {error || 'Revenue metrics are unavailable right now. Other billing data is unaffected.'}
        </p>
      )}
    </div>
  );
}

function MoneyTiles({ ops }: { ops: NonNullable<AdminMetrics['ops']> }) {
  const { revenue, refunds } = ops;
  const mrr = mrrTileCaption(revenue);
  const conversion =
    revenue.trialConversionRate == null ? null : Math.round(revenue.trialConversionRate * 100);
  const arrCents = revenue.mrrCents * 12;
  const activeBase = revenue.payingActive + revenue.canceled30d;
  const cancelShare = activeBase > 0 ? Math.round((revenue.canceled30d / activeBase) * 100) : 0;
  return (
    <div className="space-y-2">
      <StatGrid className="grid-cols-2 md:grid-cols-2 xl:grid-cols-2">
        <StatCard
          label="MRR"
          value={formatMoney(revenue.mrrCents)}
          sub={mrr.sub}
          alarm={mrr.alarm}
          icon={PiggyBankIcon}
          tone="good"
          info={{
            summary:
              'Monthly recurring revenue: each active subscription valued at the monthly price of the cycle and price book it bought, from the live catalog.',
            note: 'Trialing and comped accounts are not revenue and are counted separately. A subscription the catalog cannot price adds nothing, turns this card red and is named in the caption.',
          }}
        />
        <StatCard
          label="Trialing"
          value={revenue.trialing.toLocaleString()}
          sub={
            conversion == null
              ? `${revenue.trialEndingIn3d} convert within 3d`
              : `${conversion}% convert · ${revenue.trialEndingIn3d} within 3d`
          }
          icon={HourglassIcon}
          tone="accent"
          {...(conversion == null
            ? {}
            : { ring: { value: conversion, max: 100, label: 'Trials that converted' } })}
          info={{
            summary:
              'Subscriptions in a trial now and how many trials end in the next three days — the accounts about to be charged for the first time.',
            note: 'Conversion counts only trials started 7–37 days ago, so trials still running never read as failures.',
          }}
        />
        <StatCard
          label="Past due"
          value={revenue.pastDue.toLocaleString()}
          sub="renewal failing — card needs updating"
          alarm={revenue.pastDue > 0}
          icon={AlertTriangleIcon}
          tone="warn"
          info={{
            summary:
              'Subscriptions whose renewal payment is failing while Stripe retries. The Past due panel lists them oldest first.',
          }}
        />
        <StatCard
          label="Refunded 30d"
          // An unreadable refund ledger arrives as zeros with available: false;
          // "$0" there would read as a quiet month.
          value={refunds.available === false ? '—' : formatMoney(refunds.amountCents30d)}
          sub={
            refunds.available === false
              ? `Refund ledger unavailable · ${revenue.canceled30d} canceled`
              : `${refunds.count30d} refunds${nonUsdRefundNote(refunds.nonUsdCount30d)} · ${revenue.canceled30d} canceled`
          }
          icon={ReceiptTextIcon}
          tone="neutral"
          info={{
            summary:
              'USD refunded in the last 30 days and how many subscriptions were canceled in the same window.',
            note: 'Refunds in another currency are counted but not added to the USD sum.',
          }}
        />
      </StatGrid>
      <div
        data-testid="revenue-pipeline-strip"
        className="grid grid-cols-1 gap-2 rounded-lg border border-edge bg-panel/50 p-2.5 text-[11px] sm:grid-cols-3"
      >
        <div>
          <p className="text-ink3">ARR Run Rate</p>
          <p className="font-semibold text-ink">{formatMoney(arrCents)}</p>
          <p className="text-[10px] text-ink3">
            {revenue.payingActive} paid · {revenue.comped} comped
          </p>
        </div>
        <div>
          <p className="text-ink3">Trial Conversion Cohort</p>
          <p className="font-semibold text-ink">
            {revenue.trialsConverted}/{revenue.trialsSettled} converted
          </p>
          <p className="text-[10px] text-ink3">
            {conversion != null ? `${conversion}% rate · ` : ''}
            {revenue.trialEndingIn3d} converting ≤3d
          </p>
        </div>
        <div>
          <p className="text-ink3">30d Cancel Pressure</p>
          <p className="font-semibold text-ink">{cancelShare}% churn share</p>
          <p className="text-[10px] text-ink3">
            {revenue.canceled30d} canceled · {revenue.pastDue} in dunning
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * Read-only mirror of what the public catalog serves. Editing lives one route
 * away, so the panel says so instead of looking inert.
 */
function CatalogMirrorPanel() {
  // Billing Catalog has its own grant; a Revenue grant alone cannot open it.
  const canOpenCatalog = useAdminPermission('billing-catalog', 'list');
  return (
    <div className="space-y-2.5">
      {canOpenCatalog ? (
        // Guarded: the Override panel one column over holds unsaved plan edits,
        // and a plain Link would change route without prompting for them.
        <GuardedLink to="/admin/billing-catalog" className={btnCls}>
          Edit in Billing Catalog
        </GuardedLink>
      ) : (
        <p className="text-[11px] text-ink3">
          Plans and offers are edited in Billing Catalog, which needs its own grant.
        </p>
      )}
      <PlansPanel />
      <div className="border-t border-edge pt-2.5">
        <CreditsPanel />
      </div>
    </div>
  );
}

function PlansPanel() {
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const sidebar = useDetailRows({
    rows: plans,
    keyOf: (p) => p.id,
    build: (p) => ({
      icon: PackageIcon,
      title: p.name,
      subtitle: `${formatMoney(p.price_cents, { currency: p.currency || 'usd' })}/${p.interval} · public catalog`,
      badges: p.highlight ? <span className={consoleChrome.badge}>highlighted</span> : undefined,
      body: (
        <>
          <AdminDetailSection
            title="Plan"
            fields={[
              { label: 'Plan ID', value: <span className="font-mono">{p.id}</span> },
              ...(p.description
                ? [{ label: 'Description', value: p.description, wide: true }]
                : []),
              ...(p.trial_days ? [{ label: 'Trial', value: `${p.trial_days} days` }] : []),
            ]}
          />
          <AdminDetailSection
            title="Cycles sold"
            fields={
              p.prices && p.prices.length > 0
                ? p.prices.map((price) => ({
                    label: `${price.interval}${price.price_book && price.price_book !== 'standard' ? ` · ${price.price_book}` : ''}`,
                    value: `${formatMoney(price.price_cents, { currency: price.currency || p.currency || 'usd' })}${price.stripe_configured === false ? ' · checkout not configured' : ''}`,
                  }))
                : [
                    {
                      label: p.interval,
                      value: formatMoney(p.price_cents, { currency: p.currency || 'usd' }),
                    },
                  ]
            }
          />
          <AdminDetailSection
            title="Features"
            fields={[
              {
                label: `${p.features.length} included`,
                value: p.features.length ? p.features.join(', ') : null,
                wide: true,
              },
            ]}
          />
        </>
      ),
      actions: <CopyTextButton label="Copy ID" text={p.id} />,
    }),
  });
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetchBillingCatalog();
    setLoading(false);
    if (res) {
      setPlans(res.plans);
      setEnabled(res.enabled);
      setError('');
    } else {
      setPlans([]);
      setError('Could not load plans.');
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={consoleChrome.metaLabel}>
          {loading || error ? 'Plans' : `Billing ${enabled ? 'enabled' : 'disabled'}`}
        </p>
        <RefreshButton label="Refresh plans" busy={loading} onClick={() => void load()} />
      </div>
      {loading ? (
        <LoadingLine>Loading plans…</LoadingLine>
      ) : error ? (
        <p role="alert" className="text-xs text-bad">
          {error}
        </p>
      ) : !plans.length ? (
        <p className={consoleChrome.empty}>No plans configured.</p>
      ) : (
        plans.map((p, index) => (
          <div
            key={p.id}
            {...sidebar.cardProps(index)}
            className={cn(
              'rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-2.5 py-1.5',
              recordCardClass(sidebar.enabled, sidebar.openKey === p.id),
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 flex-1 break-words text-xs font-bold text-ink">{p.name}</p>
              <p className="shrink-0 text-xs tabular-nums text-ink2">
                {formatMoney(p.price_cents, { currency: p.currency || 'usd' })}/{p.interval}
              </p>
            </div>
            <p className="mt-0.5 text-[11px] text-ink3">{p.description}</p>
            <p className="mt-1 text-[10px] text-ink3">{p.features.join(' · ')}</p>
          </div>
        ))
      )}
    </div>
  );
}

function CreditsPanel() {
  const [packs, setPacks] = useState<CreditPack[]>([]);
  const sidebar = useDetailRows({
    rows: packs,
    keyOf: (p) => p.id,
    build: (p) => ({
      icon: CoinsIcon,
      title: p.title || p.id,
      subtitle: `${formatMoney(p.price_cents, { currency: 'usd' })} · credit pack`,
      body: (
        <AdminDetailSection
          title="Pack"
          fields={[
            { label: 'Pack ID', value: <span className="font-mono">{p.id}</span> },
            { label: 'Price', value: formatMoney(p.price_cents, { currency: 'usd' }) },
            // The packs endpoint does not always report a count.
            { label: 'Credits', value: p.credits ? p.credits.toLocaleString() : null },
          ]}
        />
      ),
      actions: <CopyTextButton label="Copy ID" text={p.id} />,
    }),
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    // Status-carrying on purpose: a failed read used to render as the same
    // "No credit packs configured." an empty catalog does.
    const res = await fetchCreditPacksResult();
    setLoading(false);
    if (res.ok) {
      setPacks(res.data);
      setError('');
    } else {
      setPacks([]);
      // Three outcomes, not two: a 403 is a wall, a 5xx is a broken server, and
      // an empty `data` is a catalog with no packs in it. Collapsing the first
      // into the second sends an operator to look for an outage they cannot find.
      setError(
        res.status === 403
          ? 'Credit packs unavailable: your role may not read them.'
          : res.error || 'Could not load credit packs.',
      );
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={consoleChrome.metaLabel}>Credit packs</p>
        <RefreshButton label="Refresh credit packs" busy={loading} onClick={() => void load()} />
      </div>
      {loading ? (
        <LoadingLine>Loading packs…</LoadingLine>
      ) : error ? (
        <p role="alert" className="text-xs text-bad">
          {error}
        </p>
      ) : !packs.length ? (
        <p className={consoleChrome.empty}>No credit packs configured.</p>
      ) : (
        <ul className="space-y-1.5">
          {packs.map((p, index) => (
            <li
              key={p.id}
              {...sidebar.cardProps(index)}
              className={cn(
                'flex flex-wrap items-center justify-between gap-1 rounded-lg border border-edge px-2 py-1.5 text-xs',
                recordCardClass(sidebar.enabled, sidebar.openKey === p.id),
              )}
            >
              <span className="min-w-0 flex-1 break-words font-semibold text-ink">
                {p.title || p.id}
              </span>
              <span className="shrink-0 tabular-nums text-ink2">
                {/* The packs endpoint prices packs but does not report a credit
                    count, so the count only renders when it is actually sent. */}
                {p.credits ? `${p.credits} credits · ` : ''}
                {formatMoney(p.price_cents, { currency: 'usd' })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
