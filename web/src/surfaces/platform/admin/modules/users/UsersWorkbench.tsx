import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AwardIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  DownloadIcon,
  Loader2Icon,
  RefreshCwIcon,
  UsersIcon,
  XIcon,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { type Profile } from '@linearbits/shared/api/types';
import {
  getAdminUser,
  listAdminUsers,
  type AdminUserDetail,
} from '@linearbits/shared/api/adminUsersApi';
import { copyText } from '@linearbits/shared/browser/clipboard';
import {
  isPlatformOwner,
  profileCanAccessModule,
  resolveAdminRole,
} from '@linearbits/shared/permissions';
import { btnCls, Pager } from '@admin/shell/forms/adminFormUi';
import { AdminTabs, type AdminTabOption } from '@admin/shell/AdminTabs';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import type { AdminTableSort } from '@admin/shell/AdminTable';
import { downloadCsv } from '@admin/lib/csv';
import { UsersTable } from './UsersTable';
import { CredentialTrustPanel } from './CredentialTrustPanel';
import { AccountFilters } from './UserAccountFilters';
import { UserWorkspacePane, type UserDetailTab } from './UserWorkspacePane';
import { cn } from '@admin/lib/cn';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { useAuth } from '@admin/shell/adminAuth';
import { useGuardedAction } from '@admin/shell/navigationGuard';
import { useToast } from '@admin/shell/ToastProvider';
import { usePlanOptions } from '../billing/usePlanOptions';
import {
  EMPTY_ACCOUNT_FILTERS,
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

type UsersPageTab = 'accounts' | 'credentials';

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
      icon: UsersIcon,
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
            icon: AwardIcon,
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
      className="admin-users-page admin-workbench-shell bg-studio"
      data-admin-workbench="users"
      data-admin-workbench-state={loading ? 'loading' : listError ? 'error' : 'ready'}
    >
      <ModuleHeader
        icon={UsersIcon}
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
                tabIndex={0}
                type="button"
                className={btnCls}
                disabled={exporting || loading || total === 0}
                title={`Export the current filter as CSV (up to ${USERS_EXPORT_CAP.toLocaleString()} rows)`}
                onClick={() => void exportFiltered()}
              >
                {exporting ? (
                  <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <DownloadIcon className="h-3.5 w-3.5" />
                )}
                Export CSV
              </button>
            ) : null}
            <button
              tabIndex={loading ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={loading}
              onClick={requestRefresh}
            >
              <RefreshCwIcon className={cn('h-3.5 w-3.5', loading && 'animate-spin')} /> Refresh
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
              className="flex min-h-[30rem] min-w-0 flex-col overflow-y-auto rounded-[var(--radius)] border border-border-default bg-surface-100"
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
                  className="flex flex-wrap items-center gap-1.5 border-b border-border-brand bg-brand-200/20 px-3 py-1.5 text-[11px]"
                >
                  <span className="font-semibold text-ink2">
                    {checked.size.toLocaleString()} selected
                  </span>
                  <button
                    tabIndex={exporting ? -1 : 0}
                    type="button"
                    className={btnCls}
                    disabled={exporting}
                    onClick={() => void exportChecked()}
                  >
                    <DownloadIcon className="h-3.5 w-3.5" /> Export selected
                  </button>
                  <button
                    tabIndex={0}
                    type="button"
                    className={btnCls}
                    onClick={() => void copyCheckedEmails()}
                  >
                    <CopyIcon className="h-3.5 w-3.5" /> Copy emails
                  </button>
                  <button
                    tabIndex={0}
                    type="button"
                    className={cn(btnCls, 'ms-auto')}
                    onClick={() => setChecked(new Map())}
                  >
                    <XIcon className="h-3.5 w-3.5" /> Clear selection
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

              <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border-default bg-surface-75 px-3 py-2 text-[11px] text-foreground-lighter">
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
                      <ChevronLeftIcon className="h-3.5 w-3.5" /> Previous
                    </>
                  }
                  next={
                    <>
                      Next <ChevronRightIcon className="h-3.5 w-3.5" />
                    </>
                  }
                />
              </footer>
            </section>

            <UserWorkspacePane
              workspaceRef={workspaceRef}
              detailLoading={detailLoading}
              detailError={detailError}
              detail={detail}
              currentProfileId={profile?.id}
              detailTab={detailTab}
              profileEditorRevision={profileEditorRevision}
              canEditAdminRole={canEditAdminRole}
              canEditUsers={canEditUsers}
              onRetryDetail={reopen}
              onDetailTabChange={requestDetailTab}
              onProfileChange={onProfileChange}
              onAccountUpdated={(userId) => {
                void openUser(userId);
                void load();
              }}
            />
          </div>
        ) : (
          <section
            id="users-page-panel-credentials"
            role="tabpanel"
            aria-labelledby="users-page-tab-credentials"
            data-testid="panel-credentials"
            className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-[var(--radius)] border border-border-default bg-surface-100 p-3"
          >
            <div className="mb-3 flex shrink-0 items-center gap-2.5 border-b border-border-default pb-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] text-bad">
                <AwardIcon className="h-4 w-4" />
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
