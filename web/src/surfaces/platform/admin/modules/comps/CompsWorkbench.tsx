import { plural } from '@/lib/utils/plural';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RefreshCwIcon } from 'lucide-react';
import { profileCanAccessModule } from '@linearbits/shared/permissions';
import { useAuth } from '@admin/shell/adminAuth';
import { type AdminColumn, type AdminTableDetail } from '@admin/shell/AdminTable';
import { downloadCsv } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import { AdminConsoleCanvas } from '@admin/shell/console';
import { btnCls, useUnsavedChangesWarning } from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { cn } from '@linearbits/shared/ui/cn';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { createOperatorIntentKey } from '@admin/modules/billing/operatorIntentKey';
import {
  compDurationPhrase,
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
  type CompStatusFilter,
} from './compsApi';
import {
  CHANNELS,
  compWindow,
  compWithdrawable,
  PAGE_SIZE,
  parseStatusFilter,
  PRESETS,
  type CompSourceFilter,
} from './compsWorkbenchConfig';
import { buildCompColumns, buildCompLedgerDetail } from './compsLedgerColumns';
import { CompGiftForm } from './CompGiftForm';
import { CompLedgerPanel } from './CompLedgerPanel';

export { compWindow };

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
  const shownFilterKeyRef = useRef('');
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
    const currentScopeKey = JSON.stringify([page, query, statusFilter]);
    setLoading(true);
    const start = page * PAGE_SIZE;
    void listComps({ start, end: start + PAGE_SIZE, q: query, status: statusFilter })
      .then((res) => {
        if (!request.isLatest(mine)) return;
        if (!res.ok) {
          if (shownFilterKeyRef.current !== currentScopeKey) {
            shownFilterKeyRef.current = currentScopeKey;
            setComps([]);
            setTotal(0);
            setLive(0);
            setChecked(new Set());
          }
          setError(res.error);
          return;
        }
        // A revoke or a shrinking ledger can leave this page past the end;
        // step back to the last page that exists rather than showing none.
        if (page > 0 && start >= res.data.total) {
          setPage(Math.max(0, Math.ceil(res.data.total / PAGE_SIZE) - 1));
          return;
        }
        shownFilterKeyRef.current = currentScopeKey;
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
        if (shownFilterKeyRef.current !== currentScopeKey) {
          shownFilterKeyRef.current = currentScopeKey;
          setComps([]);
          setTotal(0);
          setLive(0);
          setChecked(new Set());
        }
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
          : `Exported ${res.data.rows.length.toLocaleString()} ${plural(res.data.rows.length, 'gift')}`,
        res.data.capped ? 'info' : 'good',
      );
    } finally {
      setExporting(false);
    }
  }, [query, statusFilter, toast]);

  const columns = useMemo<AdminColumn<CompRecord>[]>(
    () =>
      buildCompColumns({
        canOpenAccounts,
        onResend: setPendingResend,
        onRevoke: setPendingRevoke,
      }),
    [canOpenAccounts],
  );

  // A gift's record in the console's details sidebar: who, what, where it came
  // from, every date, and the same Resend / Revoke the row offers.
  const ledgerDetail = useMemo<AdminTableDetail<CompRecord>>(
    () =>
      buildCompLedgerDetail({
        canOpenAccounts,
        onResend: setPendingResend,
        onRevoke: setPendingRevoke,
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
            <CompGiftForm
              email={email}
              duration={duration}
              note={note}
              canSend={canSend}
              sending={sending}
              onEmailChange={setEmail}
              onDurationChange={setDuration}
              onNoteChange={setNote}
              onSubmit={() => setConfirmGift(true)}
            />
          );
        case 'ledger':
          return (
            <CompLedgerPanel
              comps={comps}
              visibleComps={visibleComps}
              columns={columns}
              ledgerDetail={ledgerDetail}
              loading={loading}
              error={error}
              onRetry={load}
              filtered={filtered}
              queryDraft={queryDraft}
              onQueryDraftChange={setQueryDraft}
              onSearchSubmit={(q) => setLedgerFilter({ q })}
              statusFilter={statusFilter}
              onStatusFilterChange={(status) => setLedgerFilter({ status })}
              sourceFilter={sourceFilter}
              onSourceFilterChange={setSourceFilter}
              exporting={exporting}
              onExport={() => void exportLedger()}
              checked={checked}
              onCheckedChange={setChecked}
              checkedWithdrawableCount={checkedWithdrawable.length}
              onBulkRevoke={() => setConfirmBulkRevoke(true)}
              live={live}
              total={total}
              pageReferrals={pageReferrals}
              page={page}
              pageCount={pageCount}
              onPageChange={setPage}
            />
          );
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
