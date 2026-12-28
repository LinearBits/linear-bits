/**
 * `billing.services` — the product groupings entitlements hang off.
 *
 * Nothing enforces a service; it is the label the rest of the catalog is read
 * through, which is why this panel is first in the Catalog preset.
 */
import { useState } from 'react';
import { LayersIcon, PlusIcon } from 'lucide-react';
import { upsertAdminBillingService } from '@linearbits/shared/billing/adminApi';
import { type BillingService } from '@linearbits/shared/billing/types';
import { btnCls, Field, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import { CatalogList, Panel } from './billingCatalogEditorUi';
import { emptyService, sameDraft, upsertCatalogRow } from './billingCatalogDrafts';
import { useCatalogSection, type BillingCatalogModel } from './useBillingCatalogModel';

export function ServicesPanel({ model }: { model: BillingCatalogModel }) {
  const { busy, patchCatalog, requestDraftSwitch, run, services, setFocusedKind } = model;
  const [draft, setDraft] = useState<Partial<BillingService>>(emptyService);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // The baseline is assembled exactly the way the draft is seeded, so an
  // untouched draft compares equal to the row it came from.
  const dirty = !sameDraft(draft, services.find((row) => row.id === selectedId) ?? emptyService());
  const valid = Boolean(draft.id?.trim() && draft.name?.trim());

  const save = async () => {
    const next = { ...draft };
    const res = await run(
      () => upsertAdminBillingService(next),
      'Service saved.',
      'Could not save service.',
    );
    if (!res.ok) return;
    const saved =
      res.catalog?.services?.find((row) => row.id === next.id) ?? (next as BillingService);
    patchCatalog((current) => ({
      ...current,
      services: upsertCatalogRow(current.services, saved, (row) => row.id === saved.id),
    }));
    setSelectedId(saved.id);
    setDraft({ ...saved });
  };

  useCatalogSection(model, 'services', { dirty, valid, save: () => void save() });

  return (
    <Panel title="Services" dirty={dirty} onFocus={() => setFocusedKind('services')}>
      <CatalogList
        label="Services"
        icon={LayersIcon}
        rows={services}
        selectedKey={selectedId}
        getKey={(row) => row.id}
        getLabel={(row) => row.name || row.id}
        getMeta={(row) => `${row.id} · sort ${row.sort_order}${row.active ? '' : ' · off'}`}
        onSelect={(row) => {
          requestDraftSwitch('services', dirty, () => {
            setDraft({ ...row });
            setSelectedId(row.id);
          });
        }}
      />
      <button
        tabIndex={busy ? -1 : 0}
        type="button"
        className={btnCls}
        disabled={busy}
        onClick={() => {
          requestDraftSwitch('services', dirty, () => {
            setDraft(emptyService());
            setSelectedId(null);
          });
        }}
      >
        <PlusIcon className="h-3.5 w-3.5" /> New service
      </button>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-2">
        <Field label="ID">
          <input
            className={inputCls}
            value={draft.id ?? ''}
            onChange={(e) => {
              const id = e.target.value;
              const existing = services.find((row) => row.id === id);
              if (existing) {
                requestDraftSwitch('services', dirty, () => {
                  setDraft({ ...existing });
                  setSelectedId(existing.id);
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
        <Field label="Sort order">
          <input
            className={inputCls}
            type="number"
            step={1}
            value={draft.sort_order ?? 0}
            onChange={(e) =>
              setDraft((draft) => ({ ...draft, sort_order: Number(e.target.value) }))
            }
          />
        </Field>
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
          onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
        />
      </Field>
      <button
        tabIndex={busy || !valid ? -1 : 0}
        type="button"
        className={primaryBtnCls}
        disabled={busy || !valid}
        onClick={() => void save()}
      >
        Save service
      </button>
    </Panel>
  );
}
