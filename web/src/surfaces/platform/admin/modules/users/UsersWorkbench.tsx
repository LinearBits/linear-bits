import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Filter,
  GraduationCap,
  Loader2,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  User,
  Users,
  X,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { type Profile } from '@linearbits/shared/api/types';
import {
  getAdminUser,
  listAdminUsers,
  patchAdminUser,
  type AdminUserDetail,
} from '@linearbits/shared/api/adminUsersApi';
import { copyText } from '@linearbits/shared/browser/clipboard';
import {
  isPlatformOwner,
  profileCanAccessModule,
  resolveAdminRole,
  type AdminRole,
} from '@linearbits/shared/permissions';
import { consoleChrome } from '@admin/shell/console';
import {
  btnCls,
  ErrorRetry,
  Field,
  inputCls,
  primaryBtnCls,
  useUnsavedChangesWarning,
  Pager,
  LoadingLine,
} from '@admin/shell/forms/adminFormUi';
import { GuardedLink } from '@admin/shell/navigationGuard';
import { Popover } from '@admin/shell/overlays';
import { AdminTabs, type AdminTabOption } from '@admin/shell/AdminTabs';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { StatCard, StatGrid } from '@admin/shell/StatCard';
import type { AdminTableSort } from '@admin/shell/AdminTable';
import { downloadCsv } from '@admin/lib/csv';
import { UserAccountOpsPanel } from './UserAccountOpsPanel';
import { UserLearningPanel } from './UserLearningPanel';
import { UsersTable, profileInitials } from './UsersTable';
import { CredentialTrustPanel } from './CredentialTrustPanel';
import { cn } from '@admin/lib/cn';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { useAuth } from '@admin/shell/adminAuth';
import { useGuardedAction } from '@admin/shell/navigationGuard';
import { useToast } from '@admin/shell/ToastProvider';
import { usePlanOptions } from '../billing/usePlanOptions';
import { isImeComposing } from '@/lib/utils/keyboard';
import {
  EMPTY_ACCOUNT_FILTERS,
  SORT_OPTIONS,
  USERS_PAGE_SIZE,
  filterSummary,
  filtersFromParams,
  filtersToPatch,
  listParamsFor,
  pageFromParams,
  patchChangesParams,
  popoverFilterCount,
  sortForTable,
  sortFromOption,
  sortFromParams,
  sortOptionValue,
  sortToPatch,
  tableSortFor,
  type AccountFilterValues,
  type UsersSort,
} from './usersUrlState';
import { USERS_CSV_COLUMNS, USERS_EXPORT_CAP, collectUsersForExport } from './usersExport';
import { recordConsoleExport } from '@admin/lib/exportAudit';

const PAGE_SIZE = USERS_PAGE_SIZE;

const ADMIN_ROLE_LABELS: Record<AdminRole, string> = {
  owner: 'Platform owner (everything)',
  admin: 'Admin (scoped by the access grid)',
  support: 'Support (users, feedback, community)',
  editor: 'Editor (content + pages)',
};

type UsersPageTab = 'accounts' | 'credentials';
type UserDetailTab = 'profile' | 'security' | 'learning';

const DETAIL_TABS: readonly AdminTabOption<UserDetailTab>[] = [
  {
    id: 'profile',
    label: 'Profile',
    icon: User,
    info: {
      summary: 'Who this account is: XP and level, when it joined, its status and its admin role.',
      points: [
        'Rename the account with Save name (Accounts edit).',
        'See the admin role; the platform owner changes roles and grants in Admin Access.',
      ],
      note: 'A suspended account shows the recorded reason here and on Security & activity.',
    },
  },
  {
    id: 'security',
    label: 'Security & activity',
    icon: ShieldCheck,
    info: {
      summary:
        'Account operations, live sessions and the account’s admin activity feed, newest first.',
      points: [
        'Adjust XP, send a password reset, suspend or reactivate with a recorded reason.',
        'Revoke one session or force logout everywhere.',
        'Write a staff note — an append-only audit row shown in the feed.',
        'Owners only: view as the user and GDPR anonymization.',
      ],
      note: 'Writes need Accounts edit; an account that outranks your role is read-only to you.',
    },
  },
  {
    id: 'learning',
    label: 'Learning',
    icon: GraduationCap,
    info: {
      summary:
        'The account’s learning footprint: progress, effective plan and usage meters, reviews, enrollments, saved items, mail preferences, terms, sign-in providers and referral.',
      points: [
        'Refresh re-reads every block.',
        'A block the server cannot answer shows Unavailable rather than a zero.',
      ],
      note: 'Read-only (Accounts view). No mail body, token or unsubscribe link is returned.',
    },
  },
];

export function UsersWorkbench() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { profile } = useAuth();
  const { toast } = useToast();
  const canEditAdminRole = isPlatformOwner(profile);
  const canEditUsers = profileCanAccessModule(profile, 'users', 'manage');
  // Mirrors the server's CanManageUserCredentials: the Users write grant, minus
  // legacy support. Owner-only here hid revocation from every granted admin.
  const canManageCredentials = canEditUsers && resolveAdminRole(profile) !== 'support';
  const { planIds } = usePlanOptions(canEditAdminRole ? 'admin' : 'public');
  const [pageTab, setPageTab] = useState<UsersPageTab>('accounts');
  const [detailTab, setDetailTab] = useState<UserDetailTab>('profile');
  const [credentialSelectedOnly, setCredentialSelectedOnly] = useState(false);
  const [openRowMenuId, setOpenRowMenuId] = useState<string | null>(null);
  const [rows, setRows] = useState<Profile[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [profileEditorRevision, setProfileEditorRevision] = useState(0);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  // Checked rows, kept with their record so a selection survives paging and
  // "Export selected" needs no refetch.
  const [checked, setChecked] = useState<ReadonlyMap<string, Profile>>(() => new Map());
  const [exporting, setExporting] = useState(false);
  const detailRequestRef = useRef(0);
  const selectedIdRef = useRef<string | null>(null);
  const listReq = useLatestRequest();
  const guardAction = useGuardedAction();
  const [clearRevision, setClearRevision] = useState(0);
  // Re-running the same search must still reload, though the URL is unchanged.
  const [reloadRevision, setReloadRevision] = useState(0);

  // Filters, sort and page are the URL; `open` is read separately below so
  // opening an account does not refetch the list.
  const filtersKey = JSON.stringify([
    filtersFromParams(searchParams),
    sortFromParams(searchParams),
    pageFromParams(searchParams),
  ]);
  const { appliedFilters, sort, page } = useMemo(() => {
    const [filters, parsedSort, parsedPage] = JSON.parse(filtersKey) as [
      AccountFilterValues,
      UsersSort | null,
      number,
    ];
    return { appliedFilters: filters, sort: parsedSort, page: parsedPage };
  }, [filtersKey]);
  const openParam = searchParams.get('open');

  // The unapplied filters live here too, not in AccountFilters' state alone: the
  // form unmounts on the Credential trust tab, and the drafts must survive the
  // trip back. A ref, so a keystroke still re-renders only the form.
  const filterDraftRef = useRef<AccountFilterValues>(appliedFilters);

  // setSearchParams changes identity with every URL change; read through a ref
  // so writing `?open=` does not re-create `load` and refetch the list.
  const setSearchParamsRef = useRef(setSearchParams);
  setSearchParamsRef.current = setSearchParams;
  const searchParamsRef = useRef(searchParams);
  searchParamsRef.current = searchParams;
  const updateParams = useCallback((patch: Record<string, string | null>, resetPage = true) => {
    setSearchParamsRef.current(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(patch)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        if (resetPage) next.delete('page');
        return next;
      },
      { replace: true },
    );
  }, []);

  const setPage = useCallback(
    (next: number) => updateParams({ page: next > 0 ? String(next + 1) : null }, false),
    [updateParams],
  );

  const load = useCallback(async () => {
    const reqId = listReq.begin();
    let movingToAvailablePage = false;
    setLoading(true);
    setListError('');
    try {
      const start = page * PAGE_SIZE;
      const { rows: list, total: t } = await listAdminUsers({
        start,
        end: start + PAGE_SIZE,
        ...listParamsFor(appliedFilters, sort),
      });
      if (!listReq.isLatest(reqId)) return;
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
      setListError(err instanceof Error ? err.message : 'Failed to load users');
    } finally {
      if (listReq.isLatest(reqId) && !movingToAvailablePage) setLoading(false);
    }
  }, [appliedFilters, listReq, page, setPage, sort]);

  // reloadRevision re-runs an identical search on purpose.
  useEffect(() => {
    void load();
  }, [load, reloadRevision]);

  useEffect(
    () => () => {
      detailRequestRef.current += 1;
    },
    [],
  );

  const openUser = useCallback(async (id: string) => {
    const requestId = ++detailRequestRef.current;
    const switching = selectedIdRef.current !== id;
    selectedIdRef.current = id;
    setSelectedId(id);
    if (switching) setDetail(null);
    setDetailError('');
    setDetailLoading(switching);
    try {
      const next = await getAdminUser(id);
      if (detailRequestRef.current !== requestId) return;
      if (!next) {
        setDetail(null);
        setDetailError('User could not be loaded.');
      } else {
        setDetail(next);
      }
    } catch (err) {
      if (detailRequestRef.current !== requestId) return;
      setDetail(null);
      setDetailError(err instanceof Error ? err.message : 'User could not be loaded.');
    } finally {
      if (detailRequestRef.current === requestId) setDetailLoading(false);
    }
  }, []);

  /** Opens an account and records it as `?open=` so the view can be shared. */
  const showUser = useCallback(
    (id: string) => {
      void openUser(id);
      updateParams({ open: id }, false);
    },
    [openUser, updateParams],
  );

  const requestOpenUser = useCallback(
    (id: string, tab: UserDetailTab = 'profile') => {
      guardAction(() => {
        setDetailTab(tab);
        setOpenRowMenuId(null);
        showUser(id);
      });
    },
    [guardAction, showUser],
  );

  const requestDetailTab = useCallback(
    (tab: UserDetailTab) => {
      guardAction(() => setDetailTab(tab));
    },
    [guardAction],
  );

  const requestPageTab = useCallback(
    (tab: UsersPageTab) => {
      guardAction(() => {
        setOpenRowMenuId(null);
        if (tab === 'credentials') setCredentialSelectedOnly(false);
        setPageTab(tab);
      });
    },
    [guardAction],
  );

  useEffect(() => {
    if (!canManageCredentials && pageTab === 'credentials') setPageTab('accounts');
  }, [canManageCredentials, pageTab]);

  const reopen = useCallback(() => {
    if (selectedId) void openUser(selectedId);
  }, [openUser, selectedId]);

  const requestRefresh = useCallback(() => {
    guardAction(() => {
      setProfileEditorRevision((revision) => revision + 1);
      void load();
      reopen();
    });
  }, [guardAction, load, reopen]);

  useEffect(() => {
    // `?open=` arrives from a deep link (audit log, ⌘K) or from our own write in
    // showUser. Only an id other than the one already open is acted on, so a
    // manual pick never reverts to an older link.
    if (!openParam || openParam === selectedIdRef.current) return;
    guardAction(() => {
      setDetailTab('profile');
      setOpenRowMenuId(null);
      void openUser(openParam);
    });
  }, [guardAction, openParam, openUser]);

  const applyFilters = useCallback(
    (next: AccountFilterValues) => {
      const patch = filtersToPatch(next);
      // A changed URL reloads by itself; bumping the revision too would fire one
      // request with the old filters first, since the router applies history in
      // a transition. Only an unchanged search needs the explicit re-run.
      if (patchChangesParams(searchParamsRef.current, patch, true)) updateParams(patch);
      else setReloadRevision((revision) => revision + 1);
    },
    [updateParams],
  );

  const clearFilters = useCallback(() => {
    filterDraftRef.current = EMPTY_ACCOUNT_FILTERS;
    setClearRevision((revision) => revision + 1);
    applyFilters(EMPTY_ACCOUNT_FILTERS);
  }, [applyFilters]);

  const changeSort = useCallback(
    (next: UsersSort | null) => updateParams(sortToPatch(next)),
    [updateParams],
  );
  const changeTableSort = useCallback(
    (next: AdminTableSort | null) => changeSort(sortForTable(next)),
    [changeSort],
  );
  const tableSort = useMemo(() => tableSortFor(sort), [sort]);

  const retryList = useCallback(() => void load(), [load]);
  const openProfileRow = useCallback(
    (id: string) => requestOpenUser(id, 'profile'),
    [requestOpenUser],
  );
  const openSecurityRow = useCallback(
    (id: string) => requestOpenUser(id, 'security'),
    [requestOpenUser],
  );
  // A row click keeps the workspace tab the operator is on, so walking the list
  // on Security & activity stays there. Below lg the workspace stacks under the
  // list, so it is scrolled into view rather than opening off screen.
  const workspaceRef = useRef<HTMLElement>(null);
  const openRow = useCallback(
    (id: string) => {
      guardAction(() => {
        setOpenRowMenuId(null);
        showUser(id);
        const wide =
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(min-width: 1024px)').matches;
        if (!wide) workspaceRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
      });
    },
    [guardAction, showUser],
  );

  const checkedIds = useMemo(() => new Set(checked.keys()), [checked]);
  const changeChecked = useCallback(
    (next: Set<string>) => {
      setChecked((current) => {
        const byId = new Map<string, Profile>();
        for (const id of next) {
          const row = current.get(id) ?? rows.find((candidate) => candidate.id === id);
          if (row) byId.set(id, row);
        }
        return byId;
      });
    },
    [rows],
  );

  const exportFiltered = async () => {
    setExporting(true);
    try {
      const params = listParamsFor(appliedFilters, sort);
      const result = await collectUsersForExport(params);
      // The audit row comes first: if the server cannot record it, no file.
      await recordConsoleExport('accounts', result.rows.length, {
        ...params,
        ...(result.capped ? { capped_at: USERS_EXPORT_CAP } : {}),
      });
      downloadCsv('accounts', USERS_CSV_COLUMNS, result.rows);
      toast(
        result.capped
          ? `Exported the first ${USERS_EXPORT_CAP.toLocaleString()} of ${result.total.toLocaleString()} accounts — narrow the filter for the rest`
          : `Exported ${result.rows.length.toLocaleString()} accounts`,
        result.capped ? 'info' : 'good',
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Export failed', 'bad');
    } finally {
      setExporting(false);
    }
  };

  const exportChecked = async () => {
    const selectedRows = [...checked.values()];
    setExporting(true);
    try {
      await recordConsoleExport('accounts', selectedRows.length, { selection: true });
      downloadCsv('accounts-selected', USERS_CSV_COLUMNS, selectedRows);
      toast(`Exported ${selectedRows.length.toLocaleString()} accounts`, 'good');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Export failed', 'bad');
    } finally {
      setExporting(false);
    }
  };

  const copyCheckedEmails = async () => {
    const emails = [...checked.values()].map((row) => row.email).filter(Boolean) as string[];
    if (emails.length === 0) {
      toast('No email addresses in the selection', 'info');
      return;
    }
    const ok = await copyText(emails.join('\n'));
    toast(
      ok ? `Copied ${emails.length.toLocaleString()} emails` : 'Clipboard unavailable',
      ok ? 'good' : 'bad',
    );
  };

  const appliedSummary = filterSummary(appliedFilters);
  const activeFilterCount = popoverFilterCount(appliedFilters);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rangeStart = total === 0 ? 0 : page * PAGE_SIZE + 1;
  const rangeEnd = Math.min((page + 1) * PAGE_SIZE, total);
  const pageTabs: readonly AdminTabOption<UsersPageTab>[] = [
    {
      id: 'accounts',
      label: 'Accounts',
      icon: Users,
      badge: total.toLocaleString(),
      info: {
        summary:
          'Every learner and staff account. Pick one to open it in the account workspace on the right.',
        points: [
          'Search by email, name or exact profile id; filter by plan, status, staff and signup date.',
          'Filters, sort, page and the open account live in the URL, so a view can be shared.',
          'Export CSV takes the current filter (up to 5,000 rows); check rows to export them or copy their emails.',
          'Billing for an account lives in Revenue — Open billing on Security & activity.',
        ],
        note: 'Every export is written to the audit log before the file is made.',
      },
    },
    ...(canManageCredentials
      ? [
          {
            id: 'credentials' as const,
            label: 'Credential trust',
            icon: Award,
            info: {
              summary:
                'Issued certificates and their signed proof. Inspect a credential and revoke one that is compromised or wrong.',
              points: [
                'Search by holder email, subject, public slug or id; narrow to the selected account.',
                'Click a credential for its signing key, slug and dates in the details sidebar.',
                'Verify view opens the public page a holder shares.',
                'Revoke needs a reason, recorded in the immutable admin history; it cannot be undone here.',
              ],
              note: 'Needs the Accounts edit grant (legacy support excluded).',
            },
          },
        ]
      : []),
  ];

  const openCredentialsForUser = useCallback(
    (id: string) => {
      guardAction(() => {
        setOpenRowMenuId(null);
        setCredentialSelectedOnly(true);
        setPageTab('credentials');
        showUser(id);
      });
    },
    [guardAction, showUser],
  );

  const onProfileChange = useCallback((next: Profile) => {
    setDetail((current) => (current?.id === next.id ? next : current));
    setRows((current) => current.map((row) => (row.id === next.id ? { ...row, ...next } : row)));
  }, []);

  return (
    <div
      className="admin-users-page admin-workbench-shell bg-bg"
      data-admin-workbench="users"
      data-admin-workbench-state={loading ? 'loading' : listError ? 'error' : 'ready'}
    >
      <ModuleHeader
        icon={Users}
        title="Accounts"
        subtitle="Users, access, account security, and trust signals"
        tabs={
          <AdminTabs
            id="users-page"
            label="Accounts sections"
            tabs={pageTabs}
            value={pageTab}
            onValueChange={requestPageTab}
          />
        }
        actions={
          <>
            {pageTab === 'accounts' ? (
              <button
                type="button"
                className={btnCls}
                disabled={exporting || loading || total === 0}
                title={`Export the current filter as CSV (up to ${USERS_EXPORT_CAP.toLocaleString()} rows)`}
                onClick={() => void exportFiltered()}
              >
                {exporting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                Export CSV
              </button>
            ) : null}
            <button type="button" className={btnCls} disabled={loading} onClick={requestRefresh}>
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} /> Refresh
            </button>
          </>
        }
      />
      <div className="admin-workbench-shell__body mx-auto flex w-full max-w-[100rem] flex-col gap-3 p-3">
        {pageTab === 'accounts' ? (
          <div
            id="users-page-panel-accounts"
            role="tabpanel"
            aria-labelledby="users-page-tab-accounts"
            className="admin-split-scroll grid min-h-0 flex-1 items-start gap-3 lg:grid-cols-[minmax(0,1.65fr)_minmax(20rem,0.85fr)]"
          >
            <section
              data-testid="panel-list"
              aria-labelledby="accounts-directory-title"
              className="flex min-h-[30rem] min-w-0 flex-col overflow-y-auto rounded-xl border border-edge bg-panel"
            >
              <AccountFilters
                rangeStart={rangeStart}
                rangeEnd={rangeEnd}
                total={total}
                planIds={planIds}
                draft={filterDraftRef}
                appliedSummary={appliedSummary}
                activeFilterCount={activeFilterCount}
                clearRevision={clearRevision}
                sortValue={sortOptionValue(sort)}
                onSortChange={(value) => changeSort(sortFromOption(value))}
                onApply={applyFilters}
                onClear={clearFilters}
              />

              {checked.size > 0 ? (
                <div
                  role="toolbar"
                  aria-label="Selected accounts"
                  className="flex flex-wrap items-center gap-1.5 border-b border-edge bg-[color:color-mix(in_srgb,var(--accent)_5%,transparent)] px-3 py-1.5 text-[11px]"
                >
                  <span className="font-semibold text-ink2">
                    {checked.size.toLocaleString()} selected
                  </span>
                  <button
                    type="button"
                    className={btnCls}
                    disabled={exporting}
                    onClick={() => void exportChecked()}
                  >
                    <Download className="h-3.5 w-3.5" /> Export selected
                  </button>
                  <button type="button" className={btnCls} onClick={() => void copyCheckedEmails()}>
                    <Copy className="h-3.5 w-3.5" /> Copy emails
                  </button>
                  <button
                    type="button"
                    className={cn(btnCls, 'ms-auto')}
                    onClick={() => setChecked(new Map())}
                  >
                    <X className="h-3.5 w-3.5" /> Clear selection
                  </button>
                </div>
              ) : null}

              <UsersTable
                rows={rows}
                loading={loading}
                error={listError}
                selectedId={selectedId}
                currentProfileId={profile?.id}
                openMenuId={openRowMenuId}
                canViewCredentials={canManageCredentials}
                filtered={Boolean(appliedSummary)}
                filteredSummary={appliedSummary}
                sort={tableSort}
                selected={checkedIds}
                onSortChange={changeTableSort}
                onSelectionChange={changeChecked}
                onRetry={retryList}
                onClearFilters={clearFilters}
                onMenuChange={setOpenRowMenuId}
                onOpenRow={openRow}
                onOpenProfile={openProfileRow}
                onOpenSecurity={openSecurityRow}
                onOpenCredentials={openCredentialsForUser}
              />

              <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_25%,transparent)] px-3 py-2 text-[11px] text-ink3">
                <span>
                  Page {page + 1} of {pageCount} · {PAGE_SIZE} per page
                </span>
                <Pager
                  className="flex gap-1.5"
                  page={page}
                  pageSize={PAGE_SIZE}
                  total={total}
                  disabled={loading}
                  onPage={setPage}
                  previous={
                    <>
                      <ChevronLeft className="h-3.5 w-3.5" /> Previous
                    </>
                  }
                  next={
                    <>
                      Next <ChevronRight className="h-3.5 w-3.5" />
                    </>
                  }
                />
              </footer>
            </section>

            <section
              ref={workspaceRef}
              data-testid="panel-profile"
              aria-labelledby="account-workspace-title"
              className="flex min-h-[30rem] min-w-0 flex-col overflow-y-auto rounded-xl border border-edge bg-panel"
            >
              <div className="border-b border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_25%,transparent)] px-3 py-2">
                <h2
                  id="account-workspace-title"
                  className="truncate text-sm font-semibold text-ink"
                >
                  Account workspace
                </h2>
              </div>
              <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain p-3">
                {detailLoading ? (
                  <DetailLoadingState />
                ) : detailError ? (
                  <ErrorRetry layout="banner" message={detailError} onRetry={reopen} />
                ) : !detail ? (
                  <div className={cn(consoleChrome.empty, 'min-h-56 flex-1')}>
                    <span className="grid size-10 place-items-center rounded-full bg-panel text-ink3 shadow-theme-sm">
                      <User className="h-4 w-4" />
                    </span>
                    <p className="font-semibold text-ink2">Select an account</p>
                    <p>Profile, security controls, and activity will appear here.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <AccountIdentity user={detail} isSelf={detail.id === profile?.id} />
                    <AdminTabs
                      id="user-detail"
                      label="Account workspace"
                      tabs={DETAIL_TABS}
                      value={detailTab}
                      onValueChange={requestDetailTab}
                    />
                    <div
                      id={`user-detail-panel-${detailTab}`}
                      role="tabpanel"
                      aria-labelledby={`user-detail-tab-${detailTab}`}
                    >
                      {detailTab === 'profile' ? (
                        <ProfilePanel
                          key={`${detail.id}:${profileEditorRevision}`}
                          detail={detail}
                          canEditAdminRole={canEditAdminRole}
                          canEditUsers={canEditUsers}
                          onChange={onProfileChange}
                        />
                      ) : detailTab === 'learning' ? (
                        <UserLearningPanel userId={detail.id} />
                      ) : (
                        <div data-testid="panel-account">
                          <UserAccountOpsPanel
                            user={detail}
                            onUpdated={() => {
                              void openUser(detail.id);
                              void load();
                            }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>
        ) : (
          <section
            id="users-page-panel-credentials"
            role="tabpanel"
            aria-labelledby="users-page-tab-credentials"
            data-testid="panel-credentials"
            className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-xl border border-edge bg-panel p-3"
          >
            <div className="mb-3 flex shrink-0 items-center gap-2.5 border-b border-edge pb-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] text-bad">
                <Award className="h-4 w-4" />
              </span>
              <h2 className="min-w-0 text-sm font-semibold text-ink">Credential trust</h2>
            </div>
            <CredentialTrustPanel
              selectedProfileId={selectedId}
              initiallySelectedOnly={credentialSelectedOnly}
            />
          </section>
        )}
      </div>
    </div>
  );
}

function AccountFilters({
  rangeStart,
  rangeEnd,
  total,
  planIds,
  draft,
  appliedSummary,
  activeFilterCount,
  clearRevision,
  sortValue,
  onSortChange,
  onApply,
  onClear,
}: {
  rangeStart: number;
  rangeEnd: number;
  total: number;
  planIds: readonly string[];
  /** Seeds the fields on mount and follows every edit, so a remount keeps them. */
  draft: { current: AccountFilterValues };
  appliedSummary: string;
  activeFilterCount: number;
  clearRevision: number;
  sortValue: string;
  onSortChange: (value: string) => void;
  onApply: (next: AccountFilterValues) => void;
  onClear: () => void;
}) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [query, setQuery] = useState(() => draft.current.q);
  const [planFilter, setPlanFilter] = useState(() => draft.current.plan);
  const [accountStatusFilter, setAccountStatusFilter] = useState(() => draft.current.accountStatus);
  const [adminsOnly, setAdminsOnly] = useState(() => draft.current.adminsOnly);
  const [joinedAfter, setJoinedAfter] = useState(() => draft.current.joinedAfter);
  const [joinedBefore, setJoinedBefore] = useState(() => draft.current.joinedBefore);
  const remember = (patch: Partial<AccountFilterValues>) => {
    draft.current = { ...draft.current, ...patch };
  };
  const [seenClearRevision, setSeenClearRevision] = useState(clearRevision);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  if (seenClearRevision !== clearRevision) {
    // A clear can start outside this form (the table's empty state), and the
    // drafts must reset in place: a keyed remount would swap the search input
    // out from under the operator.
    setSeenClearRevision(clearRevision);
    setQuery('');
    setPlanFilter('');
    setAccountStatusFilter('');
    setAdminsOnly(false);
    setJoinedAfter('');
    setJoinedBefore('');
    setFiltersOpen(false);
  }
  const datesInverted = Boolean(joinedAfter && joinedBefore && joinedAfter > joinedBefore);
  const apply = () => {
    if (datesInverted) return;
    setFiltersOpen(false);
    onApply({
      q: query.trim(),
      plan: planFilter,
      accountStatus: accountStatusFilter,
      adminsOnly,
      joinedAfter,
      joinedBefore,
    });
  };
  return (
    <>
      <div className="border-b border-edge p-3">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 id="accounts-directory-title" className="text-sm font-semibold text-ink">
              Account directory
            </h2>
            <p className="text-[11px] text-ink3">
              {rangeStart}–{rangeEnd} of {total.toLocaleString()} accounts
            </p>
          </div>
          <form
            className="flex min-w-0 flex-1 flex-wrap gap-2 lg:max-w-2xl lg:justify-end"
            onSubmit={(event) => {
              event.preventDefault();
              apply();
            }}
          >
            <label className="relative min-w-[12rem] flex-1 lg:max-w-sm">
              <span className="sr-only">Search accounts</span>
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3" />
              <input
                className={cn(inputCls, 'pl-8')}
                value={query}
                onChange={(event) => {
                  remember({ q: event.target.value });
                  setQuery(event.target.value);
                }}
                placeholder="Email, name, or profile id"
              />
            </label>
            <button type="submit" className={primaryBtnCls}>
              Search
            </button>
            <label className="sr-only" htmlFor="accounts-sort">
              Sort accounts
            </label>
            <select
              id="accounts-sort"
              className={cn(inputCls, 'w-auto')}
              value={sortValue}
              onChange={(event) => onSortChange(event.target.value)}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <button
              ref={filterButtonRef}
              type="button"
              className={cn(
                btnCls,
                activeFilterCount > 0 &&
                  'border-[color:color-mix(in_srgb,var(--accent)_40%,transparent)] text-accent',
              )}
              aria-haspopup="dialog"
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen((open) => !open)}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" /> Filters
              {activeFilterCount > 0 ? (
                <span className="rounded-full bg-accent px-1.5 text-[10px] text-accent-contrast">
                  {activeFilterCount}
                </span>
              ) : null}
            </button>
          </form>
        </div>
        {appliedSummary ? (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-[color:color-mix(in_srgb,var(--accent)_25%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_8%,transparent)] px-2 py-0.5 text-[11px] font-semibold text-accent">
              <Filter className="h-3 w-3" /> {appliedSummary}
            </span>
            <button
              type="button"
              className="text-[11px] font-semibold text-ink3 hover:text-accent"
              onClick={onClear}
            >
              Clear all
            </button>
          </div>
        ) : null}
      </div>

      <Popover
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        anchorRef={filterButtonRef}
        label="Account filters"
        className="w-[min(22rem,calc(100vw-1rem))] p-3"
      >
        <div className="mb-3 flex items-start gap-2">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] text-accent">
            <Filter className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-bold text-ink">Refine accounts</p>
            <p className="text-[11px] text-ink3">
              Combine plan, status, staff access, and signup date.
            </p>
          </div>
        </div>
        <div className="space-y-3">
          <Field label="Plan">
            <select
              data-popover-autofocus
              className={inputCls}
              value={planFilter}
              onChange={(event) => {
                remember({ plan: event.target.value });
                setPlanFilter(event.target.value);
              }}
            >
              <option value="">Any plan</option>
              {planIds.map((planId) => (
                <option key={planId} value={planId}>
                  {planId}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Account status">
            <select
              className={inputCls}
              value={accountStatusFilter}
              onChange={(event) => {
                remember({ accountStatus: event.target.value });
                setAccountStatusFilter(event.target.value);
              }}
            >
              <option value="">Any status</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Joined from">
              <input
                type="date"
                className={inputCls}
                value={joinedAfter}
                max={joinedBefore || undefined}
                onChange={(event) => {
                  remember({ joinedAfter: event.target.value });
                  setJoinedAfter(event.target.value);
                }}
              />
            </Field>
            <Field label="Joined through">
              <input
                type="date"
                className={inputCls}
                value={joinedBefore}
                min={joinedAfter || undefined}
                onChange={(event) => {
                  remember({ joinedBefore: event.target.value });
                  setJoinedBefore(event.target.value);
                }}
              />
            </Field>
          </div>
          {datesInverted ? (
            <p className="text-[11px] text-bad" role="alert">
              The start date is after the end date.
            </p>
          ) : null}
          <label className="flex min-h-10 items-center gap-2 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_50%,transparent)] px-3 text-xs font-semibold text-ink2">
            <input
              type="checkbox"
              checked={adminsOnly}
              onChange={(event) => {
                remember({ adminsOnly: event.target.checked });
                setAdminsOnly(event.target.checked);
              }}
            />
            Admins & staff
          </label>
          <div className="flex justify-end gap-2 border-t border-edge pt-3">
            <button type="button" className={btnCls} onClick={onClear}>
              Clear
            </button>
            <button
              type="button"
              className={primaryBtnCls}
              disabled={datesInverted}
              onClick={apply}
            >
              Apply filters
            </button>
          </div>
        </div>
      </Popover>
    </>
  );
}

function AccountIdentity({ user, isSelf }: { user: Profile; isSelf: boolean }) {
  const role = resolveAdminRole(user);
  return (
    <div className="flex items-start gap-3 rounded-xl border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_35%,transparent)] p-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-[color:color-mix(in_srgb,var(--accent)_25%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] text-xs font-extrabold uppercase text-accent">
        {profileInitials(user)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <h3 className="truncate text-sm font-bold text-ink" title={user.display_name}>
            {user.display_name}
          </h3>
          {isSelf ? (
            <span className="rounded border border-edge px-1 text-[9px] font-semibold uppercase tracking-wider text-ink3">
              you
            </span>
          ) : null}
        </div>
        <p className="truncate text-[11px] text-ink3" title={user.email ?? undefined}>
          {user.email}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <span className={consoleChrome.badge}>{user.plan_id ?? 'free'}</span>
          {role ? (
            <span
              className={cn(
                consoleChrome.badge,
                'border-[color:color-mix(in_srgb,var(--warn)_35%,transparent)] text-warn',
              )}
            >
              {role}
            </span>
          ) : null}
          <span
            className={cn(
              consoleChrome.badge,
              user.account_status === 'suspended'
                ? 'border-[color:color-mix(in_srgb,var(--bad)_35%,transparent)] text-bad'
                : 'border-[color:color-mix(in_srgb,var(--good)_35%,transparent)] text-good',
            )}
          >
            {user.account_status === 'suspended' ? 'suspended' : 'active'}
          </span>
        </div>
      </div>
    </div>
  );
}

/** A count from the record; an older server that omits it reads as zero. */
function countText(value: number): string {
  return Number.isFinite(value) ? value.toLocaleString() : '0';
}

function DetailLoadingState() {
  return <LoadingLine>Loading user…</LoadingLine>;
}

function ProfilePanel({
  detail,
  canEditAdminRole,
  canEditUsers,
  onChange,
}: {
  detail: AdminUserDetail;
  canEditAdminRole: boolean;
  canEditUsers: boolean;
  onChange: (p: Profile) => void;
}) {
  const { toast } = useToast();
  const roleValue = resolveAdminRole(detail);
  const [displayName, setDisplayName] = useState(detail.display_name);
  const [savingName, setSavingName] = useState(false);
  // `detail` is refetched in place after an account op — anonymizing rewrites the
  // name — so the field has to follow the record when it actually moves. Guarded
  // on the last synced value rather than run bare: a bare sync effect also fires
  // once on mount, and that redundant `setDisplayName` is queued behind the paint.
  // A keystroke landing in that window is enqueued first and then overwritten by
  // the effect, silently swallowing the edit and leaving the dirty guard clean.
  const syncedName = useRef(detail.display_name);
  useEffect(() => {
    if (syncedName.current === detail.display_name) return;
    syncedName.current = detail.display_name;
    setDisplayName(detail.display_name);
  }, [detail.display_name]);
  const nameDirty = displayName.trim() !== detail.display_name;
  // Registers with the console's dirty owners so hiding or maximizing the
  // Profile channel cannot drop a typed name without asking.
  useUnsavedChangesWarning(nameDirty);

  const commitDisplayName = async () => {
    const next = displayName.trim();
    if (next === detail.display_name) return;
    if (!next) {
      toast('Display name is required', 'bad');
      return;
    }
    setSavingName(true);
    try {
      const res = await patchAdminUser(detail.id, { display_name: next });
      // `res.data`, not a local merge: the server normalises the name and
      // returns the rest of the record along with it.
      if (res.ok) {
        onChange(res.data);
        toast('Display name saved', 'good');
      } else toast(res.error, 'bad');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not update display name', 'bad');
    } finally {
      setSavingName(false);
    }
  };

  return (
    <div className="space-y-3">
      <StatGrid className="md:grid-cols-2 xl:grid-cols-2">
        <StatCard
          label="XP"
          value={countText(detail.xp)}
          icon={Sparkles}
          tone="accent"
          info={{
            summary: 'The account’s XP total. Adjust it on Security & activity (Accounts edit).',
          }}
        />
        <StatCard
          label="Level"
          value={countText(detail.level)}
          icon={Trophy}
          tone="good"
          info={{ summary: 'The level the learner app derives from XP.' }}
        />
      </StatGrid>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-2 text-[10px] text-ink3">
        <div className="col-span-full rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-2 py-1.5">
          <p className="font-mono uppercase tracking-wider">Created</p>
          <p className="text-xs text-ink">{detail.created_at?.slice(0, 10) ?? '—'}</p>
        </div>
        <div className="col-span-full rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-2 py-1.5">
          <p className="font-mono uppercase tracking-wider">Account status</p>
          <p
            className={cn(
              'text-xs font-semibold',
              detail.account_status === 'suspended' ? 'text-bad' : 'text-good',
            )}
          >
            {detail.account_status ?? 'active'}
          </p>
          {detail.suspension_reason ? (
            <p className="mt-1 text-[10px] text-ink3">{detail.suspension_reason}</p>
          ) : null}
        </div>
      </div>
      {/* Explicit save, not blur: a stray keystroke plus a click elsewhere used
          to write to production with no way to abandon the edit. */}
      <Field
        label="Display name"
        {...(!canEditUsers
          ? { hint: 'Requires Accounts edit access' }
          : nameDirty
            ? { hint: 'Unsaved — press Save name.' }
            : {})}
      >
        <input
          className={inputCls}
          value={displayName}
          disabled={savingName || !canEditUsers}
          onChange={(e) => setDisplayName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !isImeComposing(e)) {
              e.preventDefault();
              void commitDisplayName();
            }
          }}
        />
      </Field>
      <button
        type="button"
        className={primaryBtnCls}
        disabled={!nameDirty || savingName || !canEditUsers}
        {...(canEditUsers ? {} : { title: 'Requires Accounts edit access' })}
        onClick={() => void commitDisplayName()}
      >
        {savingName ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Save className="h-3.5 w-3.5" />
        )}
        Save name
      </button>
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink3">
          Admin role
        </p>
        <div className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-2.5 py-2">
          <p className="text-xs font-semibold text-ink">
            {roleValue ? ADMIN_ROLE_LABELS[roleValue] : 'No admin access'}
          </p>
          {canEditAdminRole ? (
            <GuardedLink
              to="/admin/access"
              className="mt-0.5 inline-block text-xs font-medium text-accent hover:underline"
            >
              Manage roles and module grants in Admin Access
            </GuardedLink>
          ) : (
            <p className="mt-0.5 text-[10px] text-ink3">
              Only the platform owner can change roles.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
