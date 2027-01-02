/**
 * `billing.plans` — plan metadata, and the cycles checkout actually charges.
 *
 * The two halves are deliberately separate saves. Plan metadata is one upsert;
 * each purchasable cycle is a `billing.plan_prices` row of its own, owned by
 * {@link PlanCycleEditor}, because starting or stopping the sale of a cycle is a
 * different act from renaming a plan. `features` is read-only for the same
 * reason: the plan upsert has no such column — the catalog derives the list from
 * `billing.grant_rules` — so an editable control would report a save that never
 * happened.
 */
import { useCallback, useState } from 'react';
import { PackageIcon, PlusIcon } from 'lucide-react';
import {
  deleteAdminBillingPlanPrice,
  upsertAdminBillingPlan,
  upsertAdminBillingPlanPrice,
} from '@linearbits/shared/billing/adminApi';
import { type AdminBillingPlanPrice, type BillingPlan } from '@linearbits/shared/billing/types';
import { consoleChrome } from '@admin/shell/console';
import { InfoButton } from '@admin/shell/InfoPopover';
import { btnCls, Field, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import { CatalogList, Panel, PlanCycleEditor, money } from './billingCatalogEditorUi';
import { CYCLE_LABEL, emptyPlan, sameDraft, upsertCatalogRow } from './billingCatalogDrafts';
import { useCatalogSection, type BillingCatalogModel } from './useBillingCatalogModel';

export function PlansPanel({ model }: { model: BillingCatalogModel }) {
  const { busy, patchCatalog, planPrices, plans, requestDraftSwitch, run, setFocusedKind } = model;
  const [draft, setDraft] = useState<Partial<BillingPlan>>(emptyPlan);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Reported up by the cycle editor, which owns a draft per cycle of its own.
  // A dirty cycle must guard the plan switch too: switching rows unmounts the
  // editor, and the cycle draft goes with it.
  const [cyclesDirty, setCyclesDirty] = useState(false);

  const planRow = plans.find((row) => String(row.id) === selectedId);
  const dirty =
    cyclesDirty || !sameDraft(draft, planRow ? { ...emptyPlan(), ...planRow } : emptyPlan());
  const valid = Boolean(String(draft.id ?? '').trim() && draft.name?.trim());

  const save = async () => {
    // Prices live on the cycle rows; the plan upsert has no column for them.
    const { price_cents: _priceCents, trial_days: _trialDays, prices: _prices, ...next } = draft;
    const id = String(next.id);
    const res = await run(
      () => upsertAdminBillingPlan(id, next),
      'Plan saved.',
      'Could not save plan.',
    );
    if (!res.ok) return;
    const saved =
      res.catalog?.plans?.find((row) => String(row.id) === id) ?? (draft as BillingPlan);
    patchCatalog((current) => ({
      ...current,
      plans: upsertCatalogRow(current.plans, saved, (row) => String(row.id) === String(saved.id)),
    }));
    setSelectedId(id);
    setDraft({ ...emptyPlan(), ...saved });
  };

  const savePlanPrice = useCallback(
    async (row: AdminBillingPlanPrice) => {
      const res = await run(
        () => upsertAdminBillingPlanPrice(row.plan_id, row.interval, row, row.price_book),
        `${CYCLE_LABEL[row.interval]} price saved.`,
        `Could not save the ${row.interval} price.`,
      );
      if (res.ok) {
        patchCatalog((current) => ({
          ...current,
          plan_prices: upsertCatalogRow(
            current.plan_prices,
            row,
            (price) =>
              price.plan_id === row.plan_id &&
              price.interval === row.interval &&
              (price.price_book ?? 'standard') === row.price_book,
          ),
        }));
      }
      return res.ok;
    },
    [patchCatalog, run],
  );

  const removePlanPrice = useCallback(
    async (row: AdminBillingPlanPrice) => {
      const res = await run(
        () => deleteAdminBillingPlanPrice(row.plan_id, row.interval, row.price_book),
        `${CYCLE_LABEL[row.interval]} cycle removed.`,
        `Could not remove the ${row.interval} cycle.`,
      );
      if (res.ok) {
        patchCatalog((current) => ({
          ...current,
          plan_prices: (current.plan_prices ?? []).filter(
            (saved) =>
              saved.plan_id !== row.plan_id ||
              saved.interval !== row.interval ||
              (saved.price_book ?? 'standard') !== row.price_book,
          ),
        }));
      }
      return res.ok;
    },
    [patchCatalog, run],
  );

  useCatalogSection(model, 'plans', { dirty, valid, save: () => void save() });

  return (
    <Panel title="Plans" dirty={dirty} onFocus={() => setFocusedKind('plans')}>
      <CatalogList
        label="Plans"
        icon={PackageIcon}
        rows={plans}
        selectedKey={selectedId}
        getKey={(row) => String(row.id)}
        getLabel={(row) => row.name || String(row.id)}
        getMeta={(row) =>
          `${String(row.id)} · ${money(row.price_cents, row.currency)}/${row.interval}${
            row.visible === false ? ' · hidden' : ''
          }${row.active === false ? ' · off' : ''}`
        }
        onSelect={(row) => {
          requestDraftSwitch('plans', dirty, () => {
            setDraft({ ...emptyPlan(), ...row });
            setSelectedId(String(row.id));
          });
        }}
      />
      <button
        tabIndex={busy ? -1 : 0}
        type="button"
        className={btnCls}
        disabled={busy}
        onClick={() => {
          requestDraftSwitch('plans', dirty, () => {
            setDraft(emptyPlan());
            setSelectedId(null);
          });
        }}
      >
        <PlusIcon className="h-3.5 w-3.5" /> New plan
      </button>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-2">
        {/* This route reads `CatalogAll`, so a deactivated plan IS listed
                and rehydrates like any other row. An id that matches nothing
                is therefore genuinely new — say that, not that a hidden
                record is about to be overwritten. */}
        <Field
          label="ID"
          {...(selectedId == null && String(draft.id ?? '').trim()
            ? {
                hint: 'No plan in the catalog uses this id. Saving creates a new plan.',
              }
            : {})}
        >
          <input
            className={inputCls}
            value={draft.id ?? ''}
            onChange={(e) => {
              const id = e.target.value;
              const existing = plans.find((row) => String(row.id) === id);
              if (existing) {
                requestDraftSwitch('plans', dirty, () => {
                  setDraft({ ...emptyPlan(), ...existing });
                  setSelectedId(id);
                });
              } else {
                setDraft((draft) => ({ ...draft, id }));
                setSelectedId(null);
              }
            }}
          />
        </Field>
        <Field label="Name">
          <input
            className={inputCls}
            value={draft.name ?? ''}
            onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
          />
        </Field>
        <Field label="Currency">
          <input
            className={inputCls}
            value={draft.currency ?? ''}
            onChange={(e) => setDraft((draft) => ({ ...draft, currency: e.target.value }))}
          />
        </Field>
        <Field label="Interval">
          <input
            className={inputCls}
            value={draft.interval ?? ''}
            onChange={(e) => setDraft((draft) => ({ ...draft, interval: e.target.value }))}
          />
        </Field>
        <Field label="Sort order">
          <input
            className={inputCls}
            type="number"
            step={1}
            value={draft.sort_order ?? 0}
            onChange={(e) => setDraft((d) => ({ ...d, sort_order: Number(e.target.value) }))}
          />
        </Field>
        <label className="flex items-center gap-2 text-xs text-ink2">
          <input
            type="checkbox"
            checked={draft.highlight ?? false}
            onChange={(e) => setDraft((draft) => ({ ...draft, highlight: e.target.checked }))}
          />
          Highlight
        </label>
        <label className="flex items-center gap-2 text-xs text-ink2">
          <input
            type="checkbox"
            checked={draft.visible ?? true}
            onChange={(e) => setDraft((draft) => ({ ...draft, visible: e.target.checked }))}
          />
          Visible
        </label>
        <label className="flex items-center gap-2 text-xs text-ink2">
          <input
            type="checkbox"
            checked={draft.active ?? true}
            onChange={(e) => setDraft((draft) => ({ ...draft, active: e.target.checked }))}
          />
          Active
        </label>
      </div>
      {/* Read-only on purpose. The plan upsert has no `features` column —
              the catalog derives this list from billing.grant_rules — so an
              editable control here would report a save that never happened. */}
      <fieldset className="rounded-lg border border-edge p-2">
        <legend className="flex items-center gap-0.5 px-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink3">
          Features · read-only
          <InfoButton
            label="About plan features"
            info={{
              title: 'Plan features',
              summary:
                'The entitlements this plan grants. They are derived from grant rules, not stored on the plan, so the plan save cannot change them.',
              points: [
                <>
                  Add or remove one in the Grant rules panel with source kind{' '}
                  <code className="font-mono">plan</code> and source ID{' '}
                  <code className="font-mono">{String(draft.id ?? '') || '—'}</code>.
                </>,
                'Pro features is the matrix view of the same rules: one switch per plan per feature, with an audited reason.',
              ],
            }}
          />
        </legend>
        <p className="text-[11px] text-ink3">
          From grant rules: <code className="font-mono">plan</code> ·{' '}
          <code className="font-mono">{String(draft.id ?? '') || '—'}</code>
        </p>
        {(draft.features ?? []).length ? (
          <ul className="mt-1.5 flex flex-wrap gap-1">
            {(draft.features ?? []).map((key) => (
              <li
                key={key}
                className="rounded-md border border-edge bg-panel2 px-1.5 py-0.5 font-mono text-[11px] text-ink2"
              >
                {key}
              </li>
            ))}
          </ul>
        ) : (
          <p className={consoleChrome.metaLabel}>No entitlements granted.</p>
        )}
      </fieldset>
      <Field label="Description">
        <textarea
          className={cn(inputCls, 'min-h-[72px]')}
          value={draft.description ?? ''}
          onChange={(e) => setDraft((draft) => ({ ...draft, description: e.target.value }))}
        />
      </Field>
      <button
        tabIndex={busy || !valid ? -1 : 0}
        type="button"
        className={primaryBtnCls}
        disabled={busy || !valid}
        onClick={() => void save()}
      >
        Save plan
      </button>
      {planRow ? (
        <PlanCycleEditor
          planId={String(planRow.id)}
          rows={planPrices.filter((row) => row.plan_id === String(planRow.id))}
          busy={busy}
          onSave={savePlanPrice}
          onRemove={removePlanPrice}
          onDirtyChange={setCyclesDirty}
        />
      ) : String(draft.id ?? '').trim() ? (
        <p className={consoleChrome.metaLabel}>Save the plan before configuring billing cycles.</p>
      ) : null}
    </Panel>
  );
}
