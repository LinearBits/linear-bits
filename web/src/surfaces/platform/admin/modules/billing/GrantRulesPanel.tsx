/**
 * `billing.grant_rules` — which entitlement a plan or an offer hands out.
 *
 * A rule is keyed by its content columns (source, entitlement, content
 * reference), NOT by the id shown in the form: the upsert ignores the id, so
 * editing any of those columns inserts a SECOND rule and leaves the one on
 * screen still granting. That is why the form refuses to save a re-keyed draft
 * and says to create the new rule and delete this one instead.
 */
import { useState } from 'react';
import { GiftIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { createAdminGrantRule, deleteAdminGrantRule } from '@linearbits/shared/billing/adminApi';
import { type BillingGrantRule } from '@linearbits/shared/billing/types';
import { btnCls, dangerCls, Field, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { CatalogList, CatalogSelect, Panel } from './billingCatalogEditorUi';
import { emptyGrantRule, sameDraft, upsertCatalogRow } from './billingCatalogDrafts';
import {
  createdRowId,
  useCatalogSection,
  type BillingCatalogModel,
} from './useBillingCatalogModel';

/** The columns the upsert actually keys on — see the note above. */
function grantRuleKey(row: Partial<BillingGrantRule>): string {
  return [
    row.source_kind,
    row.source_id,
    row.entitlement_key,
    row.content_ref_type,
    row.content_ref_id,
  ]
    .map((part) => part ?? '')
    .join('|');
}

export function GrantRulesPanel({ model }: { model: BillingCatalogModel }) {
  const {
    busy,
    entitlementOptions,
    grantRules,
    patchCatalog,
    requestDraftSwitch,
    run,
    setFocusedKind,
  } = model;
  const [draft, setDraft] = useState<Partial<BillingGrantRule>>(emptyGrantRule);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<number | null>(null);

  const selectedRule = grantRules.find((row) => row.id === selectedId);
  const dirty = !sameDraft(draft, selectedRule ?? emptyGrantRule());
  const rekeyed = selectedRule != null && grantRuleKey(selectedRule) !== grantRuleKey(draft);
  const valid =
    Boolean(
      draft.source_kind?.trim() && draft.source_id?.trim() && draft.entitlement_key?.trim(),
    ) &&
    (draft.amount == null || Number.isFinite(draft.amount)) &&
    !rekeyed;

  const save = async () => {
    const created = selectedId == null;
    const res = await run(
      () => createAdminGrantRule(draft),
      created ? 'Grant rule created.' : 'Grant rule saved.',
      created ? 'Could not create grant rule.' : 'Could not save grant rule.',
    );
    if (!res.ok) return;
    const id = createdRowId(res.data) ?? selectedId;
    if (id == null) return;
    const saved =
      res.catalog?.grant_rules?.find((row) => row.id === id) ??
      ({ ...draft, id } as BillingGrantRule);
    patchCatalog((current) => ({
      ...current,
      grant_rules: upsertCatalogRow(current.grant_rules, saved, (row) => row.id === saved.id),
    }));
    setSelectedId(id);
    setDraft(saved);
  };

  useCatalogSection(model, 'grant-rules', { dirty, valid, save: () => void save() });

  /** Names the row the delete dialog is about to remove, and what removing it does. */
  const pendingDeleteSummary = (() => {
    if (pendingDelete == null) return '';
    const row = grantRules.find((candidate) => candidate.id === pendingDelete);
    const label = row
      ? `${row.source_kind} ${row.source_id} → grants ${row.entitlement_key}`
      : `grant rule #${pendingDelete}`;
    return `${label}. Every account entitled through that source stops receiving it on their next sync. This cannot be undone.`;
  })();

  return (
    <>
      <Panel title="Grant rules" dirty={dirty} onFocus={() => setFocusedKind('grant-rules')}>
        <CatalogList
          label="Grant rules"
          icon={GiftIcon}
          rows={grantRules}
          selectedKey={selectedId == null ? null : String(selectedId)}
          getKey={(row) => String(row.id)}
          getLabel={(row) => `${row.source_kind} ${row.source_id}`}
          getMeta={(row) =>
            `grants ${row.entitlement_key}${row.amount == null ? '' : ` ×${row.amount}`}${
              row.content_ref_type ? ` · ${row.content_ref_type} ${row.content_ref_id}` : ''
            }`
          }
          onSelect={(row) => {
            requestDraftSwitch('grant-rules', dirty, () => {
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
            requestDraftSwitch('grant-rules', dirty, () => {
              setDraft(emptyGrantRule());
              setSelectedId(null);
            });
          }}
        >
          <PlusIcon className="h-3.5 w-3.5" /> New grant rule
        </button>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-2">
          <Field
            label="ID"
            hint="A grant rule is keyed by source, entitlement and content reference — not by this id."
          >
            <input className={inputCls} value={draft.id ?? ''} readOnly />
          </Field>
          <Field label="Source kind">
            <CatalogSelect
              value={draft.source_kind ?? ''}
              options={[
                { value: 'plan', label: 'plan' },
                { value: 'offer', label: 'offer' },
              ]}
              onChange={(source_kind) => setDraft((d) => ({ ...d, source_kind }))}
            />
          </Field>
          <Field label="Source ID">
            <input
              className={inputCls}
              value={draft.source_id ?? ''}
              onChange={(e) => setDraft((d) => ({ ...d, source_id: e.target.value }))}
            />
          </Field>
          <Field label="Entitlement key">
            <CatalogSelect
              value={draft.entitlement_key ?? ''}
              options={entitlementOptions}
              blankLabel="—"
              onChange={(entitlement_key) => setDraft((d) => ({ ...d, entitlement_key }))}
            />
          </Field>
          <Field label="Amount">
            <input
              className={inputCls}
              type="number"
              value={draft.amount ?? ''}
              onChange={(e) =>
                setDraft(({ amount: _cleared, ...d }) =>
                  e.target.value === '' ? d : { ...d, amount: Number(e.target.value) },
                )
              }
            />
          </Field>
          <Field label="Content reference type">
            <input
              className={inputCls}
              value={draft.content_ref_type ?? ''}
              onChange={(e) =>
                setDraft((draft) => ({
                  ...draft,
                  content_ref_type: e.target.value,
                }))
              }
            />
          </Field>
          <Field label="Content reference ID">
            <input
              className={inputCls}
              value={draft.content_ref_id ?? ''}
              onChange={(e) => setDraft((draft) => ({ ...draft, content_ref_id: e.target.value }))}
            />
          </Field>
        </div>
        {rekeyed ? (
          <p className="text-xs text-bad">
            Those columns are this rule&apos;s identity, so saving them would add a second rule and
            leave this one granting. Create the new rule with{' '}
            <span className="text-ink2">New grant rule</span>, then delete this one.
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
            Save grant rule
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
        title="Delete this grant rule?"
        description={pendingDeleteSummary}
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (pendingDelete == null) return;
          const res = await run(
            () => deleteAdminGrantRule(pendingDelete),
            'Grant rule deleted.',
            'Could not delete grant rule.',
          );
          // run() has already toasted the reason; throwing keeps the dialog
          // open instead of closing it as though the row had been deleted.
          if (!res.ok) throw new Error('Delete failed — nothing changed.');
          setDraft(emptyGrantRule());
          setSelectedId(null);
          setPendingDelete(null);
        }}
      />
    </>
  );
}
