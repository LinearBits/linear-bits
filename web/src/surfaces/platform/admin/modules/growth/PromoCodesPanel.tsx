import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  PencilIcon,
  PlusIcon,
  TicketPercentIcon,
} from 'lucide-react';
import { copyText } from '@linearbits/shared/browser/clipboard';
import { publicAppUrl } from '@linearbits/shared/api/config';
import { useTimedKey } from '@/lib/hooks/useTimedKey';
import { downloadCsv } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { AdminTable, type AdminColumn, type AdminTableDetail } from '@admin/shell/AdminTable';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import {
  btnCls,
  ErrorRetry,
  Field,
  inputCls,
  LoadingLine,
  primaryBtnCls,
} from '@admin/shell/forms/adminFormUi';
import { AdminDisclosure } from '@admin/shell/InfoPopover';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import {
  archivePromoCode,
  fetchPromoRedemptionExport,
  growthUnavailable,
  listPromoCodes,
  listPromoRedemptions,
  PROMO_STATUSES,
  promoHeadline,
  restorePromoCode,
  type PromoCode,
  type PromoRedemption,
  type PromoRedemptionStatus,
  type PromoStatusFilter,
} from './growthApi';
import { cyclesLabel, planLabel } from './growthForms';
import {
  Chip,
  dateTime,
  GrowthUnavailable,
  PROMO_STATUS_META,
  PromoStatusChip,
  ratioLabel,
  shortDate,
  useRecordDetailUrl,
  type ChipTone,
} from './growthUi';
import { PromoCodeSheet } from './PromoCodeSheet';

export function parsePromoStatus(value: string | null): PromoStatusFilter {
  return PROMO_STATUSES.includes(value as never) ? (value as PromoStatusFilter) : 'all';
}

const REDEMPTION_META: Record<PromoRedemptionStatus, { label: string; tone: ChipTone }> = {
  started: { label: 'Checkout open', tone: 'muted' },
  trialing: { label: 'Trialing', tone: 'accent' },
  converted: { label: 'Paid', tone: 'good' },
  canceled: { label: 'Canceled', tone: 'warn' },
  expired: { label: 'Abandoned', tone: 'muted' },
};

function RedemptionChip({ status }: { status: PromoRedemptionStatus }) {
  const meta = REDEMPTION_META[status] ?? { label: status, tone: 'muted' as const };
  return <Chip tone={meta.tone}>{meta.label}</Chip>;
}

function promoShareUrl(code: PromoCode): string {
  return `${publicAppUrl()}${code.share_path}`;
}

function redeemedLabel(code: PromoCode): string {
  return `${code.stats.redeemed.toLocaleString()} / ${code.max_redemptions === null ? '∞' : code.max_redemptions.toLocaleString()}`;
}

// Stable: AdminTable re-opens its record whenever the row keys change identity.
const promoKey = (code: PromoCode) => code.id;

type PanelState =
  | { status: 'loading' }
  | { status: 'ready' }
  | { status: 'unavailable'; code: number }
  | { status: 'error'; error: string };

export function PromoCodesPanel({
  query,
  status,
  openId,
  reload,
  onFilter,
  onOpen,
}: {
  query: string;
  status: PromoStatusFilter;
  openId: string | null;
  reload: number;
  onFilter: (patch: { q?: string; status?: PromoStatusFilter }) => void;
  onOpen: (id: string | null) => void;
}) {
  const { toast } = useToast();
  const [codes, setCodes] = useState<PromoCode[]>([]);
  const [state, setState] = useState<PanelState>({ status: 'loading' });
  const [loaded, setLoaded] = useState(false);
  const [queryDraft, setQueryDraft] = useState(query);
  const [syncedQuery, setSyncedQuery] = useState(query);
  if (syncedQuery !== query) {
    setSyncedQuery(query);
    setQueryDraft(query);
  }
  const [sheet, setSheet] = useState<{ editing: PromoCode | null } | null>(null);
  const [pendingArchive, setPendingArchive] = useState<PromoCode | null>(null);
  const [exporting, setExporting] = useState(false);
  // Every code with a restore in flight: one id re-enabled B's button when A's
  // restore finished while B's was still running.
  const [restoringIds, setRestoringIds] = useState<ReadonlySet<string>>(() => new Set());
  const request = useLatestRequest();
  const [retry, setRetry] = useState(0);

  const load = useCallback(() => setRetry((n) => n + 1), []);

  useEffect(() => {
    const mine = request.begin();
    setState({ status: 'loading' });
    void listPromoCodes({ q: query, status }).then((res) => {
      if (!request.isLatest(mine)) return;
      if (res.ok) {
        setCodes(res.data.items);
        setState({ status: 'ready' });
        setLoaded(true);
      } else if (growthUnavailable(res)) {
        setState({ status: 'unavailable', code: res.status });
      } else {
        setState({ status: 'error', error: res.error });
      }
    });
  }, [query, status, reload, retry, request]);

  // A code whose new status the filter on screen does not show (archived under
  // Live, restored under Archived, switched off by an edit) leaves the list, as
  // the next read would; its sidebar closes with it.
  const replace = useCallback(
    (next: PromoCode) => {
      setCodes((current) =>
        status !== 'all' && next.status !== status
          ? current.filter((code) => code.id !== next.id)
          : current.map((code) => (code.id === next.id ? next : code)),
      );
    },
    [status],
  );

  const copyLink = useCallback(
    (code: PromoCode) => {
      const url = promoShareUrl(code);
      void copyText(url).then((ok) =>
        toast(ok ? `Copied ${url}` : 'Could not copy the link', ok ? 'good' : 'bad'),
      );
    },
    [toast],
  );

  // The guard the button's disabled state cannot give: two clicks can land
  // before the re-render that disables it.
  const restoringRef = useRef<Set<string> | null>(null);
  const restore = useCallback(
    async (code: PromoCode) => {
      const inFlight = (restoringRef.current ??= new Set());
      if (inFlight.has(code.id)) return;
      inFlight.add(code.id);
      setRestoringIds((current) => new Set(current).add(code.id));
      try {
        const res = await restorePromoCode(code.id);
        if (!res.ok) {
          toast(res.error || 'Could not restore the code', 'bad');
          return;
        }
        replace(res.data);
        toast(`Restored ${res.data.code}`, 'good');
      } finally {
        restoringRef.current?.delete(code.id);
        setRestoringIds((current) => {
          const next = new Set(current);
          next.delete(code.id);
          return next;
        });
      }
    },
    [replace, toast],
  );

  const confirmArchive = useCallback(async () => {
    if (!pendingArchive) return;
    const res = await archivePromoCode(pendingArchive.id);
    if (!res.ok) throw new Error(res.error || 'Could not archive the code');
    replace(res.data);
    toast(`Archived ${res.data.code}`, 'good');
    setPendingArchive(null);
  }, [pendingArchive, replace, toast]);

  const exportList = useCallback(async () => {
    setExporting(true);
    try {
      // The audit row first: an export the server could not record is not produced.
      try {
        await recordConsoleExport('growth_promo_codes', codes.length, {
          q: query,
          status: status === 'all' ? '' : status,
        });
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Could not export promo codes', 'bad');
        return;
      }
      downloadCsv(
        'promo-codes',
        [
          { header: 'code', value: (c: PromoCode) => c.code },
          { header: 'status', value: (c) => c.status },
          { header: 'headline', value: (c) => promoHeadline(c.trial_days) },
          { header: 'description', value: (c) => c.description },
          { header: 'trial_days', value: (c) => c.trial_days },
          { header: 'plan_ids', value: (c) => c.plan_ids.join(' ') },
          { header: 'intervals', value: (c) => c.intervals.join(' ') },
          { header: 'new_customers_only', value: (c) => c.new_customers_only },
          { header: 'max_redemptions', value: (c) => c.max_redemptions ?? '' },
          { header: 'per_customer_limit', value: (c) => c.per_customer_limit },
          { header: 'starts_at', value: (c) => c.starts_at ?? '' },
          { header: 'expires_at', value: (c) => c.expires_at ?? '' },
          { header: 'active', value: (c) => c.active },
          { header: 'campaign', value: (c) => c.campaign ?? '' },
          { header: 'started', value: (c) => c.stats.started },
          { header: 'trialing', value: (c) => c.stats.trialing },
          { header: 'converted', value: (c) => c.stats.converted },
          { header: 'canceled', value: (c) => c.stats.canceled },
          { header: 'abandoned', value: (c) => c.stats.expired },
          { header: 'redeemed', value: (c) => c.stats.redeemed },
          { header: 'conversion_rate', value: (c) => c.stats.conversion_rate ?? '' },
          { header: 'share_url', value: (c) => promoShareUrl(c) },
          { header: 'created_by', value: (c) => c.created_by_email ?? '' },
          { header: 'created_at', value: (c) => c.created_at },
          { header: 'archived_at', value: (c) => c.archived_at ?? '' },
        ],
        codes,
      );
      toast(`Exported ${codes.length.toLocaleString()} promo codes`, 'good');
    } finally {
      setExporting(false);
    }
  }, [codes, query, status, toast]);

  const columns = useMemo<AdminColumn<PromoCode>[]>(
    () => [
      {
        id: 'code',
        header: 'Code',
        sortValue: (c) => c.code,
        cell: (c) => (
          <div className="max-w-[14rem]">
            <span className="block truncate font-mono font-bold text-ink">{c.code}</span>
            {c.campaign ? (
              <span className="block truncate text-[10px] text-ink3">{c.campaign}</span>
            ) : null}
          </div>
        ),
      },
      {
        id: 'offer',
        header: 'Offer',
        cell: (c) => (
          <div className="max-w-[16rem]">
            <span className="block font-semibold text-ink">{promoHeadline(c.trial_days)}</span>
            {c.description ? (
              <span className="block truncate text-[10px] text-ink3" title={c.description}>
                {c.description}
              </span>
            ) : null}
          </div>
        ),
      },
      {
        id: 'eligible',
        header: 'Plans · cycles',
        hideBelow: 'md',
        cell: (c) => (
          <span className="block text-ink2">
            {c.plan_ids.map(planLabel).join(', ') || '—'} · {cyclesLabel(c.intervals) || '—'}
            {c.new_customers_only ? (
              <span className="block text-[10px] text-ink3">New customers only</span>
            ) : null}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        sortValue: (c) => PROMO_STATUS_META[c.status].label,
        cell: (c) => <PromoStatusChip status={c.status} />,
      },
      {
        id: 'redeemed',
        header: 'Redeemed',
        align: 'right',
        sortValue: (c) => c.stats.redeemed,
        cell: (c) => redeemedLabel(c),
      },
      {
        id: 'conversion',
        header: 'Conversion',
        align: 'right',
        sortValue: (c) => c.stats.conversion_rate,
        cell: (c) => ratioLabel(c.stats.conversion_rate),
      },
    ],
    [],
  );

  const detail = useMemo<AdminTableDetail<PromoCode>>(
    () => ({
      title: (c) => <span className="font-mono">{c.code}</span>,
      subtitle: (c) => promoHeadline(c.trial_days),
      icon: TicketPercentIcon,
      badges: (c) => <PromoStatusChip status={c.status} />,
      render: (c) => <PromoDetailBody key={c.id} code={c} />,
      actions: (c) => (
        <>
          <button tabIndex={0} type="button" className={btnCls} onClick={() => copyLink(c)}>
            <CopyIcon className="h-3.5 w-3.5" aria-hidden="true" /> Copy share link
          </button>
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            onClick={() => setSheet({ editing: c })}
            disabled={c.status === 'archived'}
            title={c.status === 'archived' ? 'Restore the code to edit it' : undefined}
          >
            <PencilIcon className="h-3.5 w-3.5" aria-hidden="true" /> Edit
          </button>
          {c.status === 'archived' ? (
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              onClick={() => void restore(c)}
              disabled={restoringIds.has(c.id)}
              aria-busy={restoringIds.has(c.id)}
            >
              <ArchiveRestoreIcon className="h-3.5 w-3.5" aria-hidden="true" /> Restore
            </button>
          ) : (
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              onClick={() => setPendingArchive(c)}
            >
              <ArchiveIcon className="h-3.5 w-3.5" aria-hidden="true" /> Archive
            </button>
          )}
        </>
      ),
    }),
    [copyLink, restore, restoringIds],
  );

  const activeKey = useRecordDetailUrl({
    rows: codes,
    rowKey: promoKey,
    detail,
    openKey: openId,
    setOpenKey: onOpen,
    ready: loaded && state.status === 'ready',
  });

  const filtered = query !== '' || status !== 'all';

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
      {state.status === 'unavailable' ? (
        <GrowthUnavailable
          what="Promo codes"
          detail={`/api/admin/growth/promo-codes answered ${state.code}. Deploy the backend with migration 336 (billing.promo_codes), then check again.`}
          onRetry={load}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-1.5">
            <form
              className="flex min-w-0 flex-1 items-end gap-1.5"
              onSubmit={(event) => {
                event.preventDefault();
                onFilter({ q: queryDraft.trim() });
              }}
            >
              <Field label="Search codes" className="min-w-0 flex-1">
                <input
                  className={inputCls}
                  type="search"
                  value={queryDraft}
                  onChange={(event) => setQueryDraft(event.target.value)}
                  placeholder="Code, description or campaign"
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
                onChange={(event) => onFilter({ status: parsePromoStatus(event.target.value) })}
              >
                <option value="all">All codes</option>
                {PROMO_STATUSES.map((id) => (
                  <option key={id} value={id}>
                    {PROMO_STATUS_META[id].label}
                  </option>
                ))}
              </select>
            </Field>
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              disabled={exporting || codes.length === 0}
              onClick={() => void exportList()}
              aria-label="Export promo codes CSV"
            >
              <DownloadIcon className="h-3.5 w-3.5" aria-hidden="true" /> CSV
            </button>
            <button
              tabIndex={0}
              type="button"
              className={primaryBtnCls}
              onClick={() => setSheet({ editing: null })}
            >
              <PlusIcon className="h-3.5 w-3.5" aria-hidden="true" /> New promo code
            </button>
          </div>
          {state.status === 'error' ? (
            <ErrorRetry layout="banner" message={state.error} onRetry={load} />
          ) : null}
          <p className="text-[11px] text-ink3">
            {codes.length.toLocaleString()} {filtered ? 'matching' : 'codes'}
          </p>
          <AdminTable
            label="Promo codes"
            rows={codes}
            columns={columns}
            rowKey={promoKey}
            detail={detail}
            activeKey={activeKey}
            loading={state.status === 'loading'}
            minWidth="44rem"
            className="rounded-xl border border-edge"
            empty={
              filtered
                ? 'No codes match.'
                : 'No promo codes yet. Create a free month to share in a newsletter or with a partner.'
            }
          />
        </>
      )}
      <PromoCodeSheet
        open={sheet !== null}
        editing={sheet?.editing ?? null}
        onClose={() => setSheet(null)}
        onSaved={(code, created) => {
          setSheet(null);
          if (created) {
            load();
            onOpen(code.id);
          } else {
            replace(code);
          }
        }}
      />
      <ConfirmDialog
        open={pendingArchive !== null}
        onClose={() => setPendingArchive(null)}
        title={`Archive ${pendingArchive?.code ?? 'this code'}?`}
        description="Customers can no longer redeem it. It stays under All codes and Archived, marked Archived. Trials already running are not affected, and you can restore it later."
        confirmLabel="Archive code"
        onConfirm={confirmArchive}
      />
    </div>
  );
}

const REDEMPTION_PREVIEW = 25;

/** The sidebar body for one code: its terms, its numbers and who redeemed it. */
function PromoDetailBody({ code }: { code: PromoCode }) {
  const { stats } = code;
  return (
    <>
      <AdminDetailSection
        title="Offer"
        fields={[
          { label: 'Headline', value: promoHeadline(code.trial_days) },
          { label: 'Description', value: code.description, wide: true },
          { label: 'Trial', value: `${code.trial_days} days, card required` },
          { label: 'Plans', value: code.plan_ids.map(planLabel).join(', ') },
          { label: 'Cycles', value: cyclesLabel(code.intervals) },
          { label: 'Customers', value: code.new_customers_only ? 'New customers only' : 'Anyone' },
          {
            label: 'Per customer',
            value: `${code.per_customer_limit} use${code.per_customer_limit === 1 ? '' : 's'}`,
          },
          {
            label: 'Max redemptions',
            value:
              code.max_redemptions === null ? 'Unlimited' : code.max_redemptions.toLocaleString(),
          },
        ]}
      />
      <AdminDetailSection
        title="Window"
        fields={[
          { label: 'Starts', value: dateTime(code.starts_at) || 'Immediately' },
          { label: 'Ends', value: dateTime(code.expires_at) || 'Never' },
          { label: 'Active', value: code.active ? 'Yes' : 'No — switched off' },
          { label: 'Campaign', value: code.campaign },
        ]}
      />
      <AdminDetailSection
        title="Performance"
        fields={[
          { label: 'Redeemed', value: redeemedLabel(code) },
          { label: 'Trialing', value: stats.trialing.toLocaleString() },
          { label: 'Paid', value: stats.converted.toLocaleString() },
          { label: 'Canceled in trial', value: stats.canceled.toLocaleString() },
          { label: 'Checkouts open', value: stats.started.toLocaleString() },
          { label: 'Abandoned', value: stats.expired.toLocaleString() },
          { label: 'Trial → paid', value: ratioLabel(stats.conversion_rate) },
        ]}
      />
      <PromoRedemptions code={code} />
      <AdminDisclosure summary="Record details">
        <AdminDetailSection
          fields={[
            { label: 'Id', value: <span className="break-all font-mono">{code.id}</span> },
            {
              label: 'Share link',
              value: <span className="break-all">{promoShareUrl(code)}</span>,
              wide: true,
            },
            {
              label: 'Created',
              value: `${dateTime(code.created_at)}${code.created_by_email ? ` by ${code.created_by_email}` : ''}`,
            },
            { label: 'Updated', value: dateTime(code.updated_at) },
            { label: 'Archived', value: dateTime(code.archived_at) },
          ]}
        />
      </AdminDisclosure>
    </>
  );
}

function PromoRedemptions({ code }: { code: PromoCode }) {
  const { toast } = useToast();
  const [rows, setRows] = useState<PromoRedemption[]>([]);
  const [total, setTotal] = useState(0);
  const [state, setState] = useState<PanelState>({ status: 'loading' });
  const [exporting, setExporting] = useState(false);
  const { key: exported, mark: markExported } = useTimedKey<true>(1500);

  useEffect(() => {
    let live = true;
    setState({ status: 'loading' });
    void listPromoRedemptions(code.id, { start: 0, end: REDEMPTION_PREVIEW }).then((res) => {
      if (!live) return;
      if (res.ok) {
        setRows(res.data.items);
        setTotal(res.data.total);
        setState({ status: 'ready' });
      } else if (growthUnavailable(res)) {
        setState({ status: 'unavailable', code: res.status });
      } else {
        setState({ status: 'error', error: res.error });
      }
    });
    return () => {
      live = false;
    };
  }, [code.id, code.updated_at]);

  const exportRedemptions = async () => {
    setExporting(true);
    try {
      const res = await fetchPromoRedemptionExport(code.id);
      if (!res.ok) {
        toast(res.error || 'Could not export redemptions', 'bad');
        return;
      }
      try {
        await recordConsoleExport('growth_promo_redemptions', res.data.rows.length, {
          code: code.code,
        });
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Could not export redemptions', 'bad');
        return;
      }
      downloadCsv(
        `promo-${code.code.toLowerCase()}-redemptions`,
        [
          { header: 'email', value: (r: PromoRedemption) => r.email ?? '' },
          { header: 'profile_id', value: (r) => r.profile_id ?? '' },
          { header: 'plan_id', value: (r) => r.plan_id },
          { header: 'interval', value: (r) => r.interval },
          { header: 'trial_days', value: (r) => r.trial_days },
          { header: 'status', value: (r) => r.status },
          { header: 'started_at', value: (r) => r.started_at },
          { header: 'trial_started_at', value: (r) => r.trial_started_at ?? '' },
          { header: 'converted_at', value: (r) => r.converted_at ?? '' },
          { header: 'canceled_at', value: (r) => r.canceled_at ?? '' },
          { header: 'checkout_session_id', value: (r) => r.checkout_session_id },
        ],
        res.data.rows,
      );
      markExported(true);
      toast(
        res.data.capped
          ? `Exported the first ${res.data.rows.length.toLocaleString()} of ${res.data.total.toLocaleString()} redemptions`
          : `Exported ${res.data.rows.length.toLocaleString()} redemptions`,
        res.data.capped ? 'info' : 'good',
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <section className="mb-4" aria-label="Redemptions">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <h3 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-ink3">
          Redemptions {state.status === 'ready' ? `(${total.toLocaleString()})` : ''}
        </h3>
        <button
          tabIndex={0}
          type="button"
          className={btnCls}
          disabled={exporting || state.status !== 'ready' || total === 0}
          onClick={() => void exportRedemptions()}
          aria-label="Export redemptions CSV"
        >
          {exported ? (
            <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <DownloadIcon className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          CSV
        </button>
      </div>
      {state.status === 'loading' ? (
        <LoadingLine>Loading redemptions…</LoadingLine>
      ) : state.status === 'unavailable' ? (
        <p className="text-[11px] text-ink3">The redemptions route is not installed yet.</p>
      ) : state.status === 'error' ? (
        <p role="alert" className="text-[11px] text-bad">
          {state.error}
        </p>
      ) : rows.length === 0 ? (
        <p className="text-[11px] text-ink3">Nobody has used this code yet.</p>
      ) : (
        <ul className="divide-y divide-[color:color-mix(in_srgb,var(--border)_55%,transparent)] overflow-hidden rounded-lg border border-edge">
          {rows.map((row) => (
            <li key={row.id} className="flex items-center gap-2 px-2.5 py-1.5 text-xs">
              <div className="min-w-0 flex-1">
                <span className="block truncate text-ink" title={row.email ?? undefined}>
                  {row.email ?? 'Deleted account'}
                </span>
                <span className="block text-[10px] text-ink3">
                  {planLabel(row.plan_id)} {row.interval} · {shortDate(row.started_at)}
                </span>
              </div>
              <RedemptionChip status={row.status} />
            </li>
          ))}
        </ul>
      )}
      {state.status === 'ready' && total > rows.length ? (
        <p className="mt-1 text-[10px] text-ink3">
          Showing the newest {rows.length} of {total.toLocaleString()} — export the CSV for all.
        </p>
      ) : null}
    </section>
  );
}
