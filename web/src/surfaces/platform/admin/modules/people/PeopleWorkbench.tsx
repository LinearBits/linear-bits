import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ContactRoundIcon, RefreshCwIcon } from 'lucide-react';
import { relativeTime } from '@linearbits/shared/ui/relativeTime';
import { cn } from '@linearbits/shared/ui/cn';
import { formatDateTime, READABLE_DATE_TIME } from '@admin/lib/format';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { AdminTable, type AdminColumn } from '@admin/shell/AdminTable';
import { consoleChrome } from '@admin/shell/console/consoleChrome';
import { btnCls, ErrorRetry, inputCls } from '@admin/shell/forms/adminFormUi';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { fetchPeoplePage, type PersonRow } from './peopleApi';
import { PersonSheet } from './PersonSheet';
import { GOOD_BADGE, humanWord, VerifiedBadge } from './peoplePresentation';

type ListState = {
  status: 'loading' | 'ready' | 'error';
  /** The search the rows and cursor belong to: the server cursor ignores `q`. */
  q: string;
  rows: readonly PersonRow[];
  nextCursor: string;
  erpVisible: boolean;
  error: string;
  loadingMore: boolean;
};

const INITIAL: ListState = {
  status: 'loading',
  q: '',
  rows: [],
  nextCursor: '',
  erpVisible: false,
  error: '',
  loadingMore: false,
};

function mergeRows(current: readonly PersonRow[], next: readonly PersonRow[]): PersonRow[] {
  const seen = new Set(current.map((row) => row.profileId));
  return [...current, ...next.filter((row) => !seen.has(row.profileId))];
}

/**
 * Admin → People: who an account is across LinearBits — its Learn identity,
 * Jobs hiring teams and (for the owner or ERP Platform access) its ERP
 * accounts. Rides the Accounts grant, exactly as `/api/admin/people` checks it.
 */
export function PeopleWorkbench() {
  const [searchParams, setSearchParams] = useSearchParams();
  const q = (searchParams.get('q') ?? '').trim();
  const openId = searchParams.get('open');
  const request = useLatestRequest();
  const [list, setList] = useState<ListState>(INITIAL);
  const [reload, setReload] = useState(0);
  const [draft, setDraft] = useState(q);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const updateParams = useCallback(
    (patch: Record<string, string | null>) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(patch)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  useEffect(() => {
    setDraft((current) => (current.trim() === q ? current : q));
  }, [q]);
  useEffect(() => {
    if (draft.trim() === q) return;
    const timer = setTimeout(() => updateParams({ q: draftRef.current.trim() || null }), 300);
    return () => clearTimeout(timer);
  }, [draft, q, updateParams]);

  useEffect(() => {
    const id = request.begin();
    setList((current) => ({ ...current, status: 'loading', loadingMore: false }));
    void fetchPeoplePage({ q }).then((res) => {
      if (!request.isLatest(id)) return;
      setList((current) =>
        res.ok
          ? {
              status: 'ready',
              q,
              rows: res.data.rows,
              nextCursor: res.data.nextCursor,
              erpVisible: res.data.erpVisible,
              error: '',
              loadingMore: false,
            }
          : current.q === q
            ? { ...current, status: 'error', error: res.error, loadingMore: false }
            : // Another search's rows and cursor: "Load more" would page that
              // search's cursor under this `q` and merge the two.
              { ...INITIAL, q, status: 'error', error: res.error },
      );
    });
  }, [q, reload, request]);

  const loadMore = () => {
    const cursor = list.nextCursor;
    if (!cursor || list.loadingMore || list.q !== q) return;
    const id = request.begin();
    setList((current) => ({ ...current, loadingMore: true, error: '' }));
    void fetchPeoplePage({ q, cursor }).then((res) => {
      if (!request.isLatest(id)) return;
      setList((current) =>
        res.ok
          ? {
              ...current,
              status: 'ready',
              rows: mergeRows(current.rows, res.data.rows),
              nextCursor: res.data.nextCursor,
              erpVisible: res.data.erpVisible,
              loadingMore: false,
            }
          : { ...current, error: res.error, loadingMore: false },
      );
    });
  };

  const erpVisible = list.erpVisible;
  const columns = useMemo<AdminColumn<PersonRow>[]>(
    () => [
      {
        id: 'name',
        header: 'Name',
        cell: (row) => (
          <span className="block min-w-[9rem] truncate font-medium text-ink">
            {row.displayName || '—'}
          </span>
        ),
      },
      {
        id: 'email',
        header: 'Email',
        cell: (row) => (
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-ink2" title={row.email}>
              {row.email || '—'}
            </span>
            {row.email ? <VerifiedBadge verified={row.emailVerified} /> : null}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: (row) => (
          <span
            className={cn(
              'inline-flex items-center gap-1.5 text-[11px] font-semibold',
              row.accountStatus === 'suspended' ? 'text-bad' : 'text-good',
            )}
          >
            <span className="size-1.5 rounded-full bg-current" />
            {humanWord(row.accountStatus)}
          </span>
        ),
      },
      {
        id: 'teams',
        header: 'Jobs teams',
        hideBelow: 'md',
        cell: (row) =>
          row.employers.length === 0 ? (
            <span className="text-ink3">—</span>
          ) : (
            <span className="flex max-w-[16rem] flex-wrap items-center gap-1">
              {row.employers.map((team) => (
                <span
                  key={team.organizationId}
                  className={team.erpLinked ? GOOD_BADGE : consoleChrome.badge}
                  title={`${humanWord(team.role)}${team.erpLinked ? ' · ERP linked' : ''}`}
                >
                  {team.organizationName}
                </span>
              ))}
            </span>
          ),
      },
      {
        id: 'erp',
        header: 'ERP accounts',
        hideBelow: 'lg',
        cell: (row) =>
          !erpVisible || !row.erpAccounts || row.erpAccounts.length === 0 ? (
            <span className="text-ink3">—</span>
          ) : (
            <span className="block max-w-[14rem] truncate text-ink2">
              {row.erpAccounts.map((account) => account.tenantName).join(', ')}
            </span>
          ),
      },
      {
        id: 'created',
        header: 'Created',
        hideBelow: 'sm',
        className: 'whitespace-nowrap',
        cell: (row) =>
          row.createdAt ? (
            <span
              title={formatDateTime(row.createdAt, READABLE_DATE_TIME)}
              className="tabular-nums text-ink3"
            >
              {relativeTime(row.createdAt)}
            </span>
          ) : (
            <span className="text-ink3">—</span>
          ),
      },
    ],
    [erpVisible],
  );

  const openRow = list.rows.find((row) => row.profileId === openId) ?? null;
  const shown = list.rows.length;

  return (
    <div
      className="admin-workbench-shell flex h-full min-h-0 flex-col bg-bg"
      data-admin-workbench="people"
    >
      <ModuleHeader
        icon={ContactRoundIcon}
        title="People"
        subtitle="One account across Learn, Jobs and the ERP"
        accent="#38bdf8"
        meta={
          <span className={consoleChrome.badge} aria-live="polite">
            {shown.toLocaleString()}
            {list.nextCursor ? '+' : ''} {shown === 1 ? 'person' : 'people'}
          </span>
        }
        actions={
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            onClick={() => setReload((n) => n + 1)}
            disabled={list.status === 'loading'}
          >
            <RefreshCwIcon
              className={cn('h-3.5 w-3.5', list.status === 'loading' && 'animate-spin')}
              aria-hidden="true"
            />
            Refresh
          </button>
        }
      />
      <div
        role="search"
        aria-label="Search people"
        className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-[color:color-mix(in_srgb,var(--border)_70%,transparent)] bg-[color:color-mix(in_srgb,var(--surface)_40%,transparent)] px-3 py-2"
      >
        <input
          type="search"
          aria-label="Search by name or email"
          placeholder="Name or email…"
          value={draft}
          maxLength={200}
          onChange={(event) => setDraft(event.target.value)}
          className={cn(inputCls, 'min-h-8 w-64 flex-none')}
        />
        {!erpVisible && list.status === 'ready' ? (
          <span className="text-[11px] text-ink3">
            ERP accounts show with owner or ERP Platform access.
          </span>
        ) : null}
      </div>
      {list.error ? (
        <div className="shrink-0 px-3 pt-2">
          <ErrorRetry
            message={list.error}
            onRetry={() => setReload((n) => n + 1)}
            layout="banner"
          />
        </div>
      ) : null}
      <AdminTable
        label="People"
        rows={list.rows}
        columns={columns}
        rowKey={(row) => row.profileId}
        onRowClick={(row) => updateParams({ open: row.profileId })}
        activeKey={openId}
        loading={list.status === 'loading'}
        minWidth="44rem"
        empty={
          <div className={consoleChrome.empty}>
            {list.status === 'error'
              ? 'People could not be loaded.'
              : q
                ? 'No one matches this search.'
                : 'No accounts yet.'}
          </div>
        }
      />
      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[color:color-mix(in_srgb,var(--border)_70%,transparent)] bg-[color:color-mix(in_srgb,var(--surface)_40%,transparent)] px-3 py-1.5 text-[11px] text-ink3">
        <span>
          {shown === 0
            ? 'No people'
            : `${shown.toLocaleString()} shown${list.nextCursor ? ', more to load' : ''}`}
        </span>
        {list.nextCursor ? (
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            onClick={loadMore}
            disabled={list.loadingMore || list.status === 'loading'}
          >
            {list.loadingMore ? 'Loading…' : 'Load more'}
          </button>
        ) : null}
      </div>
      <PersonSheet
        profileId={openId}
        preview={openRow}
        onClose={() => updateParams({ open: null })}
      />
    </div>
  );
}
