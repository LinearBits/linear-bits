import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { BadgeCheckIcon, Loader2Icon, RefreshCwIcon, Undo2Icon } from 'lucide-react';
import {
  fetchAdminBillingGrants,
  revokeAdminBillingGrant,
} from '@linearbits/shared/billing/adminApi';
import {
  type AdminBillingGrant,
  type AdminBillingGrantSource,
} from '@linearbits/shared/billing/types';
import { btnCls, dangerCls, inputCls, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { ReasonPicks } from '@admin/shell/forms/ReasonPicks';
import { GRANT_REVOKE_REASONS } from '@admin/shell/forms/readyReasons';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { mutationErrorMessage } from '@admin/lib/mutationResult';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { cn } from '@linearbits/shared/ui/cn';
import { formatDateTime } from '@admin/lib/format';
import { consoleChrome } from '@admin/shell/console';
import { useAdminDetail, type AdminDetailSpec } from '@admin/shell/detail/adminDetailContext';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { CopyTextButton } from '@admin/shell/CopyTextButton';

const PAGE_SIZE = 50;

type GrantSourceFilter = AdminBillingGrantSource | 'all';

/** Every `source_kind` the grants list accepts, in the order the select shows them. */
const SOURCE_OPTIONS: readonly { value: GrantSourceFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'admin', label: 'Admin' },
  { value: 'purchase', label: 'Purchase' },
  { value: 'promo', label: 'Promo' },
  { value: 'referral', label: 'Referral' },
  { value: 'token', label: 'Token unlock' },
];

function sourceLabel(kind: string): string {
  return SOURCE_OPTIONS.find((option) => option.value === kind)?.label ?? kind;
}

/** "manual grant" for the admin list, "grant" across every source, else the kind. */
function grantNoun(source: GrantSourceFilter, count: number): string {
  const plural = count === 1 ? '' : 's';
  if (source === 'admin') return `manual grant${plural}`;
  if (source === 'all') return `grant${plural}`;
  return `${sourceLabel(source).toLowerCase()} grant${plural}`;
}

function subject(row: AdminBillingGrant): string {
  if (row.entitlement_key) {
    return `${row.entitlement_key}${row.meter_amount ? ` ×${row.meter_amount}` : ''}`;
  }
  return `${row.content_ref_type} ${row.content_ref_id}`;
}

function stamp(value?: string | null): string {
  if (!value) return 'No expiry';
  return formatDateTime(value);
}

const STATE_TONE: Record<AdminBillingGrant['state'], string> = {
  active: 'border-[color:color-mix(in_srgb,var(--good)_40%,transparent)] text-good',
  scheduled: 'border-[color:color-mix(in_srgb,var(--accent)_40%,transparent)] text-accent',
  expired: 'border-edge text-ink3',
  revoked: 'border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] text-warn',
};

/** Everything the grants list returns for one row, as the details sidebar shows it. */
function GrantDetailBody({ row }: { row: AdminBillingGrant }) {
  const amount = row.meter_amount ?? row.amount;
  return (
    <>
      <AdminDetailSection
        title="Grant"
        fields={[
          { label: 'Grant ID', value: <span className="font-mono">{row.id}</span> },
          { label: 'Source', value: sourceLabel(row.source_kind) },
          { label: 'Gives', value: subject(row) },
          {
            label: 'Entitlement',
            value: row.entitlement_key
              ? `${row.entitlement_key}${row.entitlement_kind ? ` (${row.entitlement_kind})` : ''}`
              : null,
          },
          {
            label: 'Content',
            value: row.content_ref_type ? `${row.content_ref_type} ${row.content_ref_id}` : null,
          },
          { label: 'Amount', value: amount ? amount.toLocaleString() : null },
          { label: 'Reason', value: row.reason || null, wide: Boolean(row.reason) },
        ]}
      />
      <AdminDetailSection
        title="Account"
        fields={[
          { label: 'Account', value: row.profile_label },
          { label: 'Profile ID', value: <span className="font-mono">{row.profile_id}</span> },
        ]}
      />
      <AdminDetailSection
        title="Lifecycle"
        fields={[
          { label: 'State', value: row.state },
          { label: 'Created', value: row.created_at ? formatDateTime(row.created_at) : null },
          { label: 'Starts', value: row.starts_at ? formatDateTime(row.starts_at) : null },
          { label: 'Expires', value: stamp(row.expires_at) },
          { label: 'Revoked', value: row.revoked_at ? formatDateTime(row.revoked_at) : null },
          {
            label: 'Revoked by',
            value: row.revoked_by_profile_id ? (
              <span className="font-mono">{row.revoked_by_profile_id}</span>
            ) : null,
          },
          {
            label: 'Revocation reason',
            value: row.revocation_reason || null,
            wide: Boolean(row.revocation_reason),
          },
          {
            label: 'Credits reversed',
            value: row.reversed_meter_amount ? row.reversed_meter_amount.toLocaleString() : null,
          },
          { label: 'Revocable', value: row.revocable ? 'Yes' : 'No' },
        ]}
      />
    </>
  );
}

export function BillingGrantLifecycle({ refreshKey = 0 }: { refreshKey?: number }) {
  const { toast } = useToast();
  const [state, setState] = useState<'active' | 'history'>('active');
  const [source, setSource] = useState<GrantSourceFilter>('admin');
  const [rows, setRows] = useState<AdminBillingGrant[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [qInput, setQInput] = useState('');
  const [q, setQ] = useState('');
  const [revokeTarget, setRevokeTarget] = useState<AdminBillingGrant | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const request = useLatestRequest();
  // Each grant card opens the console's details sidebar; this list owns the
  // records it opens, so it highlights them and closes them when it unmounts.
  const host = useAdminDetail();
  const owner = useId();
  const openGrantId = host?.spec?.owner === owner ? host.spec.key : null;

  const load = useCallback(
    async (start = 0) => {
      const id = request.begin();
      setLoading(true);
      try {
        const result = await fetchAdminBillingGrants({
          state,
          q,
          source_kind: source,
          start,
          end: start + PAGE_SIZE,
        });
        if (!request.isLatest(id)) return;
        if (!result.ok) {
          if (start === 0) {
            setRows([]);
            setTotal(0);
          }
          setError(mutationErrorMessage(result, 'Could not load grants.'));
          return;
        }
        setRows((previous) =>
          start === 0 ? (result.data.rows ?? []) : [...previous, ...(result.data.rows ?? [])],
        );
        setTotal(result.data.total ?? 0);
        setError('');
      } catch (loadError) {
        if (!request.isLatest(id)) return;
        if (start === 0) {
          setRows([]);
          setTotal(0);
        }
        setError(loadError instanceof Error ? loadError.message : 'Could not load grants.');
      } finally {
        if (request.isLatest(id)) setLoading(false);
      }
    },
    [q, request, source, state],
  );

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const startRevoke = (row: AdminBillingGrant) => {
    setRevokeTarget(row);
    setRevokeReason('');
    // From the sidebar the card may be scrolled away: bring its reason field in.
    window.requestAnimationFrame(() => {
      const field = document.getElementById(`${owner}-revoke-${row.id}`);
      field?.scrollIntoView?.({ block: 'nearest' });
      field?.focus();
    });
  };
  const grantSpec = (index: number): AdminDetailSpec | null => {
    const row = rows[index];
    if (!row) return null;
    return {
      key: row.id,
      owner,
      title: row.profile_label || row.profile_id,
      subtitle: subject(row),
      icon: BadgeCheckIcon,
      badges: (
        <>
          <span className={cn(consoleChrome.badge, STATE_TONE[row.state])}>{row.state}</span>
          <span className={consoleChrome.badge}>{sourceLabel(row.source_kind)}</span>
        </>
      ),
      body: <GrantDetailBody row={row} />,
      actions: (
        <>
          <CopyTextButton label="Copy grant ID" text={row.id} />
          <CopyTextButton label="Copy profile ID" text={row.profile_id} />
          {row.revocable ? (
            <button
              tabIndex={0}
              type="button"
              className={dangerCls}
              onClick={() => startRevoke(row)}
            >
              <Undo2Icon className="h-3.5 w-3.5" /> Revoke
            </button>
          ) : null}
        </>
      ),
      position: `${index + 1} of ${rows.length}`,
      onPrevious: index > 0 ? () => openGrantRef.current(index - 1) : undefined,
      onNext: index < rows.length - 1 ? () => openGrantRef.current(index + 1) : undefined,
    };
  };
  const openGrant = (index: number) => {
    const spec = grantSpec(index);
    if (spec && host) host.open(spec);
  };
  const openGrantRef = useRef(openGrant);
  openGrantRef.current = openGrant;

  // A refresh, a revoke or "Show more" re-reads the open grant from the new rows.
  const hostRef = useRef(host);
  hostRef.current = host;
  useEffect(() => {
    if (!openGrantId) return;
    const index = rows.findIndex((row) => row.id === openGrantId);
    // A revoked grant leaves the Active list; its sidebar goes with it rather
    // than offering a Revoke that has no card to act on.
    if (index >= 0) openGrantRef.current(index);
    else hostRef.current?.close();
  }, [rows, openGrantId]);
  useEffect(
    () => () => {
      const current = hostRef.current;
      if (current?.spec?.owner === owner) current.close();
    },
    [owner],
  );

  // A new tab or query is a new list: drop the old rows so "history" never
  // shows the active ones while it loads. A refresh or "Show more" keeps them.
  const switchList = (apply: () => void) => {
    setRows([]);
    setTotal(0);
    setError('');
    apply();
  };

  return (
    <section className="space-y-2 border-t border-edge pt-3" aria-label="Grant lifecycle">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-edge bg-panel2 p-0.5">
          {(['active', 'history'] as const).map((tab) => (
            <button
              tabIndex={0}
              key={tab}
              type="button"
              className={cn(
                'rounded-md px-2 py-1 text-[11px] font-semibold capitalize text-ink3',
                state === tab && 'bg-panel text-ink shadow-sm',
              )}
              aria-pressed={state === tab}
              onClick={() => {
                if (tab !== state) switchList(() => setState(tab));
              }}
            >
              {tab}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-1 text-[11px] text-ink3">
          Source
          <select
            className={cn(inputCls, 'min-h-8 py-1')}
            value={source}
            aria-label="Grant source"
            onChange={(event) => {
              const next = event.target.value as GrantSourceFilter;
              if (next !== source) switchList(() => setSource(next));
            }}
          >
            {SOURCE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <form
          className="grid min-w-0 basis-64 flex-1 grid-cols-[minmax(0,1fr)_auto] gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            const next = qInput.trim();
            if (next !== q) switchList(() => setQ(next));
            else void load();
          }}
        >
          <input
            className={inputCls}
            value={qInput}
            onChange={(event) => setQInput(event.target.value)}
            placeholder="Profile, email, entitlement, or grant ID"
            aria-label="Search grants"
          />
          <button tabIndex={0} type="submit" className={btnCls}>
            Search
          </button>
        </form>
        <button
          tabIndex={loading ? -1 : 0}
          type="button"
          className={btnCls}
          onClick={() => void load()}
          aria-label="Refresh grants"
          disabled={loading}
        >
          <RefreshCwIcon className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
        </button>
      </div>

      {error ? (
        <p className="text-xs text-bad" role="alert">
          {error}
        </p>
      ) : null}
      {/* The spinner only stands in for an empty list: "Show more" and a refresh
          used to swap every loaded grant for it, losing the operator's place. */}
      {loading && rows.length === 0 ? (
        <LoadingLine as="p">Loading grants…</LoadingLine>
      ) : rows.length === 0 && !error ? (
        <p className="py-2 text-xs text-ink3">
          No {state} {grantNoun(source, 0)}.
        </p>
      ) : rows.length > 0 ? (
        <div className="max-h-72 space-y-1 overflow-y-auto pr-1">
          {rows.map((row, index) => (
            <article
              key={row.id}
              aria-label={`${row.profile_label || row.profile_id}: ${subject(row)}`}
              aria-current={openGrantId === row.id ? 'true' : undefined}
              {...(host
                ? {
                    tabIndex: 0,
                    onClick: (event: MouseEvent<HTMLElement>) => {
                      if (
                        (event.target as HTMLElement).closest(
                          'a,button,input,select,textarea,label',
                        )
                      ) {
                        return;
                      }
                      openGrant(index);
                    },
                    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
                      if (event.target !== event.currentTarget) return;
                      if (event.key !== 'Enter' && event.key !== ' ') return;
                      event.preventDefault();
                      openGrant(index);
                    },
                  }
                : {})}
              className={cn(
                'rounded-lg border px-2.5 py-1.5 text-xs',
                host &&
                  'cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]',
                openGrantId === row.id
                  ? 'border-[color:color-mix(in_srgb,var(--accent)_45%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_8%,transparent)]'
                  : 'border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_35%,transparent)]',
              )}
            >
              <div className="flex flex-wrap items-start gap-2">
                <div className="min-w-0 flex-[1_1_14rem]">
                  <p className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate font-semibold text-ink">{row.profile_label}</span>
                    <span className={cn(consoleChrome.badge, 'shrink-0')}>
                      {sourceLabel(row.source_kind)}
                    </span>
                  </p>
                  <p className="truncate text-ink2">{subject(row)}</p>
                  <p className="truncate text-[10px] text-ink3">
                    {row.state} · {stamp(row.revoked_at ?? row.expires_at)} ·{' '}
                    {row.reason || 'No create reason'}
                  </p>
                  {row.revocation_reason ? (
                    <p className="mt-1 text-[10px] text-ink3">
                      Revoked: {row.revocation_reason}
                      {row.reversed_meter_amount ? ` · reversed ${row.reversed_meter_amount}` : ''}
                    </p>
                  ) : null}
                </div>
                {row.revocable ? (
                  <button
                    tabIndex={0}
                    type="button"
                    className={cn(dangerCls, 'ml-auto')}
                    onClick={() => startRevoke(row)}
                  >
                    <Undo2Icon className="h-3.5 w-3.5" /> Revoke
                  </button>
                ) : null}
              </div>
              {revokeTarget?.id === row.id ? (
                <div className="mt-2 flex flex-wrap gap-1 border-t border-edge pt-2">
                  <input
                    id={`${owner}-revoke-${row.id}`}
                    className={cn(inputCls, 'min-w-0 basis-52 flex-1')}
                    value={revokeReason}
                    maxLength={500}
                    onChange={(event) => setRevokeReason(event.target.value)}
                    placeholder="Granted to the wrong account."
                    aria-label="Revocation reason"
                    aria-required="true"
                  />
                  <ReasonPicks
                    className="order-last basis-full"
                    reasons={GRANT_REVOKE_REASONS}
                    value={revokeReason}
                    onPick={setRevokeReason}
                  />
                  <button
                    tabIndex={0}
                    type="button"
                    className={dangerCls}
                    disabled={!revokeReason.trim() || revoking}
                    onClick={() => setConfirmOpen(true)}
                  >
                    Review revocation
                  </button>
                  <button
                    tabIndex={0}
                    type="button"
                    className={btnCls}
                    onClick={() => setRevokeTarget(null)}
                  >
                    Cancel
                  </button>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      ) : null}
      {rows.length > 0 && rows.length < total ? (
        <button
          tabIndex={loading ? -1 : 0}
          type="button"
          className={btnCls}
          disabled={loading}
          onClick={() => void load(rows.length)}
        >
          {loading ? <Loader2Icon className="h-3.5 w-3.5 animate-spin" /> : null}
          {error ? 'Retry loading grants' : 'Show more grants'}
        </button>
      ) : null}
      <p className="text-[10px] text-ink3">
        {total} {state} {grantNoun(source, total)}
      </p>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Revoke this grant?"
        description={
          revokeTarget
            ? `${revokeTarget.profile_label} loses ${subject(revokeTarget)}. Meter credits still available are reversed once. Reason: ${revokeReason.trim()}`
            : ''
        }
        confirmLabel="Revoke grant"
        destructive
        onConfirm={async () => {
          if (!revokeTarget || !revokeReason.trim()) return;
          setRevoking(true);
          try {
            const result = await revokeAdminBillingGrant(revokeTarget.id, revokeReason.trim());
            if (!result.ok) {
              throw new Error(mutationErrorMessage(result, 'Could not revoke grant.'));
            }
            toast(
              result.data.reversed_meter_amount
                ? `Grant revoked; ${result.data.reversed_meter_amount} unused credits reversed.`
                : 'Grant revoked.',
              'good',
            );
            setConfirmOpen(false);
            setRevokeTarget(null);
            await load();
          } finally {
            setRevoking(false);
          }
        }}
      />
    </section>
  );
}
