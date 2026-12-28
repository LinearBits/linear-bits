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
import { cn } from '@linearbits/shared/ui/cn';
import {
  featureTier,
  fetchPlanFeatures,
  updatePlanFeature,
  type FeatureEnforcement,
  type FeatureTier,
  type PlanFeatureRow,
  type PlanFeaturesSnapshot,
} from './planFeaturesApi';
import {
  diffRow,
  isEmptyUpdate,
  REASON_MAX,
  summarize,
  touchedCells,
  viewOf,
  type RowDraft,
  type TierFilter,
  type TouchedCells,
} from './planFeaturesHelpers';
import { FeatureRow } from './PlanFeatureRow';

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
