import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { DownloadIcon, RefreshCwIcon, ScrollTextIcon, ServerCogIcon, XIcon } from 'lucide-react';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { plural } from '@/lib/utils/plural';
import { profileCanAccessModule, type AdminModuleId } from '@linearbits/shared/permissions';
import { useAuth } from '@admin/shell/adminAuth';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import { relativeTime } from '@linearbits/shared/ui/relativeTime';
import { cn } from '@linearbits/shared/ui/cn';
import { downloadCsv } from '@admin/lib/csv';
import { formatDateTime, READABLE_DATE_TIME } from '@admin/lib/format';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { fetchResourceCatalog } from '@admin/modules/data/resourceApi';
import { AdminTable, type AdminColumn } from '@admin/shell/AdminTable';
import { consoleChrome } from '@admin/shell/console/consoleChrome';
import { btnCls, ErrorRetry, inputCls, Pager } from '@admin/shell/forms/adminFormUi';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { GuardedLink } from '@admin/shell/navigationGuard';
import { useToast } from '@admin/shell/ToastProvider';
import {
  AUDIT_EXPORT_CAP,
  EMPTY_AUDIT_FILTERS,
  fetchAuditExport,
  fetchAuditFacets,
  fetchAuditPage,
  type AuditFacets,
  type AuditFilters,
  type AuditListRow,
} from './auditApi';
import { AuditEntrySheet } from './AuditEntrySheet';
import { AUDIT_TONE_CLASS, auditActionTone, auditRecordHref } from './auditPresentation';

const AUDIT_PAGE_SIZE = 50;

/** URL key of each filter. */
const AUDIT_URL_PARAM: Record<keyof AuditFilters, string> = {
  q: 'q',
  source: 'source',
  action: 'action',
  resource: 'resource',
  actorEmail: 'actor_email',
  since: 'from',
  until: 'to',
  recordId: 'record',
};

const FILTER_KEYS = Object.keys(AUDIT_URL_PARAM) as (keyof AuditFilters)[];
const TEXT_KEYS = ['q', 'actorEmail', 'recordId'] as const;
type TextKey = (typeof TEXT_KEYS)[number];

function auditFiltersFromParams(params: URLSearchParams): AuditFilters {
  const out = { ...EMPTY_AUDIT_FILTERS };
  for (const key of FILTER_KEYS) {
    out[key] = params.get(AUDIT_URL_PARAM[key]) ?? '';
  }
  return out;
}

function pageFromParams(params: URLSearchParams): number {
  const n = Number(params.get('page'));
  return Number.isSafeInteger(n) && n > 1 ? n - 1 : 0;
}

const CSV_COLUMNS = [
  { header: 'id', value: (row: AuditListRow) => row.id },
  { header: 'created_at', value: (row: AuditListRow) => row.created_at },
  { header: 'source_domain', value: (row: AuditListRow) => row.source_domain ?? '' },
  { header: 'actor_email', value: (row: AuditListRow) => row.actor_email },
  { header: 'actor_role', value: (row: AuditListRow) => row.actor_role },
  { header: 'action', value: (row: AuditListRow) => row.action },
  { header: 'resource', value: (row: AuditListRow) => row.resource },
  { header: 'record_id', value: (row: AuditListRow) => row.record_id },
  { header: 'summary', value: (row: AuditListRow) => row.summary },
  { header: 'ip', value: (row: AuditListRow) => row.ip },
  { header: 'request_id', value: (row: AuditListRow) => row.request_id },
];

type ListState =
  | { status: 'loading'; rows: AuditListRow[]; total: number }
  | { status: 'ready'; rows: AuditListRow[]; total: number }
  | { status: 'error'; rows: AuditListRow[]; total: number; error: string };

function FacetSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: AuditFacets['actions'];
  onChange: (value: string) => void;
}) {
  // A value from a shared link that is outside the last year's facets still
  // has to show as selected, not silently read as "All".
  const known = !value || options.some((option) => option.value === value);
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={cn(inputCls, 'min-h-8 w-auto max-w-[11rem]')}
    >
      <option value="">All {label.toLowerCase()}s</option>
      {known ? null : <option value={value}>{value}</option>}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.value} ({option.count})
        </option>
      ))}
    </select>
  );
}

const EMPTY_FACETS: AuditFacets = { actions: [], resources: [], sources: [] };

export function AuditWorkbench() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();
  const { profile } = useAuth();
  // Every link target (users, feedback, flags, database) is a grantable module,
  // so the shared grant check answers it without importing the registry, which
  // lazy-loads this workbench and would close an import cycle.
  const canOpen = useCallback(
    (moduleId: string) => profileCanAccessModule(profile, moduleId as AdminModuleId, 'view'),
    [profile],
  );
  const request = useLatestRequest();
  const filters = useMemo(() => auditFiltersFromParams(searchParams), [searchParams]);
  const filterKey = JSON.stringify(filters);
  const page = pageFromParams(searchParams);
  const openId = searchParams.get('open');

  const [list, setList] = useState<ListState>({ status: 'loading', rows: [], total: 0 });
  const [reload, setReload] = useState(0);
  const [exporting, setExporting] = useState(false);

  const updateParams = useCallback(
    (patch: Record<string, string | null>, resetPage = true) => {
      setSearchParams(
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
    },
    [setSearchParams],
  );

  const setFilter = useCallback(
    (key: keyof AuditFilters, value: string) =>
      updateParams({ [AUDIT_URL_PARAM[key]]: value.trim() }),
    [updateParams],
  );

  // Text fields type into a draft and reach the URL (and the server) debounced.
  const [drafts, setDrafts] = useState<Record<TextKey, string>>(() => ({
    q: filters.q,
    actorEmail: filters.actorEmail,
    recordId: filters.recordId,
  }));
  const draftsRef = useRef(drafts);
  draftsRef.current = drafts;
  useEffect(() => {
    // The URL moved on its own (Clear, a pasted link): drafts follow it.
    setDrafts((current) => {
      const next = { q: filters.q, actorEmail: filters.actorEmail, recordId: filters.recordId };
      return TEXT_KEYS.every((key) => current[key].trim() === next[key]) ? current : next;
    });
  }, [filters.q, filters.actorEmail, filters.recordId]);
  useEffect(() => {
    const pending = TEXT_KEYS.filter((key) => drafts[key].trim() !== filters[key]);
    if (pending.length === 0) return;
    const timer = setTimeout(() => {
      updateParams(
        Object.fromEntries(
          pending.map((key) => [AUDIT_URL_PARAM[key], draftsRef.current[key].trim()]),
        ),
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [drafts, filters, updateParams]);

  useEffect(() => {
    const id = request.begin();
    setList((current) => ({ status: 'loading', rows: current.rows, total: current.total }));
    void fetchAuditPage(filters, page * AUDIT_PAGE_SIZE, AUDIT_PAGE_SIZE).then((res) => {
      if (!request.isLatest(id)) return;
      setList((current) =>
        res.ok
          ? { status: 'ready', rows: res.data.rows, total: res.data.total }
          : { status: 'error', rows: current.rows, total: current.total, error: res.error },
      );
    });
    // filterKey stands in for the filters object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey, page, reload, request]);

  const facetsQuery = useAccountQuery(
    accountQuery(
      ['admin', 'audit', 'facets'],
      async () => {
        const res = await fetchAuditFacets();
        if (!res.ok) {
          throw new Error(res.error || 'Could not load the action and resource filters.');
        }
        return res.data;
      },
      { staleTime: 0 },
    ),
  );
  const catalogQuery = useAccountQuery(
    accountQuery(
      ['admin', 'audit', 'resource-catalog'],
      async () => {
        const catalog = await fetchResourceCatalog();
        return new Set(catalog.map((meta) => meta.name));
      },
      { staleTime: 0 },
    ),
  );
  const facets = facetsQuery.data ?? EMPTY_FACETS;
  const facetsError = facetsQuery.error ? facetsQuery.error.message : null;
  const tables = useMemo<ReadonlySet<string>>(
    () => catalogQuery.data ?? new Set<string>(),
    [catalogQuery.data],
  );
  const refreshAll = () => {
    setReload((n) => n + 1);
    void facetsQuery.refetch();
    void catalogQuery.refetch();
  };

  const hasFilters = FILTER_KEYS.some((key) => filters[key] !== '');
  const clearFilters = () => {
    setDrafts({ q: '', actorEmail: '', recordId: '' });
    updateParams(Object.fromEntries(FILTER_KEYS.map((key) => [AUDIT_URL_PARAM[key], null])));
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const res = await fetchAuditExport(filters);
      if (!res.ok) {
        toast(`Export failed: ${res.error}`, 'bad');
        return;
      }
      try {
        await recordConsoleExport('audit_log', res.data.rows.length, filters);
      } catch (error) {
        toast(
          `Export not recorded, so no file was made: ${error instanceof Error ? error.message : String(error)}`,
          'bad',
        );
        return;
      }
      downloadCsv('audit-log', CSV_COLUMNS, res.data.rows);
      if (res.data.capped) {
        toast(
          `Exported the newest ${res.data.rows.length.toLocaleString()} of ${res.data.total.toLocaleString()} ${plural(res.data.total, 'entry', 'entries')} (cap ${AUDIT_EXPORT_CAP.toLocaleString()}). Narrow the filter for the rest.`,
          'info',
        );
      } else {
        toast(
          `Exported ${res.data.rows.length.toLocaleString()} ${plural(res.data.rows.length, 'entry', 'entries')}`,
          'good',
        );
      }
    } finally {
      setExporting(false);
    }
  };

  const columns = useMemo<AdminColumn<AuditListRow>[]>(
    () => [
      {
        id: 'when',
        header: 'When',
        className: 'whitespace-nowrap',
        cell: (row) => (
          <time
            dateTime={row.created_at}
            title={formatDateTime(row.created_at, READABLE_DATE_TIME)}
            className="border-b border-dashed border-border-muted font-mono text-xs tabular-nums text-foreground-light"
          >
            {relativeTime(row.created_at)}
          </time>
        ),
      },
      {
        id: 'actor',
        header: 'Actor',
        cell: (row) => (
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-ink">{row.actor_email ?? 'system'}</span>
            {row.actor_role ? <span className={consoleChrome.badge}>{row.actor_role}</span> : null}
          </span>
        ),
      },
      {
        id: 'source',
        header: 'Source',
        hideBelow: 'md',
        cell: (row) => (
          <span className={consoleChrome.badge}>{row.source_domain || 'pad_admin'}</span>
        ),
      },
      {
        id: 'action',
        header: 'Action',
        cell: (row) => (
          <span className={cn(consoleChrome.badge, AUDIT_TONE_CLASS[auditActionTone(row.action)])}>
            {row.action}
          </span>
        ),
      },
      {
        id: 'resource',
        header: 'Resource',
        hideBelow: 'md',
        cell: (row) => <span className="font-mono text-[11px]">{row.resource}</span>,
      },
      {
        id: 'record',
        header: 'Record',
        hideBelow: 'lg',
        cell: (row) => {
          if (!row.record_id) return <span className="text-ink3">—</span>;
          const href = auditRecordHref(row.resource, row.record_id, tables, canOpen);
          const text = (
            <span
              className="block max-w-[10rem] truncate font-mono text-[11px]"
              title={row.record_id}
            >
              {row.record_id}
            </span>
          );
          return href ? (
            <Link
              to={href}
              onClick={(event) => event.stopPropagation()}
              className="text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]"
            >
              {text}
            </Link>
          ) : (
            text
          );
        },
      },
      {
        id: 'summary',
        header: 'Summary',
        cell: (row) => (
          <span className="line-clamp-2 min-w-[12rem] text-ink2" title={row.summary ?? undefined}>
            {row.summary ?? '—'}
          </span>
        ),
      },
    ],
    [canOpen, tables],
  );

  const openRow = list.rows.find((row) => String(row.id) === openId) ?? null;

  return (
    <div
      className="admin-workbench-shell flex h-full min-h-0 flex-col bg-studio"
      data-admin-workbench="audit"
    >
      <ModuleHeader
        icon={ScrollTextIcon}
        title="Audit log"
        subtitle="Who changed what, and when"
        accent="#60a5fa"
        meta={
          <span className={consoleChrome.badge} aria-live="polite">
            {list.total.toLocaleString()} {list.total === 1 ? 'entry' : 'entries'}
          </span>
        }
        actions={
          <>
            {canOpen('erp-platform') ? (
              <GuardedLink to="/admin/erp?tab=logs" className={btnCls}>
                <ServerCogIcon className="h-3.5 w-3.5" aria-hidden="true" />
                ERP logs
              </GuardedLink>
            ) : null}
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              onClick={refreshAll}
              disabled={list.status === 'loading'}
            >
              <RefreshCwIcon
                className={cn('h-3.5 w-3.5', list.status === 'loading' && 'animate-spin')}
                aria-hidden="true"
              />
              Refresh
            </button>
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              onClick={() => void exportCsv()}
              disabled={exporting || list.total === 0}
            >
              <DownloadIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {exporting ? 'Exporting…' : 'Export CSV'}
            </button>
          </>
        }
      />
      <div
        role="search"
        aria-label="Filter audit log"
        className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-border-default bg-surface-75 px-3 py-2"
      >
        <input
          type="search"
          aria-label="Search summary, record or actor"
          placeholder="Search summary, record, actor…"
          value={drafts.q}
          onChange={(event) => setDrafts((d) => ({ ...d, q: event.target.value }))}
          className={cn(inputCls, 'min-h-8 w-56 flex-none')}
        />
        <FacetSelect
          label="Source"
          value={filters.source}
          options={
            facets.sources && facets.sources.length > 0
              ? facets.sources
              : [
                  { value: 'pad_admin', count: 0 },
                  { value: 'erp', count: 0 },
                  { value: 'auth', count: 0 },
                  { value: 'billing', count: 0 },
                  { value: 'jobs', count: 0 },
                  { value: 'learn', count: 0 },
                ]
          }
          onChange={(v) => setFilter('source', v)}
        />
        <FacetSelect
          label="Action"
          value={filters.action}
          options={facets.actions}
          onChange={(v) => setFilter('action', v)}
        />
        <FacetSelect
          label="Resource"
          value={filters.resource}
          options={facets.resources}
          onChange={(v) => setFilter('resource', v)}
        />
        <input
          type="search"
          aria-label="Actor email"
          placeholder="Actor email"
          value={drafts.actorEmail}
          onChange={(event) => setDrafts((d) => ({ ...d, actorEmail: event.target.value }))}
          className={cn(inputCls, 'min-h-8 w-40 flex-none')}
        />
        <input
          type="date"
          aria-label="From date"
          value={filters.since}
          max={filters.until || undefined}
          onChange={(event) => setFilter('since', event.target.value)}
          className={cn(inputCls, 'min-h-8 w-auto flex-none')}
        />
        <input
          type="date"
          aria-label="To date"
          value={filters.until}
          min={filters.since || undefined}
          onChange={(event) => setFilter('until', event.target.value)}
          className={cn(inputCls, 'min-h-8 w-auto flex-none')}
        />
        <input
          type="search"
          aria-label="Record id"
          placeholder="Record id"
          value={drafts.recordId}
          onChange={(event) => setDrafts((d) => ({ ...d, recordId: event.target.value }))}
          className={cn(inputCls, 'min-h-8 w-32 flex-none font-mono')}
        />
        <button
          tabIndex={!hasFilters ? -1 : 0}
          type="button"
          className={btnCls}
          onClick={clearFilters}
          disabled={!hasFilters}
        >
          <XIcon className="h-3.5 w-3.5" aria-hidden="true" />
          Clear
        </button>
      </div>
      {list.status === 'error' ? (
        <div className="shrink-0 px-3 pt-2">
          <ErrorRetry message={list.error} onRetry={refreshAll} layout="banner" />
        </div>
      ) : facetsError ? (
        <div className="shrink-0 px-3 pt-2">
          <ErrorRetry message={facetsError} onRetry={refreshAll} layout="banner" />
        </div>
      ) : null}
      <AdminTable
        label="Audit log entries"
        rows={list.rows}
        columns={columns}
        rowKey={(row) => String(row.id)}
        onRowClick={(row) => updateParams({ open: String(row.id) }, false)}
        activeKey={openId}
        loading={list.status === 'loading'}
        minWidth="44rem"
        empty={
          <div className={consoleChrome.empty}>
            {/* A failed first load has no rows, which is not "nothing was audited". */}
            {list.status === 'error'
              ? 'Audit entries could not be loaded.'
              : hasFilters
                ? 'No audit entries match these filters.'
                : 'No audited admin actions yet.'}
          </div>
        }
      />
      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border-default bg-surface-75 px-3 py-1.5 text-[11px] text-foreground-lighter">
        <span>
          {list.total === 0
            ? 'No entries'
            : `${(page * AUDIT_PAGE_SIZE + 1).toLocaleString()}–${Math.min((page + 1) * AUDIT_PAGE_SIZE, list.total).toLocaleString()} of ${list.total.toLocaleString()}`}
        </span>
        <Pager
          page={page}
          pageSize={AUDIT_PAGE_SIZE}
          total={list.total}
          disabled={list.status === 'loading'}
          onPage={(next) => updateParams({ page: next > 0 ? String(next + 1) : null }, false)}
        />
      </div>
      <AuditEntrySheet
        id={openId}
        preview={openRow}
        onClose={() => updateParams({ open: null }, false)}
      />
    </div>
  );
}
