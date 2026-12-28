/**
 * `billing.offers` — the one-off purchases and add-ons beside the plans.
 *
 * An offer with no Stripe price id cannot be sold, so Active is refused while
 * the field is empty rather than saved and rejected: the handler answers a
 * missing price with an untargeted 500, which reads as a broken server.
 */
import { useState } from 'react';
import { PlusIcon, TagsIcon } from 'lucide-react';
import { upsertAdminBillingOffer } from '@linearbits/shared/billing/adminApi';
import { type BillingOffer } from '@linearbits/shared/billing/types';
import { btnCls, Field, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import { CatalogList, Panel, money } from './billingCatalogEditorUi';
import {
  centsFromInput,
  centsInputValue,
  emptyOffer,
  priceCentsError,
  sameDraft,
  upsertCatalogRow,
} from './billingCatalogDrafts';
import { useCatalogSection, type BillingCatalogModel } from './useBillingCatalogModel';

export function OffersPanel({ model }: { model: BillingCatalogModel }) {
  const { busy, offers, patchCatalog, requestDraftSwitch, run, setFocusedKind } = model;
  const [draft, setDraft] = useState<Partial<BillingOffer>>(emptyOffer);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const offerRow = offers.find((row) => row.id === selectedId);
  const dirty = !sameDraft(draft, offerRow ? { ...emptyOffer(), ...offerRow } : emptyOffer());
  const offerCannotActivate = Boolean(draft.active && !String(draft.stripe_price_id ?? '').trim());
  const priceError = priceCentsError(draft.price_cents);
  const valid = Boolean(
    draft.id?.trim() &&
    draft.title?.trim() &&
    !priceError &&
    Number.isInteger(draft.max_quantity) &&
    Number(draft.max_quantity) >= 1 &&
    !offerCannotActivate,
  );

  const save = async () => {
    const next = { ...draft };
    const res = await run(
      () => upsertAdminBillingOffer(next.id!, next),
      'Offer saved.',
      'Could not save offer.',
    );
    if (!res.ok) return;
    const saved = res.catalog?.offers?.find((row) => row.id === next.id) ?? (next as BillingOffer);
    patchCatalog((current) => ({
      ...current,
      offers: upsertCatalogRow(current.offers, saved, (row) => row.id === saved.id),
    }));
    setSelectedId(saved.id);
    setDraft({ ...emptyOffer(), ...saved });
  };

  useCatalogSection(model, 'offers', { dirty, valid, save: () => void save() });

  return (
    <Panel title="Offers" dirty={dirty} onFocus={() => setFocusedKind('offers')}>
      <CatalogList
        label="Offers"
        icon={TagsIcon}
        rows={offers}
        selectedKey={selectedId}
        getKey={(row) => row.id}
        getLabel={(row) => row.title || row.id}
        getMeta={(row) =>
          `${row.id} · ${row.kind} · ${money(row.price_cents, row.currency)}${
            row.visible === false ? ' · hidden' : ''
          }${row.active === false ? ' · off' : ''}`
        }
        onSelect={(row) => {
          requestDraftSwitch('offers', dirty, () => {
            setDraft({ ...emptyOffer(), ...row });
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
          requestDraftSwitch('offers', dirty, () => {
            setDraft(emptyOffer());
            setSelectedId(null);
          });
        }}
      >
        <PlusIcon className="h-3.5 w-3.5" /> New offer
      </button>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-2">
        <Field label="ID">
          <input
            className={inputCls}
            value={draft.id ?? ''}
            onChange={(e) => {
              const id = e.target.value;
              const existing = offers.find((row) => row.id === id);
              if (existing) {
                requestDraftSwitch('offers', dirty, () => {
                  setDraft({ ...emptyOffer(), ...existing });
                  setSelectedId(id);
                });
              } else {
                setDraft((draft) => ({ ...draft, id }));
                setSelectedId(null);
              }
            }}
          />
        </Field>
        <Field label="Kind">
          <select
            className={inputCls}
            value={draft.kind ?? 'pack_one_time'}
            onChange={(e) =>
              setDraft((d) => ({ ...d, kind: e.target.value as BillingOffer['kind'] }))
            }
          >
            <option value="addon_recurring">addon_recurring</option>
            <option value="pack_one_time">pack_one_time</option>
            <option value="product_one_time">product_one_time</option>
          </select>
        </Field>
        <Field label="Title">
          <input
            className={inputCls}
            value={draft.title ?? ''}
            onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
          />
        </Field>
        <Field label="Price (cents)" required {...(priceError ? { error: priceError } : {})}>
          <input
            className={inputCls}
            type="number"
            min={0}
            step={1}
            value={centsInputValue(draft.price_cents)}
            onChange={(e) =>
              setDraft((d) => ({ ...d, price_cents: centsFromInput(e.target.value) }))
            }
          />
        </Field>
        <Field label="Currency">
          <input
            className={inputCls}
            value={draft.currency ?? ''}
            onChange={(e) => setDraft((draft) => ({ ...draft, currency: e.target.value }))}
          />
        </Field>
        <Field
          label="Stripe price ID"
          {...(offerCannotActivate
            ? { hint: 'Active needs a Stripe price id — the save will be rejected.' }
            : {})}
        >
          <input
            className={inputCls}
            value={draft.stripe_price_id ?? ''}
            onChange={(e) => setDraft((draft) => ({ ...draft, stripe_price_id: e.target.value }))}
          />
        </Field>
        <Field label="Reference type">
          <input
            className={inputCls}
            value={draft.ref_type ?? ''}
            onChange={(e) => setDraft((draft) => ({ ...draft, ref_type: e.target.value }))}
          />
        </Field>
        <Field label="Reference ID">
          <input
            className={inputCls}
            value={draft.ref_id ?? ''}
            onChange={(e) => setDraft((draft) => ({ ...draft, ref_id: e.target.value }))}
          />
        </Field>
        <Field label="Max quantity">
          <input
            className={inputCls}
            type="number"
            min={1}
            step={1}
            value={draft.max_quantity ?? 1}
            onChange={(e) =>
              setDraft((draft) => ({ ...draft, max_quantity: Number(e.target.value) }))
            }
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
        Save offer
      </button>
    </Panel>
  );
}
