import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Bug, ChevronDown, ChevronRight, Download, Loader2, RefreshCw } from 'lucide-react';
import { downloadCsv, type CsvColumn } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import { stampedTime } from '@admin/lib/format';
import { consoleChrome } from '@admin/shell/console';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { useAdminDetail, type AdminDetailSpec } from '@admin/shell/detail/adminDetailContext';
import { AdminDisclosure, InfoButton } from '@admin/shell/InfoPopover';
import {
  btnCls,
  Field,
  inputCls,
  LoadingLine,
  primaryBtnCls,
} from '@admin/shell/forms/adminFormUi';
import { Dialog } from '@admin/shell/overlays';
import { cn } from '@admin/lib/cn';
import { useLatestRequest } from '@admin/lib/latestRequest';
import {
  fetchClientErrorDetail,
  fetchClientErrors,
  triageClientError,
  type ClientErrorGroup,
  type ClientErrorReport,
  type ClientErrorStatus,
  type ClientErrorStatusFilter,
  type ClientErrorWindow,
} from './clientErrorsApi';
import { countLabel } from '@/lib/utils/plural';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';

const WINDOWS: ClientErrorWindow[] = ['1h', '6h', '24h', '7d'];
const PAGE_SIZE = 30;
const SEARCH_DEBOUNCE_MS = 300;
const STATUS_FILTERS: readonly { id: ClientErrorStatusFilter; label: string }[] = [
  { id: 'open', label: 'Open' },
  { id: 'resolved', label: 'Resolved' },
  { id: 'muted', label: 'Muted' },
  { id: 'all', label: 'All' },
];
const STATUS_TONE: Record<ClientErrorStatus, string> = {
  open: 'border-[color:color-mix(in_srgb,var(--bad)_40%,transparent)] text-bad',
  resolved: 'border-[color:color-mix(in_srgb,var(--good)_40%,transparent)] text-good',
  muted: 'border-edge text-ink3',
};
const TRIAGE_ACTIONS: readonly { status: ClientErrorStatus; label: string }[] = [
  { status: 'resolved', label: 'Resolve' },
  { status: 'muted', label: 'Mute' },
  { status: 'open', label: 'Reopen' },
];

/**
 * Local rather than the API module's helper: the Overview mounts this panel
 * with `./clientErrorsApi` fully mocked, and a status read through a mocked
 * module is undefined, not open.
 */
function statusOf(group: Pick<ClientErrorGroup, 'status'>): ClientErrorStatus {
  return group.status === 'resolved' || group.status === 'muted' ? group.status : 'open';
}

/** The panel's own line for what just happened; it lives on the Overview too, outside any toast host. */
type Notice = { text: string; tone: 'good' | 'bad' };

const CLIENT_ERROR_CSV_COLUMNS: readonly CsvColumn<ClientErrorGroup>[] = [
  { header: 'fingerprint', value: (g) => g.fingerprint },
  { header: 'name', value: (g) => g.name },
  { header: 'message', value: (g) => g.message },
  { header: 'where', value: (g) => g.where },
  { header: 'app', value: (g) => g.app },
  { header: 'release', value: (g) => g.release },
  { header: 'count', value: (g) => g.count },
  { header: 'affected_users', value: (g) => g.affectedUsers },
  { header: 'first_seen', value: (g) => g.firstSeen },
  { header: 'last_seen', value: (g) => g.lastSeen },
  { header: 'status', value: (g) => statusOf(g) },
  { header: 'note', value: (g) => g.note ?? '' },
];

/** The triage an operator is about to confirm, with its optional note. */
type PendingTriage = { group: ClientErrorGroup; status: ClientErrorStatus };

function StatusChip({ status }: { status: ClientErrorStatus }) {
  return <span className={cn(consoleChrome.badge, STATUS_TONE[status])}>{status}</span>;
}

/** The rows on screen, and the window and status they were actually read from. */
type LoadedPage = {
  query: string;
  source: string;
  window: ClientErrorWindow;
  status: ClientErrorStatusFilter;
  groups: ClientErrorGroup[];
  total: number;
  /** Net groups triaged out of `status` since `total` was read: the server no longer counts them. */
  movedOut: number;
};

/**
 * Append a further page of groups. Groups are ordered by their newest report, so
 * a crash that fires again between two pages moves up into rows already shown
 * and comes back on the next page too — appended blindly it was listed twice,
 * under a duplicate React key.
 */
function appendGroups(
  shown: readonly ClientErrorGroup[],
  next: readonly ClientErrorGroup[],
): ClientErrorGroup[] {
  const seen = new Set(shown.map((group) => group.fingerprint));
  return [...shown, ...next.filter((group) => !seen.has(group.fingerprint))];
}

/** Crash-beacon triage: fingerprint groups with expandable recent reports. */
export function ClientErrorsPanel({ workbench = false }: { workbench?: boolean }) {
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<'all' | 'browser' | 'backend'>('all');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [window, setWindow] = useState<ClientErrorWindow>('24h');
  const [statusFilter, setStatusFilter] = useState<ClientErrorStatusFilter>('open');
  // Window and rows travel together: a failed window switch keeps the rows it
  // had, and paging them without knowing which window they came from appended
  // one window's fingerprints onto another's.
  const [page, setPage] = useState<LoadedPage | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [pendingTriage, setPendingTriage] = useState<PendingTriage | null>(null);
  const [triageNote, setTriageNote] = useState('');
  const [triaging, setTriaging] = useState(false);
  const [triageError, setTriageError] = useState('');
  const request = useLatestRequest();
  // Each search runs the grouped aggregate twice over the window; send it once
  // typing pauses rather than once per keystroke.
  const appliedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS);
  // With the console's details sidebar a group opens there; without one (a
  // modal, a test) it still expands in place.
  const detail = useAdminDetail();
  const detailOwner = useId();
  const openFingerprint = detail?.spec?.owner === detailOwner ? detail.spec.key : null;

  const load = useCallback(
    (offset = 0) => {
      // Two window buttons in quick succession left two requests racing, and the
      // slower one won — one window's groups under another window's button.
      const id = request.begin();
      const requested = window;
      const status = statusFilter;
      setLoading(true);
      setError('');
      void fetchClientErrors(
        requested,
        PAGE_SIZE,
        offset,
        status,
        ...(workbench ? [{ q: appliedQuery, source }] : []),
      )
        .then((res) => {
          if (!request.isLatest(id)) return;
          if (res.ok) {
            setPage((prev) =>
              offset > 0 &&
              prev?.window === requested &&
              prev.status === status &&
              prev.query === appliedQuery &&
              prev.source === source
                ? {
                    query: appliedQuery,
                    source,
                    window: requested,
                    status,
                    groups: appendGroups(prev.groups, res.rows),
                    total: res.total,
                    movedOut: 0,
                  }
                : {
                    query: appliedQuery,
                    source,
                    window: requested,
                    status,
                    groups: res.rows,
                    total: res.total,
                    movedOut: 0,
                  },
            );
          } else {
            setError(res.error);
          }
        })
        .catch((loadError: unknown) => {
          if (!request.isLatest(id)) return;
          setError(
            loadError instanceof Error ? loadError.message : 'Could not load client errors.',
          );
        })
        .finally(() => {
          if (request.isLatest(id)) setLoading(false);
        });
    },
    [request, statusFilter, window, appliedQuery, source, workbench],
  );

  // Window changes reset the page: `load` is rebuilt, and it defaults to offset 0.
  useEffect(() => {
    load();
  }, [load]);

  const exportCsv = async () => {
    if (!page) return;
    setExporting(true);
    try {
      // The audit row first: an export the server could not record is not produced.
      await recordConsoleExport('client_errors', page.groups.length, {
        window: page.window,
        status: page.status,
        q: page.query.trim() || undefined,
        source: page.source === 'all' ? undefined : page.source,
      });
      downloadCsv('client-errors', CLIENT_ERROR_CSV_COLUMNS, page.groups);
      setNotice({ text: `Exported ${countLabel(page.groups.length, 'group')}`, tone: 'good' });
    } catch (err) {
      setNotice({
        text: `Export not recorded, so no file was made: ${err instanceof Error ? err.message : String(err)}`,
        tone: 'bad',
      });
    } finally {
      setExporting(false);
    }
  };

  const openTriage = (group: ClientErrorGroup, status: ClientErrorStatus) => {
    setPendingTriage({ group, status });
    setTriageNote(group.note ?? '');
    setTriageError('');
  };

  const confirmTriage = async () => {
    if (!pendingTriage) return;
    setTriaging(true);
    setTriageError('');
    try {
      const { group, status } = pendingTriage;
      const res = await triageClientError(group.fingerprint, { status, note: triageNote });
      if (!res.ok) {
        setTriageError(res.error);
        return;
      }
      setPage((prev) => {
        if (!prev) return prev;
        const shown = prev.groups.find((g) => g.fingerprint === group.fingerprint);
        const wasIn = shown !== undefined && statusOf(shown) === prev.status;
        const nowIn = res.status === prev.status;
        const moved = prev.status === 'all' || !shown ? 0 : Number(wasIn) - Number(nowIn);
        return {
          ...prev,
          movedOut: prev.movedOut + moved,
          groups: prev.groups.map((g) =>
            g.fingerprint === group.fingerprint ? { ...g, status: res.status, note: res.note } : g,
          ),
        };
      });
      setNotice({ text: `${group.name || 'Error'} marked ${res.status}`, tone: 'good' });
      setPendingTriage(null);
    } finally {
      setTriaging(false);
    }
  };

  const buildSpec = (index: number): AdminDetailSpec | null => {
    const shown = page?.groups ?? [];
    const group = shown[index];
    if (!group || !page) return null;
    const status = statusOf(group);
    return {
      key: group.fingerprint,
      owner: detailOwner,
      title: group.name || 'Error',
      subtitle: group.message || 'No message captured',
      icon: Bug,
      badges: (
        <>
          <StatusChip status={status} />
          <span className={cn(consoleChrome.badge, 'tabular-nums text-bad')}>
            ×{group.count} in {page.window}
          </span>
        </>
      ),
      body: (
        <ClientErrorDetail
          key={`${group.fingerprint}|${page.window}`}
          group={group}
          window={page.window}
        />
      ),
      actions: TRIAGE_ACTIONS.filter((action) => action.status !== status).map((action) => (
        <button
          key={action.status}
          type="button"
          className={action.status === 'resolved' ? primaryBtnCls : btnCls}
          onClick={() => openTriage(group, action.status)}
        >
          {action.label}
        </button>
      )),
      position: `${index + 1} of ${shown.length}`,
      onPrevious: index > 0 ? () => openDetailRef.current(index - 1) : undefined,
      onNext: index < shown.length - 1 ? () => openDetailRef.current(index + 1) : undefined,
    };
  };
  const openDetail = (index: number) => {
    const spec = buildSpec(index);
    if (spec && detail) detail.open(spec);
  };
  const openDetailRef = useRef(openDetail);
  openDetailRef.current = openDetail;

  const detailRef = useRef(detail);
  detailRef.current = detail;

  // A triage, a page or a window switch re-renders the open group with its
  // fresh row, so the sidebar never shows a status the list has moved past —
  // and a group the filter no longer lists closes rather than lingering.
  useEffect(() => {
    if (!openFingerprint || !page) return;
    const index = page.groups.findIndex((group) => group.fingerprint === openFingerprint);
    if (index >= 0) openDetailRef.current(index);
    else detailRef.current?.close();
  }, [openFingerprint, page]);
  useEffect(
    () => () => {
      const current = detailRef.current;
      if (current?.spec?.owner === detailOwner) current.close();
    },
    [detailOwner],
  );

  if (error && !page) {
    return (
      <div className={cn(consoleChrome.empty, 'space-y-2 text-bad')} role="alert">
        <p>Client errors unavailable: {error}</p>
        <button type="button" className={btnCls} onClick={() => load()}>
          <RefreshCw className="h-3 w-3" aria-hidden="true" /> Retry
        </button>
      </div>
    );
  }
  if (!page) {
    return <LoadingLine>Loading client errors…</LoadingLine>;
  }

  const { groups, total, movedOut } = page;
  // Rows the operator can see, read from a window or status they have already left.
  const stale =
    page.window !== window ||
    page.status !== statusFilter ||
    page.query !== query ||
    page.source !== source;
  // A group triaged out of the filter stays on screen with its new chip, but the
  // server's filtered offset no longer counts it: paging from groups.length
  // skipped one unseen group per triage, and hid Load more over the rest.
  const listed =
    page.status === 'all'
      ? groups.length
      : groups.filter((group) => statusOf(group) === page.status).length;
  // What the filter still holds server-side; never fewer than the rows it lists.
  const remaining = Math.max(total - movedOut, listed);
  const more = remaining > listed;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {workbench ? (
        <div className="mb-2 flex flex-wrap gap-2">
          <input
            className={cn(inputCls, 'min-w-48 flex-1')}
            aria-label="Search errors"
            placeholder="Search messages, releases, or locations…"
            maxLength={200}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <select
            className={cn(inputCls, 'w-auto')}
            aria-label="Error source"
            value={source}
            onChange={(event) => setSource(event.target.value as typeof source)}
          >
            <option value="all">All sources</option>
            <option value="browser">Browser</option>
            <option value="backend">Backend</option>
          </select>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-1">
        {WINDOWS.map((w) => (
          <button
            key={w}
            type="button"
            aria-pressed={w === window}
            className={cn(
              'min-h-8 rounded-md border px-2 text-[11px] font-semibold',
              w === window
                ? 'border-[color:color-mix(in_srgb,var(--accent)_60%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] text-accent'
                : 'border-edge text-ink3 hover:border-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]',
            )}
            onClick={() => setWindow(w)}
          >
            {w}
          </button>
        ))}
        <select
          className={cn(inputCls, 'ml-1 w-auto min-w-0')}
          aria-label="Status"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value as ClientErrorStatusFilter)}
        >
          {STATUS_FILTERS.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
        {/* The list is capped at 30 fingerprints, so a bare count read as "this
            is all of them" on a bad day. */}
        <span className="ml-auto text-[11px] text-ink3">
          {more ? `top ${listed} of ${remaining}` : countLabel(remaining, 'group')}
        </span>
        <button
          type="button"
          className={btnCls}
          disabled={exporting || loading || groups.length === 0}
          onClick={() => void exportCsv()}
          aria-label="Export client errors CSV"
          title="Download the loaded groups as CSV"
        >
          <Download className="h-3 w-3" aria-hidden="true" /> CSV
        </button>
        <button
          type="button"
          className="inline-flex size-8 items-center justify-center rounded-md border border-edge text-ink3 hover:border-[color:color-mix(in_srgb,var(--accent)_40%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]"
          onClick={() => load()}
          aria-label="Refresh client errors"
        >
          <RefreshCw className={cn('h-3 w-3', loading && 'animate-spin')} />
        </button>
        <InfoButton
          label="About client errors"
          icon={Bug}
          align="end"
          info={{
            title: 'Client errors',
            summary:
              'Crash beacons from learners’ browsers, grouped by a fingerprint the server computes from the error’s name, message and location.',
            points: [
              'Pick a window (1h to 7d) and a triage status; Open is the default.',
              'Click a group to read its latest stack, URL and browser in the details sidebar.',
              'Resolve, Mute or Reopen a group with an optional note for the next operator (Site Config manage, audited).',
              'CSV exports the groups loaded here, after an audit row is written.',
            ],
            note: 'Reports are kept for 7 days, so 7d is the longest window. The list shows 30 groups at a time, newest report first; Load more pages through the rest.',
          }}
        />
      </div>
      {/* A failed refresh keeps the rows it already had, so without this the
          panel showed one window's fingerprints under another window's button
          and said nothing at all about the request that failed. */}
      {error ? (
        <p className={cn(consoleChrome.empty, 'text-bad')} role="alert">
          Showing the last successful load{stale ? ` (${page.window})` : ''} — refresh failed:{' '}
          {error}
        </p>
      ) : null}
      {notice ? (
        <p
          role="status"
          className={cn('text-[11px]', notice.tone === 'bad' ? 'text-bad' : 'text-good')}
        >
          {notice.text}
        </p>
      ) : null}
      {groups.length === 0 ? (
        <p className={consoleChrome.empty}>
          {statusFilter === 'open' || statusFilter === 'all'
            ? `No client errors in the last ${page.window}.`
            : `No ${statusFilter} client errors in the last ${page.window}.`}
        </p>
      ) : (
        <ul
          className={cn(
            'min-h-0 flex-1 space-y-1 overflow-y-auto',
            workbench && 'space-y-2 [&>li]:rounded-lg [&>li]:border [&>li]:border-edge [&>li]:p-3',
          )}
        >
          {groups.map((g, index) => (
            <ErrorGroupRow
              key={g.fingerprint}
              group={g}
              window={page.window}
              onTriage={(status) => openTriage(g, status)}
              active={openFingerprint === g.fingerprint}
              {...(detail ? { onOpenDetail: () => openDetail(index) } : {})}
            />
          ))}
        </ul>
      )}
      <Dialog
        open={pendingTriage !== null}
        onClose={triaging ? () => undefined : () => setPendingTriage(null)}
        title={
          pendingTriage
            ? `${TRIAGE_ACTIONS.find((a) => a.status === pendingTriage.status)?.label ?? 'Triage'} ${pendingTriage.group.name || 'error'}?`
            : 'Triage'
        }
        description={
          pendingTriage
            ? `${pendingTriage.group.fingerprint} will be marked ${pendingTriage.status}.`
            : undefined
        }
        footer={
          <>
            <button
              type="button"
              className={btnCls}
              disabled={triaging}
              onClick={() => setPendingTriage(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={primaryBtnCls}
              disabled={triaging}
              onClick={() => void confirmTriage()}
            >
              {triaging ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : null}
              {pendingTriage
                ? (TRIAGE_ACTIONS.find((a) => a.status === pendingTriage.status)?.label ?? 'Save')
                : 'Save'}
            </button>
          </>
        }
      >
        <Field label="Note (optional)" hint="Kept with the fingerprint for the next operator.">
          <textarea
            className={cn(inputCls, 'min-h-16 resize-y')}
            value={triageNote}
            maxLength={500}
            disabled={triaging}
            onChange={(event) => setTriageNote(event.target.value)}
            placeholder="Fixed in release abc123"
          />
        </Field>
        {triageError ? (
          <p role="alert" className="mt-2 text-xs text-bad">
            {triageError}
          </p>
        ) : null}
      </Dialog>
      {/* Never offered while the rows belong to a window the operator has left:
          paging then appends the new window's fingerprints onto the old ones. */}
      {!stale && more ? (
        <button
          type="button"
          className={cn(btnCls, 'w-full')}
          disabled={loading}
          onClick={() => load(listed)}
        >
          {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
          Load more
        </button>
      ) : null}
    </div>
  );
}

function ErrorGroupRow({
  group,
  window,
  onTriage,
  onOpenDetail,
  active = false,
}: {
  group: ClientErrorGroup;
  window: ClientErrorWindow;
  onTriage: (status: ClientErrorStatus) => void;
  /** Opens the group in the details sidebar instead of expanding it here. */
  onOpenDetail?: () => void;
  active?: boolean;
}) {
  const status = statusOf(group);
  const [open, setOpen] = useState(false);
  const [reports, setReports] = useState<ClientErrorReport[] | null>(null);
  const [detailError, setDetailError] = useState('');
  const [detailAttempt, setDetailAttempt] = useState(0);

  useEffect(() => {
    setReports(null);
    setDetailError('');
  }, [group.fingerprint, window]);

  useEffect(() => {
    if (!open || reports) return;
    let cancelled = false;
    setDetailError('');
    void fetchClientErrorDetail(group.fingerprint, window)
      .then((res) => {
        if (cancelled) return;
        if (res.ok) {
          setReports(res.rows);
          setDetailError('');
        } else {
          setDetailError(res.error);
        }
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        setDetailError(
          loadError instanceof Error ? loadError.message : 'Could not load error reports.',
        );
      });
    return () => {
      cancelled = true;
    };
  }, [detailAttempt, open, reports, group.fingerprint, window]);

  const Chevron = onOpenDetail ? ChevronRight : open ? ChevronDown : ChevronRight;
  return (
    <li
      className={cn(
        'rounded-lg border transition-colors',
        active
          ? 'border-[color:color-mix(in_srgb,var(--accent)_45%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_8%,transparent)]'
          : 'border-[color:color-mix(in_srgb,var(--border)_50%,transparent)]',
      )}
    >
      <button
        type="button"
        {...(onOpenDetail
          ? { 'aria-current': active ? ('true' as const) : undefined }
          : { 'aria-expanded': open })}
        className="flex w-full items-start gap-1.5 rounded-lg px-2 py-1.5 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]"
        onClick={() => (onOpenDetail ? onOpenDetail() : setOpen((v) => !v))}
      >
        <Chevron className="mt-0.5 h-3 w-3 shrink-0 text-ink3" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-xs font-semibold text-bad">{group.name || 'Error'}</span>
            <span className="rounded border border-edge px-1 text-[10px] text-ink3">
              {group.app === 'backend' ? 'Backend' : 'Browser'}
            </span>
            <span className="rounded bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] px-1 text-[10px] font-bold tabular-nums text-bad">
              ×{group.count}
            </span>
            {status !== 'open' ? <StatusChip status={status} /> : null}
            <span className="ml-auto shrink-0 text-[10px] text-ink3">
              {stampedTime(group.lastSeen)}
            </span>
          </span>
          <span className="block truncate text-[11px] text-ink2" title={group.message}>
            {group.message || '—'}
          </span>
          <span className="block text-[10px] text-ink3">
            {group.where}
            {group.release ? ` · ${group.release}` : ''}
            {group.affectedUsers > 0 ? ` · ${group.affectedUsers} signed-in` : ''}
          </span>
        </span>
      </button>
      {open && !onOpenDetail ? (
        <div className="space-y-1.5 border-t border-[color:color-mix(in_srgb,var(--border)_50%,transparent)] px-2 py-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusChip status={status} />
            {group.note ? (
              <span className="min-w-0 truncate text-[11px] text-ink2" title={group.note}>
                {group.note}
              </span>
            ) : null}
            <span className="ml-auto inline-flex flex-wrap gap-1">
              {TRIAGE_ACTIONS.filter((action) => action.status !== status).map((action) => (
                <button
                  key={action.status}
                  type="button"
                  className={cn(btnCls, '!min-h-7 !px-2 !py-0.5')}
                  onClick={() => onTriage(action.status)}
                >
                  {action.label}
                </button>
              ))}
            </span>
          </div>
          {detailError ? (
            <div className="text-[11px] text-ink3" role="alert">
              <p>Detail unavailable: {detailError}</p>
              <button
                type="button"
                className={cn(btnCls, 'mt-1')}
                onClick={() => setDetailAttempt((attempt) => attempt + 1)}
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" /> Retry detail
              </button>
            </div>
          ) : !reports ? (
            <Loader2
              className="h-3 w-3 animate-spin text-ink3"
              role="status"
              aria-label="Loading error reports"
            />
          ) : !reports[0] ? (
            <p className="text-[11px] text-ink3">No reports left in this window.</p>
          ) : (
            <LatestReport latest={reports[0]} count={reports.length} />
          )}
        </div>
      ) : null}
    </li>
  );
}

function LatestReport({ latest, count }: { latest: ClientErrorReport; count: number }) {
  return (
    <div className="space-y-1">
      <p className="truncate text-[10px] text-ink3" title={latest.url}>
        {latest.url || 'no url'}
      </p>
      {latest.stack ? (
        <pre className="max-h-40 overflow-auto rounded bg-[color:color-mix(in_srgb,var(--surface-2)_60%,transparent)] p-1.5 text-[10px] leading-4 text-ink2">
          {latest.symbolicatedStack || latest.stack}
        </pre>
      ) : (
        <p className="text-[11px] text-ink3">No stack captured.</p>
      )}
      <p className="text-[10px] text-ink3">
        {count} recent report{count === 1 ? '' : 's'} · latest {stampedTime(latest.receivedAt)}
      </p>
    </div>
  );
}

/**
 * One fingerprint in the details sidebar: what the group is, how it was
 * triaged, and the newest report behind it. Keyed by fingerprint and window, so
 * a window switch reads that window's reports instead of keeping the last ones.
 */
function ClientErrorDetail({
  group,
  window,
}: {
  group: ClientErrorGroup;
  window: ClientErrorWindow;
}) {
  const status = statusOf(group);
  const [reports, setReports] = useState<ClientErrorReport[] | null>(null);
  const [detailError, setDetailError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setDetailError('');
    void fetchClientErrorDetail(group.fingerprint, window)
      .then((res) => {
        if (cancelled) return;
        if (res.ok) setReports(res.rows);
        else setDetailError(res.error);
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        setDetailError(
          loadError instanceof Error ? loadError.message : 'Could not load error reports.',
        );
      });
    return () => {
      cancelled = true;
    };
  }, [attempt, group.fingerprint, window]);

  const latest = reports?.[0];
  const extras = latest ? { ...latest.tags, ...latest.extra } : {};
  return (
    <>
      <AdminDetailSection
        title="Group"
        fields={[
          {
            label: 'Fingerprint',
            value: <span className="break-all font-mono text-[11px]">{group.fingerprint}</span>,
          },
          {
            label: 'Message',
            value: <span className="whitespace-pre-wrap">{group.message}</span>,
            wide: true,
          },
          { label: 'Where', value: group.where },
          { label: 'App', value: group.app },
          { label: 'Release', value: group.release },
          { label: `Reports · ${window}`, value: group.count.toLocaleString() },
          { label: 'Signed-in accounts', value: group.affectedUsers.toLocaleString() },
          { label: 'First seen', value: stampedTime(group.firstSeen) },
          { label: 'Last seen', value: stampedTime(group.lastSeen) },
        ]}
      />
      <AdminDetailSection
        title="Triage"
        fields={[
          { label: 'Status', value: <StatusChip status={status} /> },
          {
            label: 'Note',
            value: group.note ? (
              <span className="whitespace-pre-wrap">{group.note}</span>
            ) : (
              <span className="text-ink3">No note yet</span>
            ),
            wide: true,
          },
        ]}
      />
      <AdminDetailSection title="Latest report">
        {detailError ? (
          <div className="text-[11px] text-ink3" role="alert">
            <p>Detail unavailable: {detailError}</p>
            <button
              type="button"
              className={cn(btnCls, 'mt-1')}
              onClick={() => setAttempt((value) => value + 1)}
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" /> Retry detail
            </button>
          </div>
        ) : !reports ? (
          <LoadingLine>Loading error reports…</LoadingLine>
        ) : !latest ? (
          <p className="text-[11px] text-ink3">No reports left in this window.</p>
        ) : (
          <div className="space-y-2">
            <AdminDetailSection
              className="!mb-2"
              fields={[
                {
                  label: 'URL',
                  value: <span className="break-all">{latest.url || 'no url'}</span>,
                  wide: true,
                },
                { label: 'Received', value: stampedTime(latest.receivedAt) },
                {
                  label: 'Occurred',
                  value: latest.occurredAt ? stampedTime(latest.occurredAt) : '',
                },
                { label: 'Release', value: latest.release },
                {
                  label: 'Account',
                  value: latest.profileId ? (
                    <span className="break-all font-mono text-[11px]">{latest.profileId}</span>
                  ) : (
                    'signed out'
                  ),
                },
                { label: 'Browser', value: latest.userAgent, wide: true },
              ]}
            />
            {latest.stack ? (
              <pre className="max-h-64 overflow-auto rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_60%,transparent)] p-2 text-[10px] leading-4 text-ink2">
                {latest.symbolicatedStack || latest.stack}
              </pre>
            ) : (
              <p className="text-[11px] text-ink3">No stack captured.</p>
            )}
            {Object.keys(extras).length > 0 ? (
              <AdminDisclosure summary="Tags and extra fields">
                <pre className="max-h-48 overflow-auto rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_60%,transparent)] p-2 text-[10px] leading-4 text-ink2">
                  {JSON.stringify(extras, null, 2)}
                </pre>
              </AdminDisclosure>
            ) : null}
            {reports.length > 1 ? (
              <AdminDisclosure summary={`${reports.length} recent reports`}>
                <ul className="space-y-1 text-[11px]">
                  {reports.map((report) => (
                    <li
                      key={report.id}
                      className="rounded-md border border-[color:color-mix(in_srgb,var(--border)_55%,transparent)] px-2 py-1"
                    >
                      <span className="block tabular-nums text-ink2">
                        {stampedTime(report.receivedAt)}
                      </span>
                      <span className="block truncate text-ink3" title={report.url}>
                        {report.url || 'no url'}
                      </span>
                    </li>
                  ))}
                </ul>
              </AdminDisclosure>
            ) : null}
          </div>
        )}
      </AdminDetailSection>
    </>
  );
}
