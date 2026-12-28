/**
 * `billing.entitlements` — what a plan or an offer actually grants.
 *
 * A `flag` entitlement is a capability the app checks; a `meter` is a balance it
 * spends. The reset period and the rollover cap only mean anything for a meter,
 * and the cap is only shown once rollover is on — an uncapped rollover is the
 * default, and a `0` in a visible box reads as "no rollover at all".
 */
import { useState } from 'react';
import { PlusIcon, SparklesIcon } from 'lucide-react';
import { upsertAdminBillingEntitlement } from '@linearbits/shared/billing/adminApi';
import { type EntitlementDef } from '@linearbits/shared/billing/types';
import { btnCls, Field, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import { CatalogList, CatalogSelect, Panel } from './billingCatalogEditorUi';
import { emptyEntitlement, sameDraft, upsertCatalogRow } from './billingCatalogDrafts';
import { useCatalogSection, type BillingCatalogModel } from './useBillingCatalogModel';

export function EntitlementsPanel({ model }: { model: BillingCatalogModel }) {
  const {
    busy,
    entitlements,
    patchCatalog,
    requestDraftSwitch,
    run,
    serviceOptions,
    setFocusedKind,
  } = model;
  const [draft, setDraft] = useState<Partial<EntitlementDef>>(emptyEntitlement);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const dirty = !sameDraft(
    draft,
    entitlements.find((row) => row.key === selectedKey) ?? emptyEntitlement(),
  );
  const valid = Boolean(draft.key?.trim() && draft.service_id?.trim());

  const save = async () => {
    const next = { ...draft };
    const res = await run(
      () => upsertAdminBillingEntitlement(next.key!, next),
      'Entitlement saved.',
      'Could not save entitlement.',
    );
    if (!res.ok) return;
    const saved =
      res.catalog?.entitlements?.find((row) => row.key === next.key) ?? (next as EntitlementDef);
    patchCatalog((current) => ({
      ...current,
      entitlements: upsertCatalogRow(current.entitlements, saved, (row) => row.key === saved.key),
    }));
    setSelectedKey(saved.key);
    setDraft({ ...saved });
  };

  useCatalogSection(model, 'entitlements', { dirty, valid, save: () => void save() });

  return (
    <Panel title="Entitlements" dirty={dirty} onFocus={() => setFocusedKind('entitlements')}>
      <CatalogList
        label="Entitlements"
        icon={SparklesIcon}
        rows={entitlements}
        selectedKey={selectedKey}
        getKey={(row) => row.key}
        getLabel={(row) => row.display_name || row.key}
        getMeta={(row) =>
          `${row.key} · ${row.kind}${row.unit ? ` (${row.unit})` : ''}${row.active ? '' : ' · off'}`
        }
        onSelect={(row) => {
          requestDraftSwitch('entitlements', dirty, () => {
            setDraft({ ...row });
            setSelectedKey(row.key);
          });
        }}
      />
      <button
        tabIndex={busy ? -1 : 0}
        type="button"
        className={btnCls}
        disabled={busy}
        onClick={() => {
          requestDraftSwitch('entitlements', dirty, () => {
            setDraft(emptyEntitlement());
            setSelectedKey(null);
          });
        }}
      >
        <PlusIcon className="h-3.5 w-3.5" /> New entitlement
      </button>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-2">
        <Field label="Key">
          <input
            className={inputCls}
            value={draft.key ?? ''}
            onChange={(e) => {
              const key = e.target.value;
              const existing = entitlements.find((row) => row.key === key);
              if (existing) {
                requestDraftSwitch('entitlements', dirty, () => {
                  setDraft({ ...existing });
                  setSelectedKey(existing.key);
                });
              } else {
                setDraft((draft) => ({ ...draft, key }));
                setSelectedKey(null);
              }
            }}
          />
        </Field>
        <Field label="Service ID">
          <CatalogSelect
            value={draft.service_id ?? ''}
            options={serviceOptions}
            blankLabel="—"
            onChange={(service_id) => setDraft((d) => ({ ...d, service_id }))}
          />
        </Field>
        <Field label="Kind">
          <select
            className={inputCls}
            value={draft.kind ?? 'flag'}
            onChange={(e) =>
              setDraft((d) => ({
                ...d,
                kind: e.target.value as EntitlementDef['kind'],
              }))
            }
          >
            <option value="flag">flag</option>
            <option value="meter">meter</option>
          </select>
        </Field>
        {draft.kind === 'meter' ? (
          <Field label="Unit">
            <input
              className={inputCls}
              value={draft.unit ?? ''}
              onChange={(e) => setDraft((draft) => ({ ...draft, unit: e.target.value }))}
            />
          </Field>
        ) : null}
        {draft.kind === 'meter' ? (
          <Field label="Reset period">
            <select
              className={inputCls}
              value={draft.reset_period ?? 'never'}
              onChange={(e) =>
                setDraft((draft) => ({
                  ...draft,
                  reset_period: e.target.value as EntitlementDef['reset_period'],
                }))
              }
            >
              <option value="billing_cycle">billing cycle</option>
              <option value="day">day</option>
              <option value="week">week</option>
              <option value="month">month</option>
              <option value="never">never</option>
            </select>
          </Field>
        ) : null}
        <Field label="Display name">
          <input
            className={inputCls}
            value={draft.display_name ?? ''}
            onChange={(e) => setDraft((d) => ({ ...d, display_name: e.target.value }))}
          />
        </Field>
        {draft.kind === 'meter' ? (
          <label className="flex items-center gap-2 text-xs text-ink2">
            <input
              type="checkbox"
              checked={draft.rollover ?? false}
              onChange={(e) => setDraft((draft) => ({ ...draft, rollover: e.target.checked }))}
            />
            Rollover
          </label>
        ) : null}
        {draft.kind === 'meter' && draft.rollover ? (
          <Field label="Rollover cap (periods, 0 = uncapped)">
            <input
              className={inputCls}
              type="number"
              min={0}
              value={draft.rollover_cap_periods ?? 0}
              onChange={(e) =>
                setDraft((draft) => ({
                  ...draft,
                  // An empty box means 0 (uncapped), never NaN: the server
                  // reads an absent value as "leave the cap alone".
                  rollover_cap_periods: Math.max(0, Number(e.target.value) || 0),
                }))
              }
            />
          </Field>
        ) : null}
        <label className="flex items-center gap-2 text-xs text-ink2">
          <input
            type="checkbox"
            checked={draft.active ?? true}
            onChange={(e) => setDraft((draft) => ({ ...draft, active: e.target.checked }))}
          />
          Active
        </label>
      </div>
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
        Save entitlement
      </button>
    </Panel>
  );
}
