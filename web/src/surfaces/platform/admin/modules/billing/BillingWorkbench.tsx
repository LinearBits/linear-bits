import { plural } from '@/lib/utils/plural';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CreditCardIcon, DownloadIcon, RefreshCwIcon, UserRoundIcon } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { type Profile } from '@linearbits/shared/api/types';
import { getAdminUser, listAdminUsers } from '@linearbits/shared/api/adminUsersApi';
import { AdminConsoleCanvas, consoleChrome } from '@admin/shell/console';
import { btnCls, ErrorRetry, LoadingLine, Pager } from '@admin/shell/forms/adminFormUi';
import { useAdminModulePermission, useIsPlatformOwner } from '@admin/shell/useAdminPermission';
import { GuardedLink, useGuardedAction } from '@admin/shell/navigationGuard';
import { AdminTable, type AdminColumn, type AdminTableDetail } from '@admin/shell/AdminTable';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { useToast } from '@admin/shell/ToastProvider';
import { UserBillingPanel } from './UserBillingPanel';
import { describeUserLookupError, USERS_GRANT_NOTICE } from './usersGrantNotice';
import { usePlanOptions } from './usePlanOptions';
import { cn } from '@linearbits/shared/ui/cn';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { stampedTime } from '@admin/lib/format';
import { downloadCsv } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import {
  PastDueQueuePanel,
  RefundsLedgerPanel,
  SubscriptionEventsPanel,
  UnifiedRevenueLedgerPanel,
} from './RevenueLedgerPanels';
import { fetchSubscriberExport, SUBSCRIBER_EXPORT_CAP } from './revenueLedgersApi';
import { CopyTextButton } from '@admin/shell/CopyTextButton';
import { CHANNELS, PAGE_SIZE, PRESETS } from './billingWorkbenchConfig';
import { SubscriberFilters } from './BillingWorkbenchControls';
import { MoneyPanel } from './BillingMoneyPanel';
import { CatalogMirrorPanel } from './BillingCatalogMirrorPanel';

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
          : `Exported ${all.length.toLocaleString()} ${plural(all.length, 'subscriber')}`,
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
