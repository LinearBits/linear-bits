/**
 * Usage limits — every metered allowance as one matrix: a card per meter, a
 * cell per plan (and per add-on offer that stacks on top), plus the reset
 * period and the on/off switch.
 *
 * It edits the same rows the raw Entitlements and Grant rules editors do, but
 * a whole meter saves in one request and one audit entry, so "Free 5 a day,
 * Pro unlimited" can never be left half-applied. Changes reach learners on the
 * engine's next catalog refresh (immediately on this API instance).
 *
 * Switching a meter off does not open the surface: it falls back to the plan
 * gate it had before the meter existed (runs → Pro only, packs → free).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DownloadIcon,
  GaugeIcon,
  InfinityIcon,
  Loader2Icon,
  PowerOffIcon,
  RefreshCwIcon,
  SearchIcon,
  ShieldCheckIcon,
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
  describeCell,
  fetchUsageLimits,
  updateUsageLimit,
  type UsageLimitRow,
  type UsageLimitsSnapshot,
} from './usageLimitsApi';
import {
  cellRank,
  diffRow,
  isEmptyUpdate,
  NONE,
  REASON_MAX,
  summarize,
  viewOf,
  type RowDraft,
  type TouchedCells,
} from './usageLimitsHelpers';
import { UsageLimitCard } from './UsageLimitCard';

export function UsageLimitsPanel({ onSaved }: { onSaved?: () => void } = {}) {
  const { toast } = useToast();
  const canManage = useAdminModulePermission('billing-catalog', 'manage');
  const [snapshot, setSnapshot] = useState<UsageLimitsSnapshot | null>(null);
  const [drafts, setDrafts] = useState<Record<string, TouchedCells>>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState('');
  const [pendingKey, setPendingKey] = useState('');
  const [reason, setReason] = useState('');
  const [saveError, setSaveError] = useState('');
  const [query, setQuery] = useState('');
  const [serviceFilter, setServiceFilter] = useState('all');
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetchUsageLimits();
    setLoading(false);
    if (!res.ok) {
      setError(res.error || 'Usage limits unavailable.');
      return;
    }
    setError('');
    setSnapshot(res.data);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = useMemo(() => snapshot?.limits ?? [], [snapshot]);
  const serviceIds = useMemo(
    () => Array.from(new Set(rows.map((r) => r.service_id).filter(Boolean))).sort(),
    [rows],
  );
  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (serviceFilter !== 'all' && row.service_id !== serviceFilter) return false;
      if (!q) return true;
      return [row.key, row.display_name, row.service_id, row.surface ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [query, rows, serviceFilter]);
  const draftFor = (row: UsageLimitRow) => viewOf(row, drafts[row.key]);
  const setDraft = (row: UsageLimitRow, view: RowDraft) =>
    setDrafts(({ [row.key]: _previous, ...rest }) => {
      const touched = diffRow(row, view);
      return isEmptyUpdate(touched) ? rest : { ...rest, [row.key]: touched };
    });
  const anyDirty = rows.some((row) => !isEmptyUpdate(diffRow(row, draftFor(row))));
  useUnsavedChangesWarning(anyDirty);

  const pendingRow = rows.find((row) => row.key === pendingKey);
  const pendingUpdate = pendingRow ? diffRow(pendingRow, draftFor(pendingRow)) : null;

  const closeConfirm = () => {
    if (savingKey) return;
    setPendingKey('');
    setSaveError('');
    // The reason belongs to the change it was typed for; kept, it was filed in
    // the audit log against whichever limit was confirmed next.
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
    const body = { ...pendingUpdate, reason: trimmed };
    const res = await updateUsageLimit(key, body).finally(() => setSavingKey(''));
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

  if (loading && !snapshot) return <LoadingLine>Loading usage limits…</LoadingLine>;
  if (!snapshot) return <ErrorRetry message={error} onRetry={() => void load()} />;

  const learnRows = filteredRows.filter((row) => row.enforced);
  const otherRows = filteredRows.filter((row) => !row.enforced);
  const offCount = rows.filter((row) => !row.active).length;
  const unlimitedCount = rows.filter((row) =>
    Object.values(row.plans).some((cell) => cell.mode === 'unlimited'),
  ).length;
  const freeProGapCount = rows.filter(
    (row) => cellRank(row.plans.pro ?? NONE) > cellRank(row.plans.free ?? NONE),
  ).length;

  return (
    <section className="space-y-2" aria-label="Usage limits">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[12rem] flex-1">
          <SearchIcon
            className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3"
            aria-hidden
          />
          <input
            className={cn(inputCls, 'w-full py-1 pl-7 text-xs')}
            type="search"
            aria-label="Search usage limits"
            placeholder="Search meters"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          className={cn(inputCls, 'w-auto py-1 text-xs')}
          aria-label="Filter by service"
          value={serviceFilter}
          onChange={(e) => setServiceFilter(e.target.value)}
        >
          <option value="all">All services</option>
          {serviceIds.map((svc) => (
            <option key={svc} value={svc}>
              {svc}
            </option>
          ))}
        </select>
        <span className="text-[11px] text-ink3">
          {freeProGapCount} meter{freeProGapCount === 1 ? '' : 's'} differentiated Free vs Pro
        </span>
        <span className="flex-1" />
        <InfoButton
          label="About Usage limits"
          align="end"
          icon={GaugeIcon}
          info={{
            title: 'Usage limits',
            summary:
              "Each plan's allowance per meter and period — runs, debug traces, packs, assessments, boards, board guests, booking links, the AI coach, certificate claims.",
            points: [
              'Set a number, Unlimited, or no allowance per plan; add-on offers stack on top of the plan.',
              'Change the reset period, or switch a meter Off: Off falls back to the plan gate (no meter).',
              'Save asks for a reason and writes one audited change per meter; it applies on the next request.',
            ],
            note: 'Rows under Other services are meters nothing in this app reads — editing them changes the catalog only.',
          }}
        />
        <button
          tabIndex={0}
          type="button"
          className={btnCls}
          aria-label="Export usage limits CSV"
          disabled={exporting || filteredRows.length === 0}
          onClick={() => {
            setExporting(true);
            void downloadAuditedCsv(
              'billing_usage_limits',
              'usage-limits-matrix.csv',
              ['Key', 'Display Name', 'Service', 'Enforced', 'Period', 'Active', 'Free', 'Pro'],
              filteredRows.map((row) => [
                row.key,
                row.display_name || row.key,
                row.service_id,
                row.enforced ? 'yes' : 'no',
                row.period,
                row.active ? 'active' : 'off',
                describeCell(row.plans.free ?? NONE, row.period),
                describeCell(row.plans.pro ?? NONE, row.period),
              ]),
              { service: serviceFilter === 'all' ? '' : serviceFilter, q: query },
            )
              .then(() => toast('Usage limits exported.', 'good'))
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
          aria-label="Refresh usage limits"
          disabled={loading}
          onClick={() => void load()}
        >
          <RefreshCwIcon className={cn('h-3.5 w-3.5', loading && 'animate-spin')} /> Refresh
        </button>
      </div>
      {rows.length > 0 ? (
        <StatGrid>
          <StatCard
            label="Meters"
            value={rows.length.toLocaleString()}
            sub="metered entitlements in the catalog"
            icon={GaugeIcon}
            tone="accent"
            info={{
              summary:
                'Every meter entitlement: an allowance per plan that resets each period (or a standing count that never resets).',
            }}
          />
          <StatCard
            label="Enforced here"
            value={learnRows.length.toLocaleString()}
            sub={`${otherRows.length} read by other services`}
            icon={ShieldCheckIcon}
            tone="good"
            ring={{
              value: learnRows.length,
              max: rows.length,
              label: 'Share of meters this app enforces',
            }}
            info={{
              summary:
                'Meters this app reads before letting an action through. The rest belong to other services and only change the catalog here.',
            }}
          />
          <StatCard
            label="Unlimited somewhere"
            value={unlimitedCount.toLocaleString()}
            sub="at least one plan has no cap"
            icon={InfinityIcon}
            tone="info"
            info={{
              summary:
                'Meters where at least one plan gets an unlimited allowance (a grant rule with no amount).',
            }}
          />
          <StatCard
            label="Switched off"
            value={offCount.toLocaleString()}
            sub={offCount ? 'their surfaces fall back to the plan gate' : 'every meter is live'}
            icon={PowerOffIcon}
            tone={offCount ? 'warn' : 'neutral'}
            info={{
              summary:
                'Meters turned off: nothing is counted, and the surface falls back to its plan gate.',
            }}
          />
        </StatGrid>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-bad">
          {error}
        </p>
      ) : null}
      {rows.length === 0 ? (
        <p className="text-xs text-ink3">No metered entitlements are defined in this catalog.</p>
      ) : null}
      {[
        { title: 'Enforced in this app', list: learnRows },
        { title: 'Other services', list: otherRows },
      ].map((group) =>
        group.list.length ? (
          <div key={group.title} className="space-y-1.5">
            <h3 className="text-[10px] font-semibold uppercase tracking-wide text-ink3">
              {group.title}
            </h3>
            <ul className="space-y-1.5">
              {group.list.map((row) => (
                <UsageLimitCard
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
        ) : null,
      )}
      <Dialog
        open={pendingRow != null}
        onClose={closeConfirm}
        title={`Update ${pendingRow?.display_name || pendingRow?.key || 'limit'}?`}
        description="Applies to every account on these plans from their next use. Lowering a limit mid-period keeps what members already claimed."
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
              {savingKey ? <Loader2Icon className="h-3.5 w-3.5 animate-spin" /> : null} Save limit
            </button>
          </>
        }
      >
        {pendingRow && pendingUpdate ? (
          <div className="space-y-2 text-xs">
            <ul className="space-y-0.5 text-ink2">
              {summarize(pendingRow, pendingUpdate, snapshot).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <input
              className={cn(inputCls, 'w-full')}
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
