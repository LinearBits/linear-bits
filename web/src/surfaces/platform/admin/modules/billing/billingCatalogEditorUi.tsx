/**
 * The controls the seven catalog editors share: the panel body, the row list,
 * the closed-set select, and the plan-cycle editor.
 *
 * Each lives here rather than in the panel that happens to use it most, because
 * a catalog section is only readable when every section looks the same — the
 * list above, the form below, the same filter behaviour past eight rows. The
 * cycle editor is here for a different reason: it owns draft state of its own
 * and reports its dirtiness up, so it is the one piece of a panel that is not
 * simply a form over the panel's draft.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Trash2Icon, type LucideIcon } from 'lucide-react';
import { CodeBlock } from '@linearbits/design/ui/CodeBlock';
const JSON_PRE_CLS = 'max-h-72 overflow-auto p-2 text-[10px] leading-4';
import { countLabel } from '@/lib/utils/plural';
import type {
  AdminBillingPlanPrice,
  BillingInterval,
  BillingPriceBook,
} from '@linearbits/shared/billing/types';
import { consoleChrome } from '@admin/shell/console';
import { AdminTable } from '@admin/shell/AdminTable';
import { useAdminDetail, type AdminDetailSpec } from '@admin/shell/detail/adminDetailContext';
import { AdminDetailSection, type AdminDetailField } from '@admin/shell/detail/AdminDetailHost';
import { AdminDisclosure, InfoButton } from '@admin/shell/InfoPopover';
import { btnCls, Field, inputCls, UnsavedPill } from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { cn } from '@admin/lib/cn';
import { formatMoney } from '@admin/lib/format';
import {
  centsFromInput,
  centsInputValue,
  CYCLES,
  CYCLE_LABEL,
  emptyPlanPrice,
  priceCentsError,
  sameDraft,
} from './billingCatalogDrafts';
import { CopyTextButton } from '@admin/shell/CopyTextButton';

/**
 * Body of a console panel. The console already draws the card, its padding, and
 * its title, so this only owns the rhythm between a section's list and editor —
 * a second bordered card repeating the same heading read as a box in a box and
 * cost every section a row of vertical space it did not have.
 */
export function Panel({
  title,
  dirty = false,
  onFocus,
  children,
}: {
  title: string;
  dirty?: boolean;
  onFocus?: () => void;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2.5" aria-label={title} onFocusCapture={onFocus}>
      {dirty ? <UnsavedPill className="inline-block" /> : null}
      {children}
    </section>
  );
}

/**
 * A closed-set or foreign-key control. Every one of these columns is a check
 * constraint or a reference, and the Go handlers answer a violated constraint
 * with an untargeted 500, so a typo used to surface as "insert failed". The
 * current value is pinned as its own option — the pattern the plan select in
 * UserBillingPanel uses — so an off-catalog row stays visible instead of
 * silently re-pointing at the first option.
 */
export function CatalogSelect({
  value,
  options,
  onChange,
  blankLabel,
  disabled,
}: {
  value: string;
  options: { value: string; label: string }[];
  onChange: (next: string) => void;
  blankLabel?: string;
  disabled?: boolean;
}) {
  const listed = options.some((option) => option.value === value);
  return (
    <select
      className={inputCls}
      value={value}
      disabled={disabled ?? false}
      onChange={(e) => onChange(e.target.value)}
    >
      {blankLabel ? <option value="">{blankLabel}</option> : null}
      {!listed && value ? <option value={value}>{value} (not in catalog)</option> : null}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

/**
 * One purchasable cycle of a plan — a billing.plan_prices row.
 *
 * These rows are the only price authority for public display and checkout.
 * A cycle with no Stripe price id cannot be activated.
 */
export function PlanCycleEditor({
  planId,
  rows,
  busy,
  onSave,
  onRemove,
  onDirtyChange,
}: {
  planId: string;
  rows: AdminBillingPlanPrice[];
  busy: boolean;
  onSave: (row: AdminBillingPlanPrice) => Promise<boolean>;
  onRemove: (row: AdminBillingPlanPrice) => Promise<boolean>;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [priceBook, setPriceBook] = useState<BillingPriceBook>('standard');
  useEffect(() => {
    if (planId !== 'pro' && priceBook !== 'standard') setPriceBook('standard');
  }, [planId, priceBook]);
  const effectivePriceBook = planId === 'pro' ? priceBook : 'standard';
  const [drafts, setDrafts] = useState<Record<string, AdminBillingPlanPrice>>({});
  const [pendingRemove, setPendingRemove] = useState<AdminBillingPlanPrice | null>(null);
  // Keyed by plan so switching rows in the list above does not carry an edit
  // from one plan onto another.
  const [draftPlan, setDraftPlan] = useState(planId);
  if (draftPlan !== planId) {
    setDraftPlan(planId);
    setDrafts({});
  }

  const bookRows = rows.filter((row) => (row.price_book ?? 'standard') === effectivePriceBook);
  const draftKey = (book: BillingPriceBook, interval: BillingInterval) => `${book}:${interval}`;

  const rowFor = (interval: BillingInterval): AdminBillingPlanPrice => {
    const row =
      drafts[draftKey(effectivePriceBook, interval)] ??
      bookRows.find((candidate) => candidate.interval === interval) ??
      emptyPlanPrice(planId, interval, effectivePriceBook);
    return effectivePriceBook === 'access' && row.trial_days !== 0
      ? { ...row, trial_days: 0 }
      : row;
  };
  const patch = (interval: BillingInterval, next: Partial<AdminBillingPlanPrice>) =>
    setDrafts((current) => ({
      ...current,
      [draftKey(effectivePriceBook, interval)]: { ...rowFor(interval), ...next },
    }));
  const cyclesDirty = Object.values(drafts).some((draft) => {
    const baseline =
      rows.find(
        (row) =>
          row.interval === draft.interval && (row.price_book ?? 'standard') === draft.price_book,
      ) ?? emptyPlanPrice(planId, draft.interval, draft.price_book);
    return !sameDraft(draft, baseline);
  });
  const accessPriceIds = CYCLES.map((interval) => rowFor(interval).stripe_price_id.trim());
  const accessReady =
    effectivePriceBook !== 'access' ||
    (accessPriceIds.every(Boolean) && new Set(accessPriceIds).size === CYCLES.length);

  useEffect(() => {
    onDirtyChange(cyclesDirty);
  }, [cyclesDirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  const clearDraft = (row: AdminBillingPlanPrice) => {
    setDrafts((current) => {
      const next = { ...current };
      delete next[draftKey(row.price_book, row.interval)];
      return next;
    });
  };
  const saveCycle = async (row: AdminBillingPlanPrice) => {
    if (await onSave(row)) clearDraft(row);
  };
  return (
    <>
      <fieldset className="rounded-lg border border-edge p-2">
        <legend className="flex items-center gap-0.5 px-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink3">
          Billing cycles
          <InfoButton
            label="About billing cycles"
            info={{
              title: 'Billing cycles',
              summary:
                'What checkout charges. Each cycle is a billing.plan_prices row and the only price authority for the pricing page and Stripe checkout; a cycle with no row is not sold.',
              points: [
                'Paste the Stripe Price id, then tick Active · sellable and save that cycle.',
                'Visible on pricing only lists the cycle; Active is what lets checkout sell it.',
                'Stop selling removes the row: new checkouts lose the option, existing subscriptions are unchanged.',
                'Pro also has a Regional Access price book: stage all three cycles with distinct Stripe Price ids while inactive, then Active turns on the whole book in one save. Access has no trial.',
              ],
              note: 'A cycle cannot be activated without a Stripe Price id — the API rejects it.',
            }}
          />
        </legend>
        <Field label="Price book">
          <select
            className={inputCls}
            value={effectivePriceBook}
            onChange={(event) => setPriceBook(event.target.value as BillingPriceBook)}
          >
            <option value="standard">Standard · default pricing</option>
            {planId === 'pro' ? (
              <option value="access">Regional Access · eligible countries</option>
            ) : null}
          </select>
        </Field>
        {effectivePriceBook === 'access' ? (
          <p className="text-[11px] text-ink3">
            Stage all three cycles with distinct Stripe Price IDs while inactive; Active then turns
            on the whole Access book in one save.
          </p>
        ) : null}
        <div className="mt-2 space-y-2">
          {CYCLES.map((interval) => {
            const row = rowFor(interval);
            const sold = bookRows.some((r) => r.interval === interval);
            const cannotActivate = row.active && (!row.stripe_price_id.trim() || !accessReady);
            const priceError = priceCentsError(row.price_cents);
            const cycleAccessibleName = `${planId} ${effectivePriceBook} ${interval}`;
            return (
              <div key={interval} className="rounded-md border border-edge bg-panel2 p-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-ink2">
                    {CYCLE_LABEL[interval]}
                    {sold ? '' : ' · not sold'}
                  </span>
                  {sold ? (
                    <button
                      tabIndex={busy ? -1 : 0}
                      type="button"
                      className={btnCls}
                      disabled={busy}
                      onClick={() => setPendingRemove(row)}
                      aria-label={`Stop selling ${CYCLE_LABEL[interval].toLowerCase()}`}
                    >
                      <Trash2Icon className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
                <div className="mt-1.5 grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-2">
                  <Field
                    label={`${CYCLE_LABEL[interval]} price (cents)`}
                    required
                    {...(priceError ? { error: priceError } : {})}
                  >
                    <input
                      className={inputCls}
                      type="number"
                      min={0}
                      step={1}
                      value={centsInputValue(row.price_cents)}
                      onChange={(e) =>
                        patch(interval, { price_cents: centsFromInput(e.target.value) })
                      }
                    />
                  </Field>
                  <Field
                    label={`${CYCLE_LABEL[interval]} trial days`}
                    {...(effectivePriceBook === 'access'
                      ? { hint: 'Regional Access pricing has no trial.' }
                      : {})}
                  >
                    <input
                      className={inputCls}
                      type="number"
                      min={0}
                      step={1}
                      value={row.trial_days}
                      readOnly={effectivePriceBook === 'access'}
                      onChange={(e) => {
                        if (effectivePriceBook !== 'access') {
                          patch(interval, { trial_days: Number(e.target.value) });
                        }
                      }}
                    />
                  </Field>
                </div>
                <Field
                  label={`${CYCLE_LABEL[interval]} Stripe price ID`}
                  {...(cannotActivate
                    ? {
                        hint:
                          effectivePriceBook === 'access'
                            ? 'Active needs three distinct weekly, monthly, and yearly Stripe Price IDs.'
                            : 'Active needs a Stripe price id — the save will be rejected.',
                      }
                    : {})}
                >
                  <input
                    className={inputCls}
                    value={row.stripe_price_id}
                    placeholder="price_…"
                    onChange={(e) => patch(interval, { stripe_price_id: e.target.value })}
                  />
                </Field>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <label className="flex items-center gap-1.5 text-[11px] text-ink2">
                    <input
                      type="checkbox"
                      aria-label={`${cycleAccessibleName} visible on pricing`}
                      checked={row.visible}
                      onChange={(e) => patch(interval, { visible: e.target.checked })}
                    />
                    Visible on pricing
                  </label>
                  <label className="flex items-center gap-1.5 text-[11px] text-ink2">
                    <input
                      type="checkbox"
                      aria-label={`${cycleAccessibleName} active and sellable`}
                      checked={row.active}
                      onChange={(e) => patch(interval, { active: e.target.checked })}
                    />
                    Active · sellable
                  </label>
                  <button
                    tabIndex={0}
                    type="button"
                    className={cn(btnCls, 'ml-auto')}
                    disabled={busy || !planId.trim() || cannotActivate || Boolean(priceError)}
                    onClick={() => void saveCycle(row)}
                  >
                    {/* The cycle is in the visible label, not an aria-label:
                      three identical "Save" buttons are indistinguishable. */}
                    {sold ? 'Save' : 'Start selling'} {CYCLE_LABEL[interval].toLowerCase()}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </fieldset>
      <ConfirmDialog
        open={pendingRemove !== null}
        onClose={() => setPendingRemove(null)}
        title={
          pendingRemove
            ? `Stop selling ${CYCLE_LABEL[pendingRemove.interval].toLowerCase()} for ${planId}?`
            : 'Stop selling this billing cycle?'
        }
        description={
          pendingRemove
            ? `${CYCLE_LABEL[pendingRemove.interval]} · ${pendingRemove.price_book === 'access' ? 'Regional Access' : 'Standard'} price book · ${money(pendingRemove.price_cents, pendingRemove.currency)} · ${pendingRemove.stripe_price_id || 'no Stripe price ID'}. New checkouts lose this option immediately; existing subscriptions are unchanged.`
            : ''
        }
        confirmLabel="Stop selling"
        destructive
        onConfirm={async () => {
          const row = pendingRemove;
          if (!row) return;
          // The refusal is already toasted; throwing keeps the dialog open with
          // it, instead of closing as though the cycle had stopped selling.
          if (!(await onRemove(row))) {
            throw new Error('Could not stop selling this cycle — nothing changed.');
          }
          clearDraft(row);
          setPendingRemove(null);
        }}
      />
    </>
  );
}

/**
 * The catalog list every section shares. Rows used to be a pretty-printed
 * `<pre>` of the whole record — one plan is ~15 lines, so a 16rem box showed
 * about one row. A label line plus a dim meta line fits six, and the editor
 * below already renders every field of whichever row is selected.
 */
export function CatalogList<T extends object>({
  label,
  rows,
  selectedKey,
  getKey,
  getLabel,
  getMeta,
  icon,
  onSelect,
}: {
  label: string;
  rows: T[] | null | undefined;
  selectedKey?: string | null;
  getKey: (row: T, index: number) => string;
  getLabel: (row: T) => string;
  getMeta?: (row: T) => string;
  /** Shown beside the record's title in the details sidebar. */
  icon?: LucideIcon;
  onSelect: (row: T) => void;
}) {
  const [query, setQuery] = useState('');
  // Belt and braces on top of the API-layer normalisation: an admin catalog list
  // is a Go slice, and a nil slice marshals as `null`, not `[]`.
  const all = rows ?? [];
  const needle = query.trim().toLowerCase();
  const visible = needle
    ? all.filter((row) => `${getLabel(row)} ${getMeta?.(row) ?? ''}`.toLowerCase().includes(needle))
    : all;
  // Keys come from the row's index in the whole list, so filtering cannot
  // change which key a row carries (and so which row reads as selected).
  const keyOf = new Map(all.map((row, index) => [row, getKey(row, index)] as const));

  // The row's only cell is the Edit button, which keeps its click to itself, so
  // AdminTable's own sidebar never sees it: the list opens the record here,
  // from the button and from the row alike, and walks J/K over what is shown.
  const host = useAdminDetail();
  const owner = useId();
  const openKey = host?.spec?.owner === owner ? host.spec.key : null;
  const buildSpec = (index: number): AdminDetailSpec | null => {
    const row = visible[index];
    if (row === undefined) return null;
    const key = keyOf.get(row) ?? String(index);
    const meta = getMeta?.(row);
    return {
      key,
      owner,
      title: getLabel(row),
      subtitle: meta || `${label} record`,
      ...(icon ? { icon } : {}),
      body: <CatalogRecordBody record={row} />,
      actions: (
        <>
          <CopyTextButton label="Copy ID" text={key} />
          <CopyTextButton label="Copy as JSON" text={recordJson(row)} />
        </>
      ),
      position: `${index + 1} of ${visible.length}`,
      onPrevious: index > 0 ? () => openDetailRef.current(index - 1) : undefined,
      onNext: index < visible.length - 1 ? () => openDetailRef.current(index + 1) : undefined,
    };
  };
  const openDetail = (index: number) => {
    const spec = buildSpec(index);
    if (spec && host) host.open(spec);
  };
  const openDetailRef = useRef(openDetail);
  openDetailRef.current = openDetail;
  const choose = (row: T) => {
    onSelect(row);
    openDetailRef.current(visible.indexOf(row));
  };

  // A save or a catalog refresh hands the list new rows: the open record is
  // re-read from them rather than left showing the values it was opened with.
  // Keyed on the rows array and the filter, not on the per-render lists, so
  // re-opening (which re-renders this consumer) cannot loop.
  useEffect(() => {
    if (!openKey) return;
    openDetailRef.current(visible.findIndex((row) => keyOf.get(row) === openKey));
    // `visible` and `keyOf` are rebuilt from `rows` and `needle` every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, needle, openKey]);

  // A panel that goes away (collapsed, layout switch) takes its record with it.
  const hostRef = useRef(host);
  hostRef.current = host;
  useEffect(
    () => () => {
      const current = hostRef.current;
      if (current?.spec?.owner === owner) current.close();
    },
    [owner],
  );

  if (!all.length) return <p className={consoleChrome.metaLabel}>No rows.</p>;
  return (
    <div className="space-y-1.5">
      {all.length > 8 ? (
        <input
          className={inputCls}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Filter ${countLabel(all.length, 'row')}`}
          aria-label="Filter rows"
        />
      ) : null}
      {visible.length === 0 ? (
        <p className={consoleChrome.metaLabel}>No rows match.</p>
      ) : (
        <AdminTable
          label={`${label} catalog`}
          rows={visible}
          rowKey={(row) => keyOf.get(row) ?? ''}
          activeKey={selectedKey ?? openKey}
          onRowClick={choose}
          detail={false}
          minWidth="20rem"
          className="max-h-64 rounded-xl border border-edge"
          columns={[
            {
              id: 'record',
              header: 'Catalog record',
              className: 'p-0',
              cell: (row) => {
                const meta = getMeta?.(row);
                const selected = selectedKey === keyOf.get(row);
                return (
                  <button
                    tabIndex={0}
                    type="button"
                    aria-label={`Edit ${getLabel(row)}`}
                    aria-pressed={selected}
                    className="block w-full px-2.5 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]"
                    onClick={(event) => {
                      // The row selects too; one click must not select twice.
                      event.stopPropagation();
                      choose(row);
                    }}
                  >
                    <span className="block truncate font-semibold text-ink">{getLabel(row)}</span>
                    {meta ? <span className="block truncate text-ink3">{meta}</span> : null}
                  </button>
                );
              },
            },
          ]}
        />
      )}
    </div>
  );
}

export function money(cents: number | undefined, currency: string | undefined): string {
  return formatMoney(cents ?? 0, { currency: currency || 'USD', style: 'code' });
}

function recordJson(record: unknown): string {
  try {
    return JSON.stringify(record, null, 2);
  } catch {
    return String(record);
  }
}

function isPrimitive(value: unknown): value is string | number | boolean | null | undefined {
  return value === null || value === undefined || typeof value !== 'object';
}

function primitiveText(value: string | number | boolean | null | undefined): ReactNode {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (value === null || value === undefined || value === '') return null;
  return typeof value === 'number' ? value.toLocaleString() : value;
}

/**
 * A catalog row as the details sidebar shows it: every scalar column as a
 * label/value pair (lists of scalars joined), nested values one click away,
 * and the whole record as JSON behind a disclosure — the editor beside the
 * list shows the fields it edits, this shows everything the API sent.
 */
export function CatalogRecordBody({ record }: { record: object }) {
  const fields: AdminDetailField[] = [];
  const nested: [string, unknown][] = [];
  for (const [key, value] of Object.entries(record)) {
    if (isPrimitive(value)) {
      fields.push({ label: <span className="font-mono">{key}</span>, value: primitiveText(value) });
    } else if (Array.isArray(value) && value.every(isPrimitive)) {
      fields.push({
        label: <span className="font-mono">{key}</span>,
        value: value.length ? value.map((item) => String(item ?? '')).join(', ') : null,
        wide: value.length > 3,
      });
    } else {
      nested.push([key, value]);
    }
  }
  return (
    <>
      <AdminDetailSection title="Record" fields={fields} />
      {nested.length > 0 ? (
        <AdminDetailSection title="Nested values">
          <div className="space-y-1">
            {nested.map(([key, value]) => (
              <AdminDisclosure key={key} summary={<span className="font-mono">{key}</span>}>
                <CodeBlock
                  code={recordJson(value)}
                  language="json"
                  preClassName="max-h-48 overflow-auto p-2 text-[10px] leading-4"
                />
              </AdminDisclosure>
            ))}
          </div>
        </AdminDetailSection>
      ) : null}
      <AdminDisclosure summary="Raw record (JSON)">
        <CodeBlock code={recordJson(record)} language="json" preClassName={JSON_PRE_CLS} />
      </AdminDisclosure>
    </>
  );
}
