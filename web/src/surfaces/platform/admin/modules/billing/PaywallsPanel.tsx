/**
 * `billing.paywalls` — the content that needs an entitlement or an offer.
 *
 * Keyed by ref type + ref ID, not by the id in the form: saving a changed ref
 * adds a second paywall and leaves this one gating the old content, so the form
 * refuses it the way the grant-rule editor does.
 */
import { useState } from 'react';
import { PlusIcon, ShieldIcon, Trash2Icon } from 'lucide-react';
import { deleteAdminPaywall, upsertAdminPaywall } from '@linearbits/shared/billing/adminApi';
import { type BillingPaywall } from '@linearbits/shared/billing/types';
import { btnCls, dangerCls, Field, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { CatalogList, CatalogSelect, Panel } from './billingCatalogEditorUi';
import { emptyPaywall, sameDraft, upsertCatalogRow } from './billingCatalogDrafts';
import {
  createdRowId,
  useCatalogSection,
  type BillingCatalogModel,
} from './useBillingCatalogModel';

export function PaywallsPanel({ model }: { model: BillingCatalogModel }) {
  const {
    busy,
    entitlementOptions,
    offerOptions,
    patchCatalog,
    paywalls,
    requestDraftSwitch,
    run,
    setFocusedKind,
  } = model;
  const [draft, setDraft] = useState<Partial<BillingPaywall>>(emptyPaywall);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<number | null>(null);

  const selectedPaywall = paywalls.find((row) => row.id === selectedId);
  const dirty = !sameDraft(
    draft,
    selectedPaywall ? { ...emptyPaywall(), ...selectedPaywall } : emptyPaywall(),
  );
  const rekeyed =
    selectedPaywall != null &&
    (selectedPaywall.ref_type !== (draft.ref_type ?? '') ||
      selectedPaywall.ref_id !== (draft.ref_id ?? ''));
  const valid =
    Boolean(
      draft.ref_type?.trim() &&
      draft.ref_id?.trim() &&
      (draft.required_entitlement?.trim() || draft.required_offer_id?.trim()),
    ) && !rekeyed;

  const save = async () => {
    const res = await run(
      () => upsertAdminPaywall(draft),
      'Paywall saved.',
      'Could not save paywall.',
    );
    if (!res.ok) return;
    const id = createdRowId(res.data) ?? selectedId;
    if (id == null) return;
    const saved =
      res.catalog?.paywalls?.find((row) => row.id === id) ?? ({ ...draft, id } as BillingPaywall);
    patchCatalog((current) => ({
      ...current,
      paywalls: upsertCatalogRow(current.paywalls, saved, (row) => row.id === saved.id),
    }));
    setSelectedId(id);
    setDraft(saved);
  };

  useCatalogSection(model, 'paywalls', { dirty, valid, save: () => void save() });

  /** Names the row the delete dialog is about to remove, and what removing it does. */
  const pendingDeleteSummary = (() => {
    if (pendingDelete == null) return '';
    const row = paywalls.find((candidate) => candidate.id === pendingDelete);
    const label = row
      ? `${row.ref_type} ${row.ref_id} · needs ${row.required_entitlement || row.required_offer_id || '—'}`
      : `paywall #${pendingDelete}`;
    return `${label}. The content it gates becomes free for every visitor. This cannot be undone.`;
  })();

  return (
    <>
      <Panel title="Paywalls" dirty={dirty} onFocus={() => setFocusedKind('paywalls')}>
        <CatalogList
          label="Paywalls"
          icon={ShieldIcon}
          rows={paywalls}
          selectedKey={selectedId == null ? null : String(selectedId)}
          getKey={(row) => String(row.id)}
          getLabel={(row) => `${row.ref_type} ${row.ref_id}`}
          getMeta={(row) =>
            `needs ${row.required_entitlement || row.required_offer_id || '—'}${
              row.preview ? ' · preview allowed' : ''
            }`
          }
          onSelect={(row) => {
            requestDraftSwitch('paywalls', dirty, () => {
              setDraft({ ...emptyPaywall(), ...row });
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
            requestDraftSwitch('paywalls', dirty, () => {
              setDraft(emptyPaywall());
              setSelectedId(null);
            });
          }}
        >
          <PlusIcon className="h-3.5 w-3.5" /> New paywall
        </button>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-2">
          <Field label="ID" hint="A paywall is keyed by ref type + ref ID, not by this id.">
            <input className={inputCls} value={draft.id ?? ''} readOnly />
          </Field>
          <Field label="Ref type">
            <CatalogSelect
              value={draft.ref_type ?? ''}
              options={['course', 'topic', 'item', 'problem'].map((value) => ({
                value,
                label: value,
              }))}
              onChange={(ref_type) => setDraft((d) => ({ ...d, ref_type }))}
            />
          </Field>
          <Field label="Ref ID">
            <input
              className={inputCls}
              value={draft.ref_id ?? ''}
              onChange={(e) => setDraft((d) => ({ ...d, ref_id: e.target.value }))}
            />
          </Field>
          {/* Active rows only: a paywall pointing at a deactivated
                  entitlement or offer can never be satisfied. */}
          <Field label="Required entitlement">
            <CatalogSelect
              value={draft.required_entitlement ?? ''}
              options={entitlementOptions}
              blankLabel="—"
              onChange={(required_entitlement) => setDraft((d) => ({ ...d, required_entitlement }))}
            />
          </Field>
          <Field label="Required offer ID">
            <CatalogSelect
              value={draft.required_offer_id ?? ''}
              options={offerOptions}
              blankLabel="None"
              onChange={(required_offer_id) => setDraft((d) => ({ ...d, required_offer_id }))}
            />
          </Field>
          <label className="flex items-center gap-2 text-xs text-ink2">
            <input
              type="checkbox"
              checked={draft.preview ?? false}
              onChange={(e) => setDraft((draft) => ({ ...draft, preview: e.target.checked }))}
            />
            Preview allowed
          </label>
        </div>
        {rekeyed ? (
          <p className="text-xs text-bad">
            Ref type and ref ID are this paywall&apos;s identity, so saving them would add a second
            paywall and leave this one gating the old content. Create it with{' '}
            <span className="text-ink2">New paywall</span>, then delete this one.
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <button
            tabIndex={busy || !valid ? -1 : 0}
            type="button"
            className={primaryBtnCls}
            disabled={busy || !valid}
            onClick={() => void save()}
          >
            Save paywall
          </button>
          <button
            tabIndex={0}
            type="button"
            className={dangerCls}
            disabled={busy || selectedId == null}
            onClick={() => setPendingDelete(selectedId)}
          >
            <Trash2Icon className="h-3.5 w-3.5" /> Delete selected
          </button>
        </div>
      </Panel>
      <ConfirmDialog
        open={pendingDelete != null}
        onClose={() => setPendingDelete(null)}
        title="Delete this paywall?"
        description={pendingDeleteSummary}
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (pendingDelete == null) return;
          const res = await run(
            () => deleteAdminPaywall(pendingDelete),
            'Paywall deleted.',
            'Could not delete paywall.',
          );
          // run() has already toasted the reason; throwing keeps the dialog
          // open instead of closing it as though the row had been deleted.
          if (!res.ok) throw new Error('Delete failed — nothing changed.');
          setDraft(emptyPaywall());
          setSelectedId(null);
          setPendingDelete(null);
        }}
      />
    </>
  );
}
