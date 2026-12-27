import { plural } from '@/lib/utils/plural';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  DownloadIcon,
  Undo2Icon,
  UserPlusIcon,
  UserRoundIcon,
} from 'lucide-react';
import { profileCanAccessModule } from '@linearbits/shared/permissions';
import { downloadCsv } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { revokeComp } from '@admin/modules/comps/compsApi';
import { useAuth } from '@admin/shell/adminAuth';
import { AdminTable, type AdminColumn, type AdminTableDetail } from '@admin/shell/AdminTable';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { btnCls, ErrorRetry, Field, inputCls, Pager } from '@admin/shell/forms/adminFormUi';
import { AdminDisclosure } from '@admin/shell/InfoPopover';
import { GuardedLink } from '@admin/shell/navigationGuard';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import {
  fetchReferralClaimExport,
  GROWTH_EXPORT_CAP,
  growthUnavailable,
  listReferralClaims,
  type ReferralClaim,
  type ReferralClaimStatusFilter,
} from './growthApi';
import {
  CLAIM_STATUS_META,
  ClaimStatusChip,
  dateTime,
  FlagChip,
  flagMeta,
  GrowthUnavailable,
  shortDate,
  useRecordDetailUrl,
} from './growthUi';

const REFERRAL_PAGE_SIZE = 50;

const STATUS_FILTERS: readonly { id: ReferralClaimStatusFilter; label: string }[] = [
  { id: 'all', label: 'All claims' },
  { id: 'pending', label: CLAIM_STATUS_META.pending.label },
  { id: 'activated', label: CLAIM_STATUS_META.activated.label },
  { id: 'revoked', label: CLAIM_STATUS_META.revoked.label },
];

export function parseClaimStatus(value: string | null): ReferralClaimStatusFilter {
  return STATUS_FILTERS.some((option) => option.id === value)
    ? (value as ReferralClaimStatusFilter)
    : 'all';
}

// Stable: AdminTable re-opens its record whenever the row keys change identity.
const claimKey = (claim: ReferralClaim) => claim.id;

type PanelState =
  | { status: 'loading' }
  | { status: 'ready' }
  | { status: 'unavailable'; code: number }
  | { status: 'error'; error: string };

function PersonLink({ id, email, canOpen }: { id: string; email: string; canOpen: boolean }) {
  if (!id) return <span>{email || '—'}</span>;
  return canOpen ? (
    <GuardedLink
      to={`/admin/users?open=${encodeURIComponent(id)}`}
      className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
    >
      <UserRoundIcon className="h-3 w-3" aria-hidden="true" />
      {email || id}
    </GuardedLink>
  ) : (
    <span title={id}>{email || id}</span>
  );
}

export function ReferralsPanel({
  query,
  status,
  openId,
  reload,
  onFilter,
  onOpen,
}: {
  query: string;
  status: ReferralClaimStatusFilter;
  openId: string | null;
  reload: number;
  onFilter: (patch: { q?: string; status?: ReferralClaimStatusFilter }) => void;
  onOpen: (id: string | null) => void;
}) {
  const { toast } = useToast();
  const { profile } = useAuth();
  const canOpenAccounts = profileCanAccessModule(profile, 'users', 'view');
  const [claims, setClaims] = useState<ReferralClaim[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [state, setState] = useState<PanelState>({ status: 'loading' });
  const [loaded, setLoaded] = useState(false);
  const [queryDraft, setQueryDraft] = useState(query);
  const [syncedQuery, setSyncedQuery] = useState(query);
  if (syncedQuery !== query) {
    setSyncedQuery(query);
    setQueryDraft(query);
  }
  // Back to page one in the same render as the filter change.
  const filterKey = JSON.stringify([query, status]);
  const [pagedFilterKey, setPagedFilterKey] = useState(filterKey);
  if (pagedFilterKey !== filterKey) {
    setPagedFilterKey(filterKey);
    setPage(0);
  }
  const [pendingRevoke, setPendingRevoke] = useState<ReferralClaim | null>(null);
  const [exporting, setExporting] = useState(false);
  const request = useLatestRequest();
  const [retry, setRetry] = useState(0);
  const load = useCallback(() => setRetry((n) => n + 1), []);

  useEffect(() => {
    const mine = request.begin();
    setState({ status: 'loading' });
    const start = page * REFERRAL_PAGE_SIZE;
    void listReferralClaims({ q: query, status, start, end: start + REFERRAL_PAGE_SIZE }).then(
      (res) => {
        if (!request.isLatest(mine)) return;
        if (!res.ok) {
          setState(
            growthUnavailable(res)
              ? { status: 'unavailable', code: res.status }
              : { status: 'error', error: res.error },
          );
          return;
        }
        // A shrinking list can leave this page past the end: step back.
        if (page > 0 && start >= res.data.total) {
          setPage(Math.max(0, Math.ceil(res.data.total / REFERRAL_PAGE_SIZE) - 1));
          return;
        }
        setClaims(res.data.items);
        setTotal(res.data.total);
        setState({ status: 'ready' });
        setLoaded(true);
      },
    );
  }, [page, query, status, reload, retry, request]);

  const confirmRevoke = useCallback(async () => {
    if (!pendingRevoke) return;
    const res = await revokeComp(pendingRevoke.id);
    if (!res.ok) throw new Error(res.error || 'Could not revoke the referral');
    toast(res.data.message || 'Referral revoked', 'good');
    setPendingRevoke(null);
    load();
  }, [load, pendingRevoke, toast]);

  const exportClaims = useCallback(async () => {
    setExporting(true);
    try {
      const res = await fetchReferralClaimExport({ q: query, status });
      if (!res.ok) {
        toast(res.error || 'Could not export referrals', 'bad');
        return;
      }
      try {
        await recordConsoleExport('growth_referrals', res.data.rows.length, {
          q: query,
          status: status === 'all' ? '' : status,
        });
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Could not export referrals', 'bad');
        return;
      }
      downloadCsv(
        'referral-claims',
        [
          { header: 'claimant_email', value: (c: ReferralClaim) => c.claimant_email },
          { header: 'claimant_profile_id', value: (c) => c.claimant_profile_id },
          { header: 'referrer_email', value: (c) => c.referrer_email },
          { header: 'referrer_profile_id', value: (c) => c.referrer_profile_id },
          { header: 'code', value: (c) => c.code },
          { header: 'status', value: (c) => c.status },
          { header: 'flags', value: (c) => c.flags.join(' ') },
          { header: 'claimed_at', value: (c) => c.claimed_at },
          { header: 'granted_until', value: (c) => c.granted_until },
          { header: 'rewarded_at', value: (c) => c.rewarded_at ?? '' },
          { header: 'revoked_at', value: (c) => c.revoked_at ?? '' },
          { header: 'comp_id', value: (c) => c.id },
        ],
        res.data.rows,
      );
      toast(
        res.data.capped
          ? `Exported the newest ${res.data.rows.length.toLocaleString()} of ${res.data.total.toLocaleString()} referrals (cap ${GROWTH_EXPORT_CAP.toLocaleString()}).`
          : `Exported ${res.data.rows.length.toLocaleString()} ${plural(res.data.rows.length, 'referral')}`,
        res.data.capped ? 'info' : 'good',
      );
    } finally {
      setExporting(false);
    }
  }, [query, status, toast]);

  const columns = useMemo<AdminColumn<ReferralClaim>[]>(
    () => [
      {
        id: 'claimant',
        header: 'Friend',
        cell: (c) => (
          <span
            className="block max-w-[16rem] truncate font-semibold text-ink"
            title={c.claimant_email}
          >
            {c.claimant_email || '—'}
          </span>
        ),
      },
      {
        id: 'referrer',
        header: 'Referrer',
        cell: (c) => (
          <span className="block max-w-[16rem] truncate" title={c.referrer_email}>
            {c.referrer_email || '—'}
          </span>
        ),
      },
      {
        id: 'code',
        header: 'Code',
        hideBelow: 'md',
        cell: (c) => <span className="font-mono">{c.code}</span>,
      },
      {
        id: 'claimed',
        header: 'Claimed',
        cell: (c) => <span className="text-ink3">{shortDate(c.claimed_at) || '—'}</span>,
      },
      {
        id: 'status',
        header: 'Status',
        cell: (c) => <ClaimStatusChip status={c.status} />,
      },
      {
        id: 'flags',
        header: 'Flags',
        cell: (c) =>
          c.flags.length === 0 ? (
            <span className="text-ink3">—</span>
          ) : (
            <span className="inline-flex flex-wrap gap-1">
              {c.flags.map((flag) => (
                <FlagChip key={flag} flag={flag} />
              ))}
            </span>
          ),
      },
    ],
    [],
  );

  const detail = useMemo<AdminTableDetail<ReferralClaim>>(
    () => ({
      title: (c) => c.claimant_email || 'Referral claim',
      subtitle: (c) => (c.referrer_email ? `Referred by ${c.referrer_email}` : 'Referral claim'),
      icon: UserPlusIcon,
      badges: (c) => (
        <>
          <ClaimStatusChip status={c.status} />
          {c.flags.map((flag) => (
            <FlagChip key={flag} flag={flag} />
          ))}
        </>
      ),
      render: (c) => (
        <>
          <AdminDetailSection
            title="Parties"
            fields={[
              {
                label: 'Friend',
                value: (
                  <PersonLink
                    id={c.claimant_profile_id}
                    email={c.claimant_email}
                    canOpen={canOpenAccounts}
                  />
                ),
              },
              {
                label: 'Referrer',
                value: (
                  <PersonLink
                    id={c.referrer_profile_id}
                    email={c.referrer_email}
                    canOpen={canOpenAccounts}
                  />
                ),
              },
              { label: 'Code', value: <span className="font-mono">{c.code}</span> },
            ]}
          />
          <AdminDetailSection
            title="Timeline"
            fields={[
              { label: 'Claimed', value: dateTime(c.claimed_at) },
              { label: 'Friend’s access until', value: dateTime(c.granted_until) },
              {
                label: 'Referrer rewarded',
                value: dateTime(c.rewarded_at) || 'Not yet — the friend has not activated',
              },
              { label: 'Revoked', value: dateTime(c.revoked_at) },
            ]}
          />
          <AdminDetailSection title="Flags">
            {c.flags.length === 0 ? (
              <p className="text-xs text-ink3">No fraud heuristics fired on this claim.</p>
            ) : (
              <ul className="space-y-1.5">
                {c.flags.map((flag) => (
                  <li key={flag} className="text-xs text-ink2">
                    <span className="font-semibold text-warn">{flagMeta(flag).label}:</span>{' '}
                    {flagMeta(flag).explain}
                  </li>
                ))}
              </ul>
            )}
          </AdminDetailSection>
          <AdminDisclosure summary="Record ids">
            <AdminDetailSection
              fields={[
                { label: 'Comp id', value: <span className="break-all font-mono">{c.id}</span> },
                {
                  label: 'Friend id',
                  value: <span className="break-all font-mono">{c.claimant_profile_id}</span>,
                },
                {
                  label: 'Referrer id',
                  value: <span className="break-all font-mono">{c.referrer_profile_id}</span>,
                },
              ]}
            />
          </AdminDisclosure>
        </>
      ),
      actions: (c) => {
        if (c.status === 'revoked') return null;
        // The comps route only ends a gift that is still running.
        const ended = Boolean(c.granted_until) && Date.parse(c.granted_until) <= Date.now();
        return (
          <button
            tabIndex={ended ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={ended}
            title={ended ? 'The friend’s referral access has already ended' : undefined}
            onClick={() => setPendingRevoke(c)}
          >
            <Undo2Icon className="h-3.5 w-3.5" aria-hidden="true" /> Revoke
          </button>
        );
      },
    }),
    [canOpenAccounts],
  );

  const activeKey = useRecordDetailUrl({
    rows: claims,
    rowKey: claimKey,
    detail,
    openKey: openId,
    setOpenKey: onOpen,
    ready: loaded && state.status === 'ready',
  });

  const filtered = query !== '' || status !== 'all';
  const pageCount = Math.max(1, Math.ceil(total / REFERRAL_PAGE_SIZE));

  if (state.status === 'unavailable') {
    return (
      <div className="p-3">
        <GrowthUnavailable
          what="Referral claims"
          detail={`/api/admin/growth/referrals answered ${state.code}. Deploy the backend with migration 337 (referral program), then check again.`}
          onRetry={load}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
      <div className="flex flex-wrap items-end gap-1.5">
        <form
          className="flex min-w-0 flex-1 items-end gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            onFilter({ q: queryDraft.trim() });
          }}
        >
          <Field label="Search referrals" className="min-w-0 flex-1">
            <input
              className={inputCls}
              type="search"
              value={queryDraft}
              onChange={(event) => setQueryDraft(event.target.value)}
              placeholder="Friend or referrer email, or code"
            />
          </Field>
          <button tabIndex={0} type="submit" className={btnCls}>
            Search
          </button>
        </form>
        <Field label="Status">
          <select
            className={inputCls}
            value={status}
            onChange={(event) => onFilter({ status: parseClaimStatus(event.target.value) })}
          >
            {STATUS_FILTERS.map((option) => (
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
          disabled={exporting || state.status === 'loading' || total === 0}
          onClick={() => void exportClaims()}
          aria-label="Export referrals CSV"
        >
          <DownloadIcon className="h-3.5 w-3.5" aria-hidden="true" /> CSV
        </button>
      </div>
      {state.status === 'error' ? (
        <ErrorRetry layout="banner" message={state.error} onRetry={load} />
      ) : null}
      <p className="text-[11px] text-ink3">
        {total.toLocaleString()} {filtered ? 'matching' : 'claims'}
      </p>
      <AdminTable
        label="Referral claims"
        rows={claims}
        columns={columns}
        rowKey={claimKey}
        detail={detail}
        activeKey={activeKey}
        loading={state.status === 'loading'}
        minWidth="44rem"
        className="rounded-xl border border-edge"
        empty={filtered ? 'No referrals match.' : 'Nobody has claimed a referral code yet.'}
      />
      {total > REFERRAL_PAGE_SIZE ? (
        <footer className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink3">
          <span>
            Page {page + 1} of {pageCount} · {REFERRAL_PAGE_SIZE} per page
          </span>
          <Pager
            page={page}
            pageSize={REFERRAL_PAGE_SIZE}
            total={total}
            disabled={state.status === 'loading'}
            onPage={setPage}
            previous={
              <>
                <ChevronLeftIcon className="h-3.5 w-3.5" aria-hidden="true" /> Previous
              </>
            }
            next={
              <>
                Next <ChevronRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
              </>
            }
          />
        </footer>
      ) : null}
      <ConfirmDialog
        open={pendingRevoke !== null}
        onClose={() => setPendingRevoke(null)}
        title={`Revoke ${pendingRevoke?.claimant_email || 'this referral'}?`}
        description={
          pendingRevoke?.status === 'activated'
            ? 'Uses the Free Access revoke: every active free-access gift on the friend’s account ends now and they drop to Free unless they pay. The referrer keeps a reward already paid — end it in Free Access if this was abuse.'
            : 'Uses the Free Access revoke: every active free-access gift on the friend’s account ends now and they drop to Free unless they pay. No referrer reward is paid for a revoked claim.'
        }
        destructive
        confirmLabel="Revoke referral"
        onConfirm={confirmRevoke}
      />
    </div>
  );
}
