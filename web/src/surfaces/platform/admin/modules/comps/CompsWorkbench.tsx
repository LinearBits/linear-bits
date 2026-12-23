import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  DownloadIcon,
  GiftIcon,
  HistoryIcon,
  Loader2Icon,
  MailPlusIcon,
  RefreshCwIcon,
  SearchIcon,
  SendIcon,
  SparklesIcon,
  Undo2Icon,
  UserRoundIcon,
} from 'lucide-react';
import { profileCanAccessModule } from '@linearbits/shared/permissions';
import { useAuth } from '@admin/shell/adminAuth';
import { GuardedLink } from '@admin/shell/navigationGuard';
import { AdminTable, type AdminColumn, type AdminTableDetail } from '@admin/shell/AdminTable';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { AdminJsonDisclosure, InfoButton } from '@admin/shell/InfoPopover';
import { ProgressRing, StatCard, StatGrid } from '@admin/shell/StatCard';
import { downloadCsv } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import {
  AdminConsoleCanvas,
  consoleChrome,
  type AdminChannelDef,
  type AdminLayoutPreset,
} from '@admin/shell/console';
import {
  btnCls,
  dangerCls,
  ErrorRetry,
  Field,
  inputCls,
  LoadingLine,
  Pager,
  primaryBtnCls,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { cn } from '@admin/lib/cn';
import { formatDateTime, stampedTime } from '@admin/lib/format';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { createOperatorIntentKey } from '@admin/modules/billing/operatorIntentKey';
import { CopyTextButton } from '@admin/shell/CopyTextButton';
import {
  COMP_DURATIONS,
  compDurationPhrase,
  compDurationShort,
  COMP_EXPORT_CAP,
  compReferrerId,
  compSource,
  createComp,
  fetchCompExport,
  listComps,
  resendComp,
  revokeComp,
  type CompDuration,
  type CompRecord,
  type CompSource,
  type CompStatus,
  type CompStatusFilter,
} from './compsApi';

type CompSourceFilter = CompSource | 'all';
const SOURCE_FILTERS: readonly { id: CompSourceFilter; label: string }[] = [
  { id: 'all', label: 'All sources' },
  { id: 'admin', label: 'Admin' },
  { id: 'referral', label: 'Referral' },
];
const SOURCE_LABEL: Record<CompSource, string> = { admin: 'Admin', referral: 'Referral' };
const SOURCE_TONE: Record<CompSource, string> = {
  admin: 'border-edge text-ink2',
  referral: 'border-[color:color-mix(in_srgb,var(--accent)_40%,transparent)] text-accent',
};

/** Only a running or still-claimable gift can be taken back. */
function compWithdrawable(comp: Pick<CompRecord, 'status'>): boolean {
  return comp.status === 'active' || comp.status === 'pending';
}

const CHANNELS: AdminChannelDef[] = [
  { kind: 'gift', label: 'Give free access', icon: GiftIcon, accent: '#34d399', weight: 0.9 },
  {
    kind: 'ledger',
    label: 'Gifts given',
    icon: HistoryIcon,
    accent: '#a78bfa',
    weight: 1.3,
    fill: true,
  },
];

const PRESETS: AdminLayoutPreset[] = [
  {
    id: 'give',
    label: 'Give',
    columns: [
      { kinds: ['gift'], weight: 0.4 },
      { kinds: ['ledger'], weight: 0.6 },
    ],
    info: {
      summary:
        'The gift form beside the ledger: give Pro to one address and see it land at the top of the list.',
      points: [
        'An address with an account gets Pro at once; any other address is emailed a claim link valid for 30 days.',
        'Gifts stack on the account’s current period — a second month adds a month.',
        'Confirming again after a lost response returns the first gift; it is never given twice.',
      ],
      note: 'Owner only. Every gift, resend and revoke is written to the audit log.',
    },
  },
  {
    id: 'ledger',
    label: 'Ledger',
    columns: [{ kinds: ['ledger', 'gift'], weight: 1 }],
    info: {
      summary:
        'The full gift ledger first, newest first, with the form below it — for reviewing and cleaning up rather than giving.',
      points: [
        'Search by recipient email and filter by status; both live in the URL so a view can be shared.',
        'Click a gift for its recipient, source, referrer, dates and Revoke / Resend in the details sidebar.',
        'Check several active or invited gifts and Revoke selected ends them one by one.',
        'CSV exports the current filter (newest 5,000), recorded in the audit log first.',
      ],
      note: 'The Source filter narrows the loaded page in the browser; the server filters only by email and status.',
    },
  },
];

const STATUS_TONE: Record<CompStatus, string> = {
  active: 'border-[color:color-mix(in_srgb,var(--good)_40%,transparent)] text-good',
  pending: 'border-[color:color-mix(in_srgb,var(--accent)_40%,transparent)] text-accent',
  expired: 'border-edge text-ink3',
  lapsed: 'border-edge text-ink3',
  revoked: 'border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] text-warn',
};

const STATUS_LABEL: Record<CompStatus, string> = {
  active: 'Active',
  pending: 'Invited',
  expired: 'Ended',
  lapsed: 'Never claimed',
  revoked: 'Revoked',
};

const STATUS_FILTERS: readonly { id: CompStatusFilter; label: string }[] = [
  { id: 'all', label: 'All gifts' },
  { id: 'pending', label: STATUS_LABEL.pending },
  { id: 'active', label: STATUS_LABEL.active },
  { id: 'expired', label: STATUS_LABEL.expired },
  { id: 'lapsed', label: STATUS_LABEL.lapsed },
  { id: 'revoked', label: STATUS_LABEL.revoked },
];

function parseStatusFilter(value: string | null): CompStatusFilter {
  return STATUS_FILTERS.some((option) => option.id === value) ? (value as CompStatusFilter) : 'all';
}

/** Gifts per ledger page; the server caps a page at 200. */
const PAGE_SIZE = 50;

const SHORT_DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };

function shortDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : formatDateTime(iso, SHORT_DATE);
}

/**
 * Says what actually happened to this gift, in one line, without making the
 * reader decode four timestamps. "Invited" and "Active" are the same offer at
 * different stages, and the difference is the only thing an owner is scanning
 * this column for.
 */
function statusDetail(comp: CompRecord): string {
  switch (comp.status) {
    case 'active':
      return comp.granted_until
        ? `Runs through ${shortDate(comp.granted_until)}`
        : 'Access is live';
    case 'pending':
      return `Claimable until ${shortDate(comp.expires_at)}`;
    case 'expired':
      return comp.granted_until ? `Ended ${shortDate(comp.granted_until)}` : 'Period finished';
    case 'lapsed':
      return `Invitation expired ${shortDate(comp.expires_at)}`;
    case 'revoked':
      return `Withdrawn ${shortDate(comp.revoked_at)}`;
  }
}

const DAY_MS = 86_400_000;

/**
 * How far through its window a gift is: the access period of a running gift,
 * the claim window of an invitation. Null for a finished gift or dates that do
 * not make a range.
 */
export function compWindow(
  comp: CompRecord,
  now = Date.now(),
): { label: string; used: number; total: number; left: number } | null {
  const range =
    comp.status === 'active' && comp.granted_until
      ? {
          label: 'Access period',
          start: comp.redeemed_at ?? comp.created_at,
          end: comp.granted_until,
        }
      : comp.status === 'pending'
        ? { label: 'Claim window', start: comp.created_at, end: comp.expires_at }
        : null;
  if (!range) return null;
  const start = Date.parse(range.start);
  const end = Date.parse(range.end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  const total = Math.max(1, Math.round((end - start) / DAY_MS));
  const used = Math.min(total, Math.max(0, Math.round((now - start) / DAY_MS)));
  return { label: range.label, used, total, left: total - used };
}

/** The details sidebar body for one gift. */
function CompDetailBody({ comp, canOpenAccounts }: { comp: CompRecord; canOpenAccounts: boolean }) {
  const source = compSource(comp);
  const referrer = compReferrerId(comp);
  const span = compWindow(comp);
  const when = (iso?: string) => (iso ? stampedTime(iso) || iso : null);
  return (
    <>
      {span ? (
        <div className="mb-4 flex items-center gap-3 rounded-lg border border-edge px-3 py-2">
          <ProgressRing
            value={span.used}
            max={span.total}
            tone={comp.status === 'active' ? 'good' : 'accent'}
            label={`${span.label} used`}
          />
          <div className="min-w-0 text-xs">
            <p className="font-semibold text-ink">{span.label}</p>
            <p className="text-ink3">
              {span.left === 1 ? '1 day' : `${span.left} days`} left of {span.total}
            </p>
          </div>
        </div>
      ) : null}
      <AdminDetailSection
        title="Gift"
        fields={[
          {
            label: 'Recipient',
            value: (
              <span className="flex flex-col gap-0.5">
                <span className="break-all">{comp.email}</span>
                {canOpenAccounts ? (
                  <GuardedLink
                    to={`/admin/users?q=${encodeURIComponent(comp.email)}`}
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-accent hover:underline"
                  >
                    <SearchIcon className="h-3 w-3" aria-hidden="true" /> Find the account
                  </GuardedLink>
                ) : null}
              </span>
            ),
          },
          { label: 'Access', value: `${compDurationShort(comp.duration)} of ${comp.plan_id}` },
          { label: 'Status', value: `${STATUS_LABEL[comp.status]} · ${statusDetail(comp)}` },
          ...(comp.note ? [{ label: 'Note', value: comp.note, wide: true }] : []),
          { label: 'Gift ID', value: <span className="break-all font-mono">{comp.id}</span> },
        ]}
      />
      <AdminDetailSection
        title="Source"
        fields={[
          {
            label: 'Given through',
            value: source === 'referral' ? 'Referral programme' : 'This console',
          },
          { label: 'Given by', value: comp.granted_by || null },
          ...(source === 'referral'
            ? [
                {
                  label: 'Referrer',
                  value: !referrer ? null : canOpenAccounts ? (
                    <GuardedLink
                      to={`/admin/users?open=${encodeURIComponent(referrer)}`}
                      className="inline-flex items-center gap-0.5 font-semibold text-accent hover:underline"
                    >
                      <UserRoundIcon className="h-3 w-3" aria-hidden="true" /> Open referrer
                    </GuardedLink>
                  ) : (
                    <span className="break-all font-mono">{referrer}</span>
                  ),
                },
              ]
            : []),
        ]}
      />
      <AdminDetailSection
        title="Timeline"
        fields={[
          { label: 'Given', value: when(comp.created_at) },
          { label: 'Claim link expires', value: when(comp.expires_at) },
          { label: 'Claimed', value: when(comp.redeemed_at) },
          { label: 'Access until', value: when(comp.granted_until) },
          { label: 'Revoked', value: when(comp.revoked_at) },
        ]}
      />
      <AdminJsonDisclosure value={comp} />
    </>
  );
}

export function CompsWorkbench() {
  const { toast } = useToast();
  const { profile } = useAuth();
  // The referrer link opens Accounts; an owner without that grant (there is
  // none, but the gate is the same one the sidebar applies) gets the id only.
  const canOpenAccounts = profileCanAccessModule(profile, 'users', 'view');
  const [comps, setComps] = useState<CompRecord[]>([]);
  // `/api/admin/comps` filters by `q` and `status` only, so the source filter
  // narrows the loaded page in the browser.
  const [sourceFilter, setSourceFilter] = useState<CompSourceFilter>('all');
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const [confirmBulkRevoke, setConfirmBulkRevoke] = useState(false);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [live, setLive] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [duration, setDuration] = useState<CompDuration>('two_week');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [confirmGift, setConfirmGift] = useState(false);
  const [pendingRevoke, setPendingRevoke] = useState<CompRecord | null>(null);
  const [pendingResend, setPendingResend] = useState<CompRecord | null>(null);
  const [exporting, setExporting] = useState(false);
  const request = useLatestRequest();
  // The ledger filter lives in the URL, so a filtered view can be shared or
  // reloaded; typing is free until Search (or Enter) commits it.
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get('q') ?? '';
  const statusFilter = parseStatusFilter(searchParams.get('status'));
  const [queryDraft, setQueryDraft] = useState(query);
  const [syncedQuery, setSyncedQuery] = useState(query);
  if (syncedQuery !== query) {
    // Back/forward or a pasted link changed the filter: the box follows it.
    setSyncedQuery(query);
    setQueryDraft(query);
  }
  const setLedgerFilter = useCallback(
    (patch: { q?: string; status?: CompStatusFilter }) =>
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (patch.q !== undefined) {
            if (patch.q) next.set('q', patch.q);
            else next.delete('q');
          }
          if (patch.status !== undefined) {
            if (patch.status === 'all') next.delete('status');
            else next.set('status', patch.status);
          }
          return next;
        },
        { replace: true },
      ),
    [setSearchParams],
  );
  // Back to page one in the same render as the filter change.
  const filterKey = JSON.stringify([query, statusFilter]);
  const [pagedFilterKey, setPagedFilterKey] = useState(filterKey);
  if (pagedFilterKey !== filterKey) {
    setPagedFilterKey(filterKey);
    setPage(0);
  }
  const selectionScopeKey = JSON.stringify([page, query, statusFilter, sourceFilter]);
  const [syncedSelectionScope, setSyncedSelectionScope] = useState(selectionScopeKey);
  if (syncedSelectionScope !== selectionScopeKey) {
    setSyncedSelectionScope(selectionScopeKey);
    if (checked.size > 0) setChecked(new Set());
    if (confirmBulkRevoke) setConfirmBulkRevoke(false);
  }
  const filtered = query !== '' || statusFilter !== 'all';

  const load = useCallback(() => {
    const mine = request.begin();
    setLoading(true);
    const start = page * PAGE_SIZE;
    void listComps({ start, end: start + PAGE_SIZE, q: query, status: statusFilter })
      .then((res) => {
        if (!request.isLatest(mine)) return;
        if (!res.ok) {
          setError(res.error);
          return;
        }
        // A revoke or a shrinking ledger can leave this page past the end;
        // step back to the last page that exists rather than showing none.
        if (page > 0 && start >= res.data.total) {
          setPage(Math.max(0, Math.ceil(res.data.total / PAGE_SIZE) - 1));
          return;
        }
        const loadedIds = new Set(res.data.comps.map((c) => c.id));
        setChecked((prev) => {
          if (prev.size === 0) return prev;
          const next = new Set([...prev].filter((id) => loadedIds.has(id)));
          return next.size === prev.size ? prev : next;
        });
        setComps(res.data.comps);
        setTotal(res.data.total);
        setLive(res.data.live);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!request.isLatest(mine)) return;
        setError(err instanceof Error ? err.message : 'Could not load gifts');
      })
      .finally(() => {
        if (request.isLatest(mine)) setLoading(false);
      });
  }, [page, query, request, statusFilter]);

  useEffect(load, [load]);

  const trimmedEmail = email.trim();
  // The server's own shape check: an @ that neither starts nor ends the address.
  const canSend =
    !sending &&
    trimmedEmail.includes('@') &&
    !trimmedEmail.startsWith('@') &&
    !trimmedEmail.endsWith('@');
  // A typed address and note are work in progress; leaving the module should ask.
  useUnsavedChangesWarning(trimmedEmail.length > 0 || note.trim().length > 0);

  // Throws on failure, like confirmRevoke: ConfirmDialog closes on any normal
  // return, so a toasted failure used to dismiss the dialog as if it worked.
  const giftIntentKey = useRef(createOperatorIntentKey());
  const send = useCallback(async () => {
    setSending(true);
    try {
      const giftNote = note.trim();
      const res = await createComp(
        {
          email: trimmedEmail,
          duration,
          ...(giftNote ? { note: giftNote } : {}),
        },
        // Held until the gift is confirmed sent: confirming again after a lost
        // response is the same gift, while new terms are a new one. The terms
        // are what the server matches a replay on — address, plan and length.
        // The note is not one: a note edited before the retry minted a fresh
        // key, and a gift that had landed was given (and emailed) a second time.
        giftIntentKey.current.for(JSON.stringify([trimmedEmail.toLowerCase(), duration])),
      );
      if (!res.ok) throw new Error(res.error || 'Could not send the gift');
      giftIntentKey.current.settle();
      // The server's message distinguishes "applied now" from "invitation
      // sent", which is the one thing the operator needs to know next.
      toast(res.data.replayed ? 'Already sent — no second gift created' : res.data.message, 'good');
      setEmail('');
      setNote('');
      // The new gift is the newest, so it lands on the first page.
      if (page === 0) load();
      else setPage(0);
    } finally {
      setSending(false);
    }
  }, [trimmedEmail, duration, note, toast, load, page]);

  // Throws rather than toasting on failure: ConfirmDialog owns the spinner and
  // renders a thrown message inline, so the error belongs next to the button
  // that caused it rather than in a toast the dialog would cover.
  const confirmRevoke = useCallback(async () => {
    if (!pendingRevoke) return;
    const res = await revokeComp(pendingRevoke.id);
    if (!res.ok) throw new Error(res.error);
    toast(res.data.message, 'good');
    setPendingRevoke(null);
    load();
  }, [pendingRevoke, toast, load]);

  const visibleComps = useMemo(
    () =>
      sourceFilter === 'all' ? comps : comps.filter((comp) => compSource(comp) === sourceFilter),
    [comps, sourceFilter],
  );
  const checkedWithdrawable = useMemo(
    () => visibleComps.filter((comp) => checked.has(comp.id) && compWithdrawable(comp)),
    [checked, visibleComps],
  );

  /**
   * Revokes every checked withdrawable gift one by one through the same route
   * the single Revoke uses. A failure does not stop the loop; the summary toast
   * says how many were revoked and how many were not.
   */
  const revokeChecked = useCallback(async () => {
    let revoked = 0;
    let failed = 0;
    let lastError = '';
    for (const comp of checkedWithdrawable) {
      try {
        const res = await revokeComp(comp.id);
        if (res.ok) revoked += 1;
        else {
          failed += 1;
          if (!lastError && res.error) lastError = res.error;
        }
      } catch (err: unknown) {
        failed += 1;
        if (!lastError && err instanceof Error) lastError = err.message;
      }
    }
    if (revoked === 0 && failed > 0) {
      throw new Error(lastError || `Could not revoke selected gift${failed === 1 ? '' : 's'}`);
    }
    setChecked(new Set());
    toast(
      `${revoked} revoked, ${failed} failed`,
      failed === 0 ? 'good' : revoked === 0 ? 'bad' : 'info',
    );
    load();
  }, [checkedWithdrawable, load, toast]);

  // One key per invitation being resent: confirming again after a lost
  // response is the same resend, so the server answers it without a second email.
  const resendIntentKey = useRef(createOperatorIntentKey());
  const confirmResend = useCallback(async () => {
    if (!pendingResend) return;
    const res = await resendComp(pendingResend.id, resendIntentKey.current.for(pendingResend.id));
    if (!res.ok) throw new Error(res.error || 'Could not resend the invitation');
    resendIntentKey.current.settle();
    toast(
      res.data.replayed ? 'Already resent — no second email went out' : res.data.message,
      'good',
    );
    setPendingResend(null);
    load();
  }, [pendingResend, toast, load]);

  const exportLedger = useCallback(async () => {
    setExporting(true);
    try {
      const res = await fetchCompExport({ q: query, status: statusFilter });
      if (!res.ok) {
        toast(res.error || 'Could not export gifts', 'bad');
        return;
      }
      // The audit row first: an export the server could not record is not produced.
      try {
        await recordConsoleExport('comps', res.data.rows.length, {
          q: query,
          status: statusFilter === 'all' ? '' : statusFilter,
        });
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Could not export gifts', 'bad');
        return;
      }
      downloadCsv(
        'free-access-gifts',
        [
          { header: 'email', value: (c: CompRecord) => c.email },
          { header: 'plan_id', value: (c) => c.plan_id },
          { header: 'duration', value: (c) => c.duration },
          { header: 'status', value: (c) => c.status },
          { header: 'source', value: (c) => compSource(c) },
          { header: 'referrer', value: (c) => compReferrerId(c) },
          { header: 'note', value: (c) => c.note ?? '' },
          { header: 'granted_by', value: (c) => c.granted_by ?? '' },
          { header: 'created_at', value: (c) => c.created_at },
          { header: 'expires_at', value: (c) => c.expires_at },
          { header: 'redeemed_at', value: (c) => c.redeemed_at ?? '' },
          { header: 'granted_until', value: (c) => c.granted_until ?? '' },
          { header: 'revoked_at', value: (c) => c.revoked_at ?? '' },
        ],
        res.data.rows,
      );
      toast(
        res.data.capped
          ? `Exported the newest ${res.data.rows.length.toLocaleString()} of ${res.data.total.toLocaleString()} gifts (cap ${COMP_EXPORT_CAP.toLocaleString()}).`
          : `Exported ${res.data.rows.length.toLocaleString()} gifts`,
        res.data.capped ? 'info' : 'good',
      );
    } finally {
      setExporting(false);
    }
  }, [query, statusFilter, toast]);

  const columns = useMemo<AdminColumn<CompRecord>[]>(
    () => [
      {
        id: 'recipient',
        header: 'Recipient',
        cell: (comp) => (
          <div className="max-w-[18rem]">
            <span className="block truncate font-semibold text-ink" title={comp.email}>
              {comp.email}
            </span>
            {comp.note ? (
              <span className="block truncate text-[10px] text-ink3" title={comp.note}>
                {comp.note}
              </span>
            ) : null}
          </div>
        ),
      },
      {
        id: 'access',
        header: 'Access',
        cell: (comp) => `${compDurationShort(comp.duration)} of ${comp.plan_id}`,
      },
      {
        id: 'status',
        header: 'Status',
        cell: (comp) => (
          <span className={cn(consoleChrome.badge, STATUS_TONE[comp.status])}>
            {STATUS_LABEL[comp.status]}
          </span>
        ),
      },
      {
        id: 'deadline',
        header: 'Deadline',
        cell: (comp) => <span className="text-ink3">{statusDetail(comp)}</span>,
      },
      {
        id: 'source',
        header: 'Source',
        cell: (comp) => {
          const source = compSource(comp);
          const referrer = compReferrerId(comp);
          return (
            <span className="inline-flex flex-wrap items-center gap-1">
              <span className={cn(consoleChrome.badge, SOURCE_TONE[source])}>
                {SOURCE_LABEL[source]}
              </span>
              {source === 'referral' && referrer ? (
                canOpenAccounts ? (
                  <GuardedLink
                    to={`/admin/users?open=${encodeURIComponent(referrer)}`}
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-accent hover:underline"
                  >
                    <UserRoundIcon className="h-3 w-3" aria-hidden="true" /> Referrer
                  </GuardedLink>
                ) : (
                  <span className="text-[10px] text-ink3" title={referrer}>
                    Referrer {referrer.slice(0, 8)}…
                  </span>
                )
              ) : null}
            </span>
          );
        },
      },
      {
        id: 'given',
        header: 'Given by / on',
        hideBelow: 'md',
        cell: (comp) => (
          <span className="block text-ink3">
            <span className="block truncate">
              {comp.granted_by || '—'} · {shortDate(comp.created_at) || '—'}
            </span>
            {comp.redeemed_at ? (
              <span className="block text-[10px]">Claimed {shortDate(comp.redeemed_at)}</span>
            ) : null}
          </span>
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        align: 'right',
        // The sidebar carries the same buttons in its footer.
        detail: false,
        cell: (comp) => {
          // Only something that is running or still claimable can be taken
          // back; offering "revoke" on an expired gift would do nothing.
          if (!compWithdrawable(comp)) return <span className="text-ink3">—</span>;
          return (
            <span className="inline-flex flex-wrap justify-end gap-1">
              {comp.status === 'pending' ? (
                <button
                  tabIndex={0}
                  type="button"
                  className={btnCls}
                  onClick={() => setPendingResend(comp)}
                  title="Emails a fresh claim link; the earlier link stops working"
                >
                  <MailPlusIcon className="h-3 w-3" /> Resend
                </button>
              ) : null}
              <button
                tabIndex={0}
                type="button"
                className={btnCls}
                onClick={() => setPendingRevoke(comp)}
                title={
                  comp.status === 'active'
                    ? 'Ends their free access now'
                    : 'Makes the invitation link stop working'
                }
              >
                <Undo2Icon className="h-3 w-3" /> Revoke
              </button>
            </span>
          );
        },
      },
    ],
    [canOpenAccounts],
  );

  // A gift's record in the console's details sidebar: who, what, where it came
  // from, every date, and the same Resend / Revoke the row offers.
  const ledgerDetail = useMemo<AdminTableDetail<CompRecord>>(
    () => ({
      icon: GiftIcon,
      title: (comp) => comp.email,
      subtitle: (comp) => `${compDurationShort(comp.duration)} of ${comp.plan_id}`,
      badges: (comp) => {
        const source = compSource(comp);
        return (
          <>
            <span className={cn(consoleChrome.badge, STATUS_TONE[comp.status])}>
              {STATUS_LABEL[comp.status]}
            </span>
            <span className={cn(consoleChrome.badge, SOURCE_TONE[source])}>
              {SOURCE_LABEL[source]}
            </span>
          </>
        );
      },
      render: (comp) => <CompDetailBody comp={comp} canOpenAccounts={canOpenAccounts} />,
      actions: (comp) => (
        <>
          <CopyTextButton label="Copy ID" text={comp.id} />
          {comp.status === 'pending' ? (
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              onClick={() => setPendingResend(comp)}
            >
              <MailPlusIcon className="h-3.5 w-3.5" aria-hidden="true" /> Resend
            </button>
          ) : null}
          {compWithdrawable(comp) ? (
            <button
              tabIndex={0}
              type="button"
              className={dangerCls}
              onClick={() => setPendingRevoke(comp)}
            >
              <Undo2Icon className="h-3.5 w-3.5" aria-hidden="true" /> Revoke
            </button>
          ) : null}
        </>
      ),
    }),
    [canOpenAccounts],
  );

  const pageReferrals = useMemo(
    () => comps.filter((comp) => compSource(comp) === 'referral').length,
    [comps],
  );

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const renderPanel = useCallback(
    (kind: string): ReactNode => {
      switch (kind) {
        case 'gift':
          return (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className={consoleChrome.metaLabel}>New gift</p>
                <InfoButton
                  label="About giving free access"
                  icon={GiftIcon}
                  align="end"
                  info={{
                    title: 'Giving free access',
                    summary:
                      'An address that already has an account gets Pro now; any other address is emailed a claim link that works for 30 days.',
                    points: [
                      'Gifts stack: a gift on an account that already has free access extends its period.',
                      'The note is quoted in the email the recipient gets.',
                      'Confirming again after a lost response returns the first gift — no second period, ledger row or email.',
                      'A new gift to the same address with new terms is a new gift and stacks.',
                    ],
                    note: 'Owner only, and audited. Revoke from the ledger ends access or disables the link.',
                  }}
                />
              </div>
              <Field label="Email address">
                <input
                  className={inputCls}
                  type="email"
                  autoComplete="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="friend@example.com"
                />
              </Field>
              <fieldset className="space-y-1.5">
                <legend className={consoleChrome.metaLabel}>How long</legend>
                <div className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-1">
                  {COMP_DURATIONS.map((option) => (
                    <label
                      key={option.id}
                      className={cn(
                        // The radio is visually hidden, so the card carries its focus ring.
                        'flex cursor-pointer flex-col gap-0.5 rounded-lg border px-2.5 py-1.5 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]',
                        duration === option.id
                          ? 'border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)]'
                          : 'border-edge hover:bg-panel2',
                      )}
                    >
                      <span className="flex items-center gap-1.5">
                        <input
                          type="radio"
                          name="comp-duration"
                          className="sr-only"
                          aria-label={option.label}
                          checked={duration === option.id}
                          onChange={() => setDuration(option.id)}
                        />
                        <span className="text-xs font-semibold text-ink">{option.label}</span>
                      </span>
                      <span className="text-[10px] text-ink3">{option.hint}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <Field label="Personal note (optional)" hint="Quoted in the email they receive.">
                <textarea
                  className={cn(inputCls, 'h-14 resize-none')}
                  value={note}
                  maxLength={500}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Thanks for the detailed bug report — here's a month on us."
                />
              </Field>
              <button
                tabIndex={!canSend ? -1 : 0}
                type="button"
                className={primaryBtnCls}
                disabled={!canSend}
                onClick={() => setConfirmGift(true)}
              >
                {sending ? (
                  <Loader2Icon className="h-3 w-3 animate-spin" aria-hidden="true" />
                ) : (
                  <SendIcon className="h-3 w-3" />
                )}
                Give free access
              </button>
            </div>
          );
        case 'ledger': {
          // Keep the current page on screen while the next one loads.
          if (loading && comps.length === 0 && !filtered) {
            return <LoadingLine>Loading gifts…</LoadingLine>;
          }
          // With nothing loaded the failure is the whole panel; a failed refresh
          // of a loaded page says so above the gifts instead of hiding them.
          if (error && comps.length === 0 && !filtered) {
            return <ErrorRetry message={error} onRetry={load} />;
          }
          if (comps.length === 0 && !filtered && !loading) {
            return <p className={consoleChrome.empty}>No free access has been given yet.</p>;
          }
          return (
            <div className="flex h-full min-h-0 flex-col gap-2 overflow-y-auto">
              {error ? <ErrorRetry layout="banner" message={error} onRetry={load} /> : null}
              <div className="flex flex-wrap items-end gap-1.5">
                <form
                  className="flex min-w-0 flex-1 items-end gap-1.5"
                  onSubmit={(event) => {
                    event.preventDefault();
                    setLedgerFilter({ q: queryDraft.trim() });
                  }}
                >
                  <Field label="Search gifts" className="min-w-0 flex-1">
                    <input
                      className={inputCls}
                      type="search"
                      value={queryDraft}
                      onChange={(event) => setQueryDraft(event.target.value)}
                      placeholder="Recipient email"
                    />
                  </Field>
                  <button tabIndex={0} type="submit" className={primaryBtnCls}>
                    Search
                  </button>
                </form>
                <Field label="Gift status">
                  <select
                    className={inputCls}
                    value={statusFilter}
                    onChange={(event) =>
                      setLedgerFilter({ status: parseStatusFilter(event.target.value) })
                    }
                  >
                    {STATUS_FILTERS.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Source" hint="Narrows this page in the browser.">
                  <select
                    className={inputCls}
                    value={sourceFilter}
                    onChange={(event) => setSourceFilter(event.target.value as CompSourceFilter)}
                  >
                    {SOURCE_FILTERS.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <button
                  tabIndex={0}
                  type="button"
                  className={btnCls}
                  disabled={exporting || loading || total === 0}
                  onClick={() => void exportLedger()}
                  aria-label="Export gifts CSV"
                >
                  <DownloadIcon className="h-3 w-3" aria-hidden="true" /> CSV
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  className={btnCls}
                  disabled={checkedWithdrawable.length === 0 || loading}
                  onClick={() => setConfirmBulkRevoke(true)}
                  title="Revokes every checked active or invited gift, one at a time"
                >
                  <Undo2Icon className="h-3 w-3" aria-hidden="true" /> Revoke selected
                  {checkedWithdrawable.length > 0 ? ` (${checkedWithdrawable.length})` : ''}
                </button>
              </div>
              <StatGrid className="md:grid-cols-3 xl:grid-cols-3">
                <StatCard
                  label="Live free access"
                  value={live.toLocaleString()}
                  sub="Active or still claimable"
                  icon={SparklesIcon}
                  tone="good"
                  {...(!filtered && total > 0
                    ? { ring: { value: live, max: total, label: 'Share of all gifts still live' } }
                    : {})}
                  info={{
                    summary:
                      'Gifts running now plus invitations that can still be claimed, across the whole ledger — the filter does not change it.',
                    note: 'Ended, never-claimed and revoked gifts are not live.',
                  }}
                />
                <StatCard
                  label={filtered ? 'Matching gifts' : 'Gifts given'}
                  value={total.toLocaleString()}
                  sub={filtered ? 'For the current search and status' : 'Every gift, newest first'}
                  icon={HistoryIcon}
                  tone="accent"
                  info={{
                    summary: filtered
                      ? 'Gifts matching the email search and status filter, over every page.'
                      : 'Every gift ever given from this console or the referral programme.',
                  }}
                />
                <StatCard
                  label="Referral gifts"
                  value={pageReferrals.toLocaleString()}
                  sub={`of ${comps.length.toLocaleString()} on this page`}
                  icon={UserRoundIcon}
                  tone="info"
                  info={{
                    summary:
                      'Gifts on this page that the referral programme created rather than an owner. Open one to reach its referrer.',
                    note: 'Counts the loaded page only; the server does not total gifts by source.',
                  }}
                />
              </StatGrid>
              {sourceFilter !== 'all' ? (
                <p className="text-[11px] text-ink3">
                  {visibleComps.length} of {comps.length} on this page from{' '}
                  {SOURCE_LABEL[sourceFilter].toLowerCase()}
                </p>
              ) : null}
              <AdminTable
                label="Free access gifts"
                rows={visibleComps}
                columns={columns}
                rowKey={(comp) => comp.id}
                detail={ledgerDetail}
                selection={{ selected: checked, onChange: setChecked }}
                loading={loading}
                minWidth="48rem"
                className="min-h-40 rounded-xl border border-edge"
                empty="No gifts match."
              />
              {total > PAGE_SIZE ? (
                <footer className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink3">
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
              ) : null}
            </div>
          );
        }
        // A channel with no arm renders nothing rather than the ledger: the
        // console draws a titled card either way, and a gift ledger appearing
        // under a new channel's heading is worse than an empty panel.
        default:
          return null;
      }
    },
    [
      comps,
      loading,
      error,
      load,
      email,
      duration,
      note,
      canSend,
      sending,
      live,
      total,
      page,
      pageCount,
      filtered,
      queryDraft,
      setLedgerFilter,
      statusFilter,
      exporting,
      exportLedger,
      columns,
      ledgerDetail,
      pageReferrals,
      sourceFilter,
      visibleComps,
      checked,
      checkedWithdrawable,
    ],
  );

  return (
    <>
      <AdminConsoleCanvas
        moduleId="comps"
        title="Free Access"
        subtitle="Give someone Pro on the house"
        channels={CHANNELS}
        presets={PRESETS}
        defaultPresetId="give"
        renderPanel={renderPanel}
        compactPanelOrder={['gift', 'ledger']}
        barExtra={
          <button
            tabIndex={loading ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={loading}
            onClick={load}
          >
            <RefreshCwIcon className={cn('h-3 w-3', loading && 'animate-spin')} /> Refresh
          </button>
        }
      />
      <ConfirmDialog
        open={confirmGift}
        onClose={() => setConfirmGift(false)}
        title={`Give free access to ${trimmedEmail}?`}
        description={`This gives ${trimmedEmail} ${compDurationPhrase(duration)} of Pro at no charge. An existing account is upgraded immediately; otherwise an invitation email is sent.`}
        confirmLabel="Give free access"
        onConfirm={send}
      />
      <ConfirmDialog
        open={pendingResend !== null}
        onClose={() => setPendingResend(null)}
        title={`Resend the invitation to ${pendingResend?.email ?? 'them'}?`}
        description="A fresh claim link is emailed and the earlier link stops working. The 30-day claim window starts again."
        confirmLabel="Resend invitation"
        onConfirm={confirmResend}
      />
      <ConfirmDialog
        open={confirmBulkRevoke}
        onClose={() => setConfirmBulkRevoke(false)}
        title={`Revoke ${checkedWithdrawable.length} gift${checkedWithdrawable.length === 1 ? '' : 's'}?`}
        description="Each active gift's remaining time is taken off its account and invitations stop working. Gifts are revoked one at a time; a failure does not stop the others."
        destructive
        confirmLabel="Revoke selected"
        onConfirm={revokeChecked}
      />
      <ConfirmDialog
        open={pendingRevoke !== null}
        onClose={() => setPendingRevoke(null)}
        title={pendingRevoke?.status === 'active' ? 'Revoke this gift?' : 'Withdraw invitation?'}
        description={
          pendingRevoke?.status === 'active'
            ? 'The time left on this gift is taken off the account now. Other gifts on the account keep running; with none left, the account loses Pro.'
            : `The link sent to ${pendingRevoke?.email ?? 'them'} stops working. They are not notified.`
        }
        destructive
        confirmLabel="Revoke"
        onConfirm={confirmRevoke}
      />
    </>
  );
}
