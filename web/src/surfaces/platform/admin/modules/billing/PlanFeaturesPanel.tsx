/**
 * Pro features — which plan includes each feature, as one matrix: a row per
 * feature entitlement (a flag), a switch per plan, grouped by product area.
 *
 * It edits the same grant rules the raw Grant rules editor does, so the API's
 * gates, /api/billing/me, the learner app and the pricing page all read the
 * answer from here. A row saves in one request under one audit entry with a
 * required reason. Numeric allowances (runs a day, boards, links) live next
 * door in Usage limits; this matrix decides who gets a feature at all.
 *
 * Each row says where the plan decision is enforced. "App" features are walled
 * by the learner app only (their data is public or client-side anyway), and a
 * "Label only" feature changes nothing but the pricing page — the confirm
 * dialog says so before an operator relies on it.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BanIcon,
  CrownIcon,
  DownloadIcon,
  GiftIcon,
  Loader2Icon,
  RefreshCwIcon,
  SearchIcon,
  SparklesIcon,
} from 'lucide-react';
import { downloadAuditedCsv } from '@admin/lib/exportAudit';
import { useAdminModulePermission } from '@admin/shell/useAdminPermission';
import {
  btnCls,
  ErrorRetry,
  inputCls,
  LoadingLine,
  primaryBtnCls,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { Dialog } from '@admin/shell/overlays';
import { InfoButton } from '@admin/shell/InfoPopover';
import { StatCard, StatGrid } from '@admin/shell/StatCard';
import { useToast } from '@admin/shell/ToastProvider';
import { cn } from '@admin/lib/cn';
import {
  featureTier,
  fetchPlanFeatures,
  updatePlanFeature,
  type FeatureEnforcement,
  type FeatureTier,
  type PlanFeatureRow,
  type PlanFeaturesSnapshot,
  type PlanFeatureUpdate,
} from './planFeaturesApi';

type RowDraft = {
  active: boolean;
  plans: Record<string, boolean>;
  offers: Record<string, boolean>;
};

type TierFilter = 'all' | FeatureTier;

const REASON_MAX = 500;

const ENFORCEMENT_LABEL: Record<FeatureEnforcement, string> = {
  'api+app': 'API + app',
  api: 'API',
  app: 'App only',
  none: 'Label only',
};

const ENFORCEMENT_HINT: Record<FeatureEnforcement, string> = {
  'api+app': 'The API refuses accounts without it and the app walls the surface.',
  api: 'The API decides; the app shows whatever the API serves.',
  app: 'The learner app walls the surface; the API serves the underlying data either way.',
  none: 'Nothing in Learn reads this feature: it changes plan cards only, or another service enforces it.',
};

const TIER_LABEL: Record<FeatureTier, string> = {
  free: 'Free',
  pro: 'Paid only',
  none: 'No plan',
  off: 'Off',
};

// Ink text on a tinted fill: the accent and good hues fail contrast as 9px text.
const tierChipCls: Record<FeatureTier, string> = {
  free: 'border-[color:color-mix(in_srgb,var(--good)_45%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_16%,transparent)] text-ink',
  pro: 'border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_20%,transparent)] text-ink',
  none: 'border-edge text-ink2',
  off: 'border-[color:color-mix(in_srgb,var(--warn)_45%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_14%,transparent)] text-ink',
};

const chipCls =
  'inline-flex items-center rounded-full border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide';

/** Free, then the sold plan, then legacy and anything else. */
function planRank(id: string): number {
  if (id === 'free') return 0;
  if (id === 'pro') return 1;
  if (id === 'starter') return 3;
  return 2;
}

function draftOf(row: PlanFeatureRow): RowDraft {
  return { active: row.active, plans: { ...row.plans }, offers: { ...row.offers } };
}

/**
 * What the operator actually changed: only the cells that differ from the row
 * as last read. Drafts are stored this way, not as a full copy of the row, so
 * a reload after another operator's save shows their change instead of
 * replaying the stale copy back over it as if it were this operator's edit.
 */
type TouchedCells = {
  active?: boolean;
  plans: Record<string, boolean>;
  offers: Record<string, boolean>;
};

function touchedCells(row: PlanFeatureRow, view: RowDraft): TouchedCells | undefined {
  const pick = (saved: Record<string, boolean>, next: Record<string, boolean>) => {
    const out: Record<string, boolean> = {};
    for (const [id, included] of Object.entries(next)) {
      if (Boolean(saved[id]) !== included) out[id] = included;
    }
    return out;
  };
  const plans = pick(row.plans, view.plans);
  const offers = pick(row.offers, view.offers);
  const active = view.active !== row.active ? view.active : undefined;
  if (active === undefined && !Object.keys(plans).length && !Object.keys(offers).length) {
    return undefined;
  }
  return { ...(active !== undefined ? { active } : {}), plans, offers };
}

function viewOf(row: PlanFeatureRow, touched: TouchedCells | undefined): RowDraft {
  if (!touched) return draftOf(row);
  return {
    active: touched.active ?? row.active,
    plans: { ...row.plans, ...touched.plans },
    offers: { ...row.offers, ...touched.offers },
  };
}

function diffGrants(
  before: Record<string, boolean>,
  after: Record<string, boolean>,
): Record<string, boolean> | undefined {
  const changed: Record<string, boolean> = {};
  for (const id of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (Boolean(before[id]) !== Boolean(after[id])) changed[id] = Boolean(after[id]);
  }
  return Object.keys(changed).length ? changed : undefined;
}

/** Only what moved, so an untouched plan is never rewritten. */
function diffRow(row: PlanFeatureRow, draft: RowDraft): Omit<PlanFeatureUpdate, 'reason'> {
  const update: Omit<PlanFeatureUpdate, 'reason'> = {};
  if (draft.active !== row.active) update.active = draft.active;
  const plans = diffGrants(row.plans, draft.plans);
  const offers = diffGrants(row.offers, draft.offers);
  if (plans) update.plans = plans;
  if (offers) update.offers = offers;
  return update;
}

function isEmptyUpdate(update: Omit<PlanFeatureUpdate, 'reason'>): boolean {
  return update.active === undefined && !update.plans && !update.offers;
}

/** Paid plans the draft leaves without a feature Free includes. */
function paidPlansMissingFreeFeature(
  draft: RowDraft,
  plans: PlanFeaturesSnapshot['plans'],
): string[] {
  if (!draft.plans.free) return [];
  return plans
    .filter((plan) => plan.active && plan.id !== 'free' && !draft.plans[plan.id])
    .map((plan) => plan.name || plan.id);
}

function PlanSwitch({
  label,
  feature,
  checked,
  disabled,
  title,
  onChange,
}: {
  label: string;
  feature: string;
  checked: boolean;
  disabled: boolean;
  title?: string | undefined;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      title={title}
      className={cn(
        'inline-flex min-h-7 cursor-pointer select-none items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium transition',
        checked
          ? 'border-[color:color-mix(in_srgb,var(--accent)_45%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_12%,transparent)] text-ink'
          : 'border-edge bg-[color:color-mix(in_srgb,var(--surface)_60%,transparent)] text-ink3',
        disabled && 'cursor-not-allowed opacity-60',
      )}
    >
      <input
        type="checkbox"
        role="switch"
        className="h-3.5 w-3.5 accent-[var(--accent)]"
        aria-label={`${feature} on ${label}`}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

function FeatureRow({
  row,
  snapshot,
  draft,
  canManage,
  busy,
  onDraft,
  onSave,
}: {
  row: PlanFeatureRow;
  snapshot: PlanFeaturesSnapshot;
  draft: RowDraft;
  canManage: boolean;
  busy: boolean;
  onDraft: (draft: RowDraft) => void;
  onSave: () => void;
}) {
  const [offerToAdd, setOfferToAdd] = useState('');
  const name = row.display_name || row.key;
  const update = diffRow(row, draft);
  const dirty = !isEmptyUpdate(update);
  const tier = featureTier(draft.active, draft.plans);
  const missing = paidPlansMissingFreeFeature(draft, snapshot.plans);
  // Retired plans stay visible only while they still grant the feature, so
  // their rule can be withdrawn; Starter is labelled legacy (no longer sold).
  const plans = snapshot.plans
    .filter((plan) => plan.active || row.plans[plan.id])
    .sort((a, b) => planRank(a.id) - planRank(b.id));
  const grantedOffers = snapshot.offers.filter(
    (offer) => draft.offers[offer.id] || row.offers[offer.id],
  );
  const addableOffers = snapshot.offers.filter((offer) => offer.active && !draft.offers[offer.id]);
  const lockedFree = Boolean(row.core);
  const meters = row.meters ?? [];

  return (
    <li
      aria-label={`${name} feature`}
      className={cn(
        'rounded-lg border px-2.5 py-2',
        draft.active
          ? 'border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_35%,transparent)]'
          : 'border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_5%,transparent)]',
        dirty && 'ring-1 ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]',
      )}
    >
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5">
        <div className="min-w-0 flex-[1_1_16rem]">
          <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-ink">
            {name}
            <span className={cn(chipCls, tierChipCls[tier])}>{TIER_LABEL[tier]}</span>
            <span
              className={cn(chipCls, 'border-edge text-ink3')}
              title={ENFORCEMENT_HINT[row.enforcement]}
            >
              {ENFORCEMENT_LABEL[row.enforcement]}
            </span>
          </p>
          <p className="break-words text-[10px] text-ink3">
            <code>{row.key}</code> · {row.service_id}
          </p>
          {row.surface ? <p className="mt-0.5 text-[11px] text-ink2">{row.surface}</p> : null}
          {meters.length ? (
            <p className="mt-0.5 text-[10px] text-ink3">
              Capped per period in Usage limits:{' '}
              {meters.map((m) => m.replace(/_/g, ' ')).join(', ')}
            </p>
          ) : null}
        </div>
        <label
          className="inline-flex items-center gap-1.5 text-[11px] text-ink3"
          title={row.active_locked || undefined}
        >
          <input
            type="checkbox"
            role="switch"
            aria-label={`${name} switched on`}
            checked={draft.active}
            disabled={!canManage || busy || Boolean(row.active_locked)}
            onChange={(e) => onDraft({ ...draft, active: e.target.checked })}
          />
          {draft.active ? 'On' : 'Off'}
        </label>
      </div>

      <div
        className="mt-2 flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label={`${name} plans`}
      >
        {plans.map((plan) => {
          const freeLocked = lockedFree && plan.id === 'free';
          return (
            <PlanSwitch
              key={plan.id}
              feature={name}
              label={`${plan.name || plan.id}${plan.id === 'starter' ? ' (legacy)' : ''}`}
              checked={Boolean(draft.plans[plan.id])}
              disabled={!canManage || busy || !draft.active || freeLocked}
              title={freeLocked ? 'Core access stays on Free.' : undefined}
              onChange={(checked) =>
                onDraft({ ...draft, plans: { ...draft.plans, [plan.id]: checked } })
              }
            />
          );
        })}
        {grantedOffers.map((offer) => (
          <PlanSwitch
            key={`offer:${offer.id}`}
            feature={name}
            label={`+ ${offer.title || offer.id}`}
            checked={Boolean(draft.offers[offer.id])}
            disabled={!canManage || busy || !draft.active}
            onChange={(checked) =>
              onDraft({ ...draft, offers: { ...draft.offers, [offer.id]: checked } })
            }
          />
        ))}
      </div>

      {missing.length ? (
        <p role="alert" className="mt-1.5 text-[11px] text-bad">
          Free includes this, so {missing.join(' and ')} must too — upgrading never takes a feature
          away.
        </p>
      ) : null}
      {!draft.active ? (
        <p className="mt-1.5 text-[11px] text-warn">
          {row.off_means === 'open'
            ? 'Off lifts this gate: everyone gets the feature, guests included.'
            : 'Off: no plan grants this feature (staff keep it).'}
        </p>
      ) : null}

      {canManage ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {addableOffers.length && draft.active ? (
            <span className="flex items-center gap-1.5">
              <select
                className={cn(inputCls, 'py-1 text-xs')}
                aria-label={`Add-on offer for ${name}`}
                value={offerToAdd}
                disabled={busy}
                onChange={(e) => setOfferToAdd(e.target.value)}
              >
                <option value="">Also sell as add-on…</option>
                {addableOffers.map((offer) => (
                  <option key={offer.id} value={offer.id}>
                    {offer.title || offer.id}
                  </option>
                ))}
              </select>
              <button
                tabIndex={busy || !offerToAdd ? -1 : 0}
                type="button"
                className={btnCls}
                disabled={busy || !offerToAdd}
                onClick={() => {
                  onDraft({ ...draft, offers: { ...draft.offers, [offerToAdd]: true } });
                  setOfferToAdd('');
                }}
              >
                Add
              </button>
            </span>
          ) : null}
          <span className="flex-1" />
          {dirty ? (
            <button
              tabIndex={busy ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={busy}
              onClick={() => onDraft(draftOf(row))}
            >
              Reset
            </button>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            className={primaryBtnCls}
            aria-label={`Save ${name}`}
            disabled={busy || !dirty || missing.length > 0}
            onClick={onSave}
          >
            {busy ? <Loader2Icon className="h-3.5 w-3.5 animate-spin" /> : null} Save
          </button>
        </div>
      ) : null}
    </li>
  );
}

/** Human lines for the confirm dialog, consequences first. */
function summarize(
  row: PlanFeatureRow,
  update: Omit<PlanFeatureUpdate, 'reason'>,
  snapshot: PlanFeaturesSnapshot,
): string[] {
  const name = row.display_name || row.key;
  const lines: string[] = [];
  if (update.active === false) {
    lines.push(
      row.off_means === 'open'
        ? `Switch ${name} off: the gate lifts and everyone gets it, guests included.`
        : `Switch ${name} off: no plan grants it.`,
    );
  }
  if (update.active === true) lines.push(`Switch ${name} back on.`);
  const planName = (id: string) => snapshot.plans.find((p) => p.id === id)?.name ?? id;
  const offerName = (id: string) => snapshot.offers.find((o) => o.id === id)?.title ?? id;
  for (const [id, included] of Object.entries(update.plans ?? {})) {
    lines.push(
      included
        ? `${planName(id)} now includes ${name}.`
        : `${planName(id)} no longer includes ${name}. Members on ${planName(id)} lose it on their next request.`,
    );
  }
  for (const [id, included] of Object.entries(update.offers ?? {})) {
    lines.push(
      included
        ? `The ${offerName(id)} add-on now grants ${name}.`
        : `The ${offerName(id)} add-on no longer grants ${name}.`,
    );
  }
  if (row.enforcement === 'none') {
    lines.push(
      'Nothing in Learn enforces this feature: only plan cards and other services change.',
    );
  } else if (row.enforcement === 'app') {
    lines.push('Enforced by the learner app only; the API keeps serving the underlying data.');
  }
  return lines;
}

export function PlanFeaturesPanel({ onSaved }: { onSaved?: () => void } = {}) {
  const { toast } = useToast();
  const canManage = useAdminModulePermission('billing-catalog', 'manage');
  const [snapshot, setSnapshot] = useState<PlanFeaturesSnapshot | null>(null);
  const [drafts, setDrafts] = useState<Record<string, TouchedCells>>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState('');
  const [pendingKey, setPendingKey] = useState('');
  const [reason, setReason] = useState('');
  const [saveError, setSaveError] = useState('');
  const [query, setQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [enforcementFilter, setEnforcementFilter] = useState<'all' | FeatureEnforcement>('all');
  const [moduleFilter, setModuleFilter] = useState('all');
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetchPlanFeatures();
    setLoading(false);
    if (!res.ok) {
      setError(res.error || 'Pro features unavailable.');
      return;
    }
    setError('');
    setSnapshot(res.data);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = useMemo(() => snapshot?.features ?? [], [snapshot]);
  const draftFor = useCallback((row: PlanFeatureRow) => viewOf(row, drafts[row.key]), [drafts]);
  const setDraft = useCallback((row: PlanFeatureRow, view: RowDraft) => {
    setDrafts(({ [row.key]: _previous, ...rest }) => {
      const touched = touchedCells(row, view);
      return touched ? { ...rest, [row.key]: touched } : rest;
    });
  }, []);
  const anyDirty = rows.some((row) => !isEmptyUpdate(diffRow(row, draftFor(row))));
  useUnsavedChangesWarning(anyDirty);

  const counts = useMemo(() => {
    const out: Record<FeatureTier, number> = { free: 0, pro: 0, none: 0, off: 0 };
    for (const row of rows) out[featureTier(row.active, row.plans)] += 1;
    return out;
  }, [rows]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      // Filter on the saved tier, and keep a row with a draft in view: moving
      // it to another tier must not hide its Save and Reset buttons.
      const tier = featureTier(row.active, row.plans);
      const inFilter =
        tierFilter === 'all' ||
        tier === tierFilter ||
        (tierFilter === 'off' && tier === 'none') ||
        row.key in drafts;
      if (!inFilter) return false;
      if (enforcementFilter !== 'all' && row.enforcement !== enforcementFilter) return false;
      if (moduleFilter !== 'all' && row.module !== moduleFilter) return false;
      if (!q) return true;
      return [row.key, row.display_name, row.description, row.surface ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [drafts, enforcementFilter, moduleFilter, query, rows, tierFilter]);

  const groups = useMemo(() => {
    const modules = snapshot?.modules ?? [];
    const known = new Set(modules.map((m) => m.id));
    const ordered = [...modules, { id: 'other', label: 'Other' }].filter(
      (m, i, all) => all.findIndex((x) => x.id === m.id) === i,
    );
    return ordered
      .map((module) => ({
        module,
        rows: visible.filter((row) =>
          module.id === 'other'
            ? !known.has(row.module) || row.module === 'other'
            : row.module === module.id,
        ),
      }))
      .filter((group) => group.rows.length > 0);
  }, [snapshot, visible]);

  const pendingRow = rows.find((row) => row.key === pendingKey);
  const pendingUpdate = pendingRow ? diffRow(pendingRow, draftFor(pendingRow)) : null;

  const closeConfirm = () => {
    if (savingKey) return;
    setPendingKey('');
    setSaveError('');
    setReason('');
  };

  const save = async () => {
    if (!pendingRow || !pendingUpdate) return;
    const trimmed = reason.trim();
    if (!trimmed) {
      setSaveError('Add a reason — it is recorded in the audit log.');
      return;
    }
    const key = pendingRow.key;
    setSavingKey(key);
    setSaveError('');
    const res = await updatePlanFeature(key, { ...pendingUpdate, reason: trimmed }).finally(() =>
      setSavingKey(''),
    );
    if (!res.ok) {
      setSaveError(res.error || 'Update failed — nothing changed.');
      toast(res.error || `Could not update ${pendingRow.display_name || key}.`, 'bad');
      return;
    }
    toast(`${pendingRow.display_name || key} updated.`, 'good');
    setReason('');
    setPendingKey('');
    setDrafts(({ [key]: _saved, ...rest }) => rest);
    onSaved?.();
    await load();
  };

  if (loading && !snapshot) return <LoadingLine>Loading Pro features…</LoadingLine>;
  if (!snapshot) return <ErrorRetry message={error} onRetry={() => void load()} />;

  const filters: { id: TierFilter; label: string; count?: number }[] = [
    { id: 'all', label: 'All', count: rows.length },
    { id: 'free', label: 'Free', count: counts.free },
    { id: 'pro', label: 'Paid only', count: counts.pro },
    { id: 'off', label: 'Off or no plan', count: counts.off + counts.none },
  ];

  return (
    <section className="space-y-2" aria-label="Pro features">
      <div className="flex flex-wrap items-center justify-end gap-1">
        <InfoButton
          label="About Pro features"
          align="end"
          icon={CrownIcon}
          info={{
            title: 'Pro features',
            summary:
              'Which plan includes each feature: a row per feature entitlement, a switch per plan and add-on offer, grouped by product area.',
            points: [
              'Flip the switches on a row, then Save with a reason — one audited request per feature.',
              'A change reaches every account on that plan on its next request, and the pricing page follows.',
              'Each row says where the decision is enforced (API, app, both, or label only) and which Usage limits meters cap it.',
            ],
            note: 'How much of a feature a plan gets per period lives in Usage limits; which problems are Pro lives in Content access. A paid plan cannot lose a feature Free keeps, and learn stays on Free.',
          }}
        />
        <button
          tabIndex={0}
          type="button"
          className={btnCls}
          aria-label="Export Pro features CSV"
          disabled={exporting || visible.length === 0}
          onClick={() => {
            setExporting(true);
            void downloadAuditedCsv(
              'billing_plan_features',
              'plan-features-matrix.csv',
              ['Key', 'Display Name', 'Module', 'Enforcement', 'Active', 'Free', 'Pro'],
              visible.map((row) => [
                row.key,
                row.display_name || row.key,
                row.module,
                row.enforcement,
                row.active ? 'active' : 'off',
                Boolean(row.plans.free),
                Boolean(row.plans.pro),
              ]),
              {
                tier: tierFilter,
                enforcement: enforcementFilter === 'all' ? '' : enforcementFilter,
                q: query,
              },
            )
              .then(() => toast('Plan features matrix exported.', 'good'))
              .catch((err) => toast(err instanceof Error ? err.message : 'Export failed.', 'bad'))
              .finally(() => setExporting(false));
          }}
        >
          <DownloadIcon className="h-3.5 w-3.5" /> Export CSV
        </button>
        <button
          tabIndex={loading ? -1 : 0}
          type="button"
          className={btnCls}
          aria-label="Refresh Pro features"
          disabled={loading}
          onClick={() => void load()}
        >
          <RefreshCwIcon className={cn('h-3.5 w-3.5', loading && 'animate-spin')} /> Refresh
        </button>
      </div>

      <StatGrid>
        <StatCard
          label="Features"
          value={rows.length.toLocaleString()}
          sub="feature entitlements in the matrix"
          icon={SparklesIcon}
          tone="accent"
          bars={[counts.free, counts.pro, counts.off + counts.none]}
          info={{
            summary:
              'Every flag entitlement the catalog defines. The bars split it into Free, paid-only and off-or-unassigned.',
          }}
        />
        <StatCard
          label="On Free"
          value={counts.free.toLocaleString()}
          sub="every signed-in account gets these"
          icon={GiftIcon}
          tone="good"
          ring={{ value: counts.free, max: rows.length || 1, label: 'Share of features on Free' }}
          info={{
            summary:
              'Features the Free plan includes, so every plan has them — a paid plan may not drop one Free keeps.',
          }}
        />
        <StatCard
          label="Paid plans only"
          value={counts.pro.toLocaleString()}
          sub="what upgrading unlocks"
          icon={CrownIcon}
          tone="info"
          ring={{ value: counts.pro, max: rows.length || 1, label: 'Share of features paid-only' }}
          info={{
            summary:
              'Features at least one paid plan or add-on includes and Free does not: the Pro packaging.',
          }}
        />
        <StatCard
          label="Off or unassigned"
          value={(counts.off + counts.none).toLocaleString()}
          sub={`${counts.off} switched off · ${counts.none} on no plan`}
          icon={BanIcon}
          tone="neutral"
          info={{
            summary:
              'Features switched off (nobody gets them) or granted by no plan at all. A feature on no plan reaches only manual grants and purchases.',
          }}
        />
      </StatGrid>

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[12rem] flex-1">
          <SearchIcon
            className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3"
            aria-hidden
          />
          <input
            className={cn(inputCls, 'w-full py-1 pl-7 text-xs')}
            type="search"
            aria-label="Search features"
            placeholder="Search features"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          className={cn(inputCls, 'w-auto py-1 text-xs')}
          aria-label="Filter by enforcement"
          value={enforcementFilter}
          onChange={(e) => setEnforcementFilter(e.target.value as 'all' | FeatureEnforcement)}
        >
          <option value="all">All enforcement</option>
          <option value="api+app">API + app</option>
          <option value="api">API only</option>
          <option value="app">App only</option>
          <option value="none">Label only</option>
        </select>
        <select
          className={cn(inputCls, 'w-auto py-1 text-xs')}
          aria-label="Filter by module"
          value={moduleFilter}
          onChange={(e) => setModuleFilter(e.target.value)}
        >
          <option value="all">All modules</option>
          {(snapshot.modules ?? []).map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
        <div
          className="flex items-center rounded-lg border border-edge p-0.5"
          role="group"
          aria-label="Filter by plan"
        >
          {filters.map((f) => (
            <button
              tabIndex={0}
              key={f.id}
              type="button"
              aria-pressed={tierFilter === f.id}
              className={cn(
                'rounded-md px-2 py-1 text-[11px] font-medium transition',
                tierFilter === f.id
                  ? 'bg-[color:color-mix(in_srgb,var(--accent)_14%,transparent)] text-ink'
                  : 'text-ink3 hover:text-ink',
              )}
              onClick={() => setTierFilter(f.id)}
            >
              {f.label}
              {f.count !== undefined ? (
                <span className="ml-1 tabular-nums text-ink3">{f.count}</span>
              ) : null}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p role="alert" className="text-xs text-bad">
          {error}
        </p>
      ) : null}
      {rows.length === 0 ? (
        <p className="text-xs text-ink3">No feature entitlements are defined in this catalog.</p>
      ) : null}
      {rows.length > 0 && groups.length === 0 ? (
        <p className="text-xs text-ink3">No feature matches this filter.</p>
      ) : null}

      {groups.map(({ module, rows: groupRows }) => (
        <div key={module.id} className="space-y-1.5">
          <h3 className="text-[10px] font-semibold uppercase tracking-wide text-ink3">
            {module.label}
          </h3>
          <ul className="space-y-1.5">
            {groupRows.map((row) => (
              <FeatureRow
                key={row.key}
                row={row}
                snapshot={snapshot}
                draft={draftFor(row)}
                canManage={canManage}
                busy={savingKey === row.key}
                onDraft={(draft) => setDraft(row, draft)}
                onSave={() => setPendingKey(row.key)}
              />
            ))}
          </ul>
        </div>
      ))}

      <Dialog
        open={pendingRow != null}
        onClose={closeConfirm}
        title={`Update ${pendingRow?.display_name || pendingRow?.key || 'feature'}?`}
        description="Applies to every account on these plans from their next request. Saved data is kept when a feature is withdrawn."
        footer={
          <>
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              disabled={Boolean(savingKey)}
              onClick={closeConfirm}
            >
              Cancel
            </button>
            <button
              tabIndex={0}
              type="button"
              className={primaryBtnCls}
              disabled={Boolean(savingKey) || !reason.trim()}
              onClick={() => void save()}
            >
              {savingKey ? <Loader2Icon className="h-3.5 w-3.5 animate-spin" /> : null} Save feature
            </button>
          </>
        }
      >
        {pendingRow && pendingUpdate ? (
          <div className="space-y-2 text-xs">
            <ul className="list-disc space-y-0.5 pl-4 text-ink2">
              {summarize(pendingRow, pendingUpdate, snapshot).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <textarea
              className={cn(inputCls, 'min-h-[3.5rem] w-full')}
              aria-label="Reason for the audit log"
              placeholder="Reason (required, recorded in the audit log)"
              value={reason}
              maxLength={REASON_MAX}
              onChange={(e) => setReason(e.target.value)}
            />
            {saveError ? (
              <p role="alert" className="text-bad">
                {saveError}
              </p>
            ) : null}
          </div>
        ) : null}
      </Dialog>
    </section>
  );
}
