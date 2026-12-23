/**
 * `billing.token_prices` — what each metered action costs, and whether it is
 * metered at all.
 *
 * The active switch is the per-action kill switch: an inactive row comes off
 * the meter and that surface returns to its pre-token gating (deactivate
 * `problem_unlock` and problems are free with an account again; deactivate
 * `code_run` and runs stop costing tokens). Rows are seeded by migration, so
 * this panel edits and never creates.
 */
import { useCallback, useEffect, useState } from 'react';
import { CoinsIcon, GaugeIcon, Loader2Icon, PowerOffIcon, RefreshCwIcon } from 'lucide-react';
import { useAdminModulePermission } from '@admin/shell/useAdminPermission';
import {
  btnCls,
  ErrorRetry,
  inputCls,
  LoadingLine,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { InfoButton } from '@admin/shell/InfoPopover';
import { StatCard, StatGrid } from '@admin/shell/StatCard';
import { useToast } from '@admin/shell/ToastProvider';
import { cn } from '@admin/lib/cn';
import { fetchTokenPrices, updateTokenPrice, type TokenPrice } from './tokenEconomyApi';
import { countLabel } from '@/lib/utils/plural';

type PendingToggle = { row: TokenPrice; active: boolean };
type PendingCost = { row: TokenPrice; cost: number };

export function TokenPricesPanel() {
  const { toast } = useToast();
  const canManage = useAdminModulePermission('billing-catalog', 'manage');
  const [rows, setRows] = useState<TokenPrice[] | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [costDrafts, setCostDrafts] = useState<Record<string, string>>({});
  // A set, not one key: saving a second row used to clear the first row's flag
  // when either finished, re-enabling a Save that was still in flight.
  const [savingKeys, setSavingKeys] = useState<ReadonlySet<string>>(() => new Set());
  const [pendingToggle, setPendingToggle] = useState<PendingToggle | null>(null);
  const [pendingCost, setPendingCost] = useState<PendingCost | null>(null);

  const anyCostDirty = Object.entries(costDrafts).some(([key, draft]) => {
    const row = rows?.find((r) => r.action_key === key);
    return row !== undefined && Number(draft) !== row.cost;
  });
  useUnsavedChangesWarning(anyCostDirty);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetchTokenPrices();
    setLoading(false);
    if (!res.ok) {
      setError(res.error || 'Token prices unavailable.');
      return;
    }
    setError('');
    setRows(res.data);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async (row: TokenPrice, patch: { cost?: number; active?: boolean }) => {
    const key = row.action_key;
    setSavingKeys((current) => new Set(current).add(key));
    const res = await updateTokenPrice(key, patch).finally(() =>
      setSavingKeys((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      }),
    );
    if (!res.ok) {
      toast(res.error || `Could not update ${row.display_name}.`, 'bad');
      return false;
    }
    setRows(
      (current) =>
        current?.map((r) => (r.action_key === row.action_key ? { ...r, ...patch } : r)) ?? current,
    );
    if (patch.cost !== undefined) {
      setCostDrafts(({ [row.action_key]: _dropped, ...rest }) => rest);
    }
    toast(
      patch.active === undefined
        ? `${row.display_name} now costs ${countLabel(patch.cost ?? 0, 'token')}.`
        : patch.active
          ? `${row.display_name} is back on the meter.`
          : `${row.display_name} is off the meter.`,
      'good',
    );
    return true;
  };

  if (loading && !rows) return <LoadingLine>Loading token prices…</LoadingLine>;
  if (!rows) return <ErrorRetry message={error} onRetry={() => void load()} />;

  return (
    <section className="space-y-2" aria-label="Token prices">
      <div className="flex flex-wrap items-center justify-end gap-1">
        <InfoButton
          label="About Token prices"
          align="end"
          icon={CoinsIcon}
          info={{
            title: 'Token prices',
            summary:
              'What each metered action costs in Learn tokens, and whether it is metered at all.',
            points: [
              'Edit a cost and Save price — it applies to every learner immediately.',
              'Turn off takes an action off the meter: its surface returns to its pre-token gating (an unlock becomes free with an account again, runs stop costing tokens).',
            ],
            note: 'Rows are seeded by migration, so this panel edits and never creates. Writes need the platform owner.',
          }}
        />
        <button
          tabIndex={loading ? -1 : 0}
          type="button"
          className={btnCls}
          aria-label="Refresh token prices"
          disabled={loading}
          onClick={() => void load()}
        >
          <RefreshCwIcon className={cn('h-3.5 w-3.5', loading && 'animate-spin')} /> Refresh
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-xs text-bad">
          {error}
        </p>
      ) : null}
      {rows.length === 0 ? (
        <p className="text-xs text-ink3">No priced actions are seeded in this database.</p>
      ) : (
        <TokenPriceStats rows={rows} />
      )}
      <ul className="space-y-1.5">
        {rows.map((row) => {
          const draft = costDrafts[row.action_key];
          const draftCost = draft === undefined ? row.cost : Number(draft);
          const costValid = Number.isInteger(draftCost) && draftCost > 0;
          const costDirty = draft !== undefined && draftCost !== row.cost;
          const busy = savingKeys.has(row.action_key);
          return (
            <li
              key={row.action_key}
              className={cn(
                'rounded-lg border px-2.5 py-1.5',
                row.active
                  ? 'border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_35%,transparent)]'
                  : 'border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_5%,transparent)]',
              )}
            >
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-0 flex-[1_1_12rem]">
                  <p className="text-sm font-medium text-ink">
                    {row.display_name || row.action_key}{' '}
                    {row.active ? null : (
                      <span className="ml-1 rounded-full border border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-warn">
                        Off meter
                      </span>
                    )}
                  </p>
                  <p className="break-words text-[10px] text-ink3">
                    <code>{row.action_key}</code> · {row.target_kind}
                    {row.description ? ` · ${row.description}` : ''}
                  </p>
                </div>
                {/* View-only operators read the price; they get no editor controls. */}
                {!canManage ? (
                  <span className="text-[11px] tabular-nums text-ink2">
                    {row.cost} token{row.cost === 1 ? '' : 's'} · {row.active ? 'On' : 'Off'}
                  </span>
                ) : null}
                {canManage ? (
                  <label className="flex items-center gap-1.5 text-[11px] text-ink3">
                    Cost
                    <input
                      className={cn(inputCls, 'w-16')}
                      type="number"
                      min={1}
                      step={1}
                      aria-label={`${row.display_name} cost`}
                      value={draft ?? String(row.cost)}
                      disabled={busy}
                      onChange={(e) =>
                        setCostDrafts((d) => ({ ...d, [row.action_key]: e.target.value }))
                      }
                    />
                  </label>
                ) : null}
                {canManage && costDirty ? (
                  <button
                    tabIndex={busy || !costValid ? -1 : 0}
                    type="button"
                    className={btnCls}
                    disabled={busy || !costValid}
                    title={costValid ? undefined : 'Cost must be a whole number above zero'}
                    onClick={() => setPendingCost({ row, cost: draftCost })}
                  >
                    Save
                  </button>
                ) : null}
                {canManage ? (
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-ink3">
                    <input
                      type="checkbox"
                      role="switch"
                      aria-label={`${row.display_name} metered`}
                      checked={row.active}
                      disabled={busy}
                      onChange={(e) => setPendingToggle({ row, active: e.target.checked })}
                    />
                    {row.active ? 'On' : 'Off'}
                  </label>
                ) : null}
                {busy ? <Loader2Icon className="h-3.5 w-3.5 animate-spin text-ink3" /> : null}
              </div>
            </li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={pendingCost != null}
        onClose={() => setPendingCost(null)}
        title={`Reprice ${pendingCost?.row.display_name ?? 'this action'}?`}
        description={
          pendingCost
            ? `${pendingCost.row.display_name} goes from ${pendingCost.row.cost} to ${countLabel(pendingCost.cost, 'token')} per use. Every learner on a metered plan pays the new price from their next use.`
            : ''
        }
        confirmLabel="Save price"
        onConfirm={async () => {
          if (!pendingCost) return;
          if (!(await save(pendingCost.row, { cost: pendingCost.cost }))) {
            throw new Error('Update failed — nothing changed.');
          }
        }}
      />
      <ConfirmDialog
        open={pendingToggle != null}
        onClose={() => setPendingToggle(null)}
        title={
          pendingToggle?.active
            ? `Put ${pendingToggle.row.display_name} back on the meter?`
            : `Take ${pendingToggle?.row.display_name ?? 'this action'} off the meter?`
        }
        description={
          pendingToggle?.active
            ? `Every learner on a metered plan will be charged ${countLabel(pendingToggle.row.cost, 'token')} per ${pendingToggle.row.display_name.toLowerCase()} again, starting now.`
            : 'Learners stop being charged for this action immediately and the surface returns to its pre-token gating. Nothing already spent is refunded.'
        }
        confirmLabel={pendingToggle?.active ? 'Turn on' : 'Turn off'}
        destructive={pendingToggle?.active === false}
        onConfirm={async () => {
          if (!pendingToggle) return;
          // The dialog closes itself on success and shows a thrown error in place.
          if (!(await save(pendingToggle.row, { active: pendingToggle.active }))) {
            throw new Error('Update failed — nothing changed.');
          }
        }}
      />
    </section>
  );
}

function TokenPriceStats({ rows }: { rows: TokenPrice[] }) {
  const metered = rows.filter((row) => row.active);
  const off = rows.length - metered.length;
  const costs = metered.map((row) => row.cost);
  return (
    <StatGrid className="md:grid-cols-3 xl:grid-cols-3">
      <StatCard
        label="On the meter"
        value={metered.length.toLocaleString()}
        sub={`of ${countLabel(rows.length, 'priced action')}`}
        icon={GaugeIcon}
        tone="good"
        ring={{ value: metered.length, max: rows.length, label: 'Share of actions metered' }}
        info={{ summary: 'Actions that cost tokens right now.' }}
      />
      <StatCard
        label="Cost range"
        value={
          costs.length
            ? `${Math.min(...costs).toLocaleString()}–${Math.max(...costs).toLocaleString()}`
            : '—'
        }
        sub="tokens per metered action"
        icon={CoinsIcon}
        tone="accent"
        bars={costs}
        info={{
          summary: 'The cheapest and dearest metered action; the bars are each metered cost.',
        }}
      />
      <StatCard
        label="Off the meter"
        value={off.toLocaleString()}
        sub={off ? 'back on pre-token gating' : 'every action is metered'}
        icon={PowerOffIcon}
        tone={off ? 'warn' : 'neutral'}
        info={{
          summary:
            'Actions switched off: they cost nothing and their surface uses its pre-token gate.',
        }}
      />
    </StatGrid>
  );
}
