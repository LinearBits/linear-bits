import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Loader2Icon, SaveIcon, TicketPercentIcon } from 'lucide-react';
import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { cn } from '@linearbits/shared/ui/cn';
import { createOperatorIntentKey } from '@admin/modules/billing/operatorIntentKey';
import { usePlanOptions } from '@admin/modules/billing/usePlanOptions';
import { consoleChrome } from '@admin/shell/console/consoleChrome';
import {
  btnCls,
  Field,
  inputCls,
  primaryBtnCls,
  UnsavedPill,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { Sheet } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import {
  BILLING_INTERVALS,
  createPromoCode,
  promoHeadline,
  updatePromoCode,
  type BillingInterval,
  type PromoCode,
} from './growthApi';
import {
  normalizePromoCodeText,
  planLabel,
  presetOfDraft,
  PROMO_CAMPAIGN_MAX,
  PROMO_DESCRIPTION_MAX,
  PROMO_PRESETS,
  promoDraftForPreset,
  promoDraftFromCode,
  promoInputFromDraft,
  promoPatch,
  promoPreview,
  validatePromoDraft,
  type PromoDraft,
  type PromoPresetId,
} from './growthForms';

const CYCLE_LABEL: Record<BillingInterval, string> = {
  week: 'Weekly',
  month: 'Monthly',
  year: 'Yearly',
};

/** Plans a promo trial can apply to: every assignable plan but the free one. */
function promoPlanOptions(assignable: readonly string[], selected: readonly string[]): string[] {
  const options = assignable.filter((id) => id.toLowerCase() !== 'free');
  for (const id of selected) if (!options.includes(id)) options.push(id);
  return options.length > 0 ? options : ['pro', 'starter'];
}

/**
 * New / edit promo code. One form for both: on edit the code is read-only (the
 * server treats it as immutable) and Save sends only the fields that changed.
 */
export function PromoCodeSheet({
  open,
  editing,
  onClose,
  onSaved,
}: {
  open: boolean;
  /** The code being edited, or null to create one. */
  editing: PromoCode | null;
  onClose: () => void;
  onSaved: (code: PromoCode, created: boolean) => void;
}) {
  const { toast } = useToast();
  const formId = useId();
  const initial = useMemo(
    () => (editing ? promoDraftFromCode(editing) : promoDraftForPreset('free_month')),
    [editing],
  );
  const [draft, setDraft] = useState<PromoDraft>(initial);
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState('');
  const [codeTaken, setCodeTaken] = useState('');
  const intentKey = useRef(createOperatorIntentKey());
  const { assignablePlanIds } = usePlanOptions('admin');

  // A fresh form each time the sheet opens, for the record it opens on.
  useEffect(() => {
    if (!open) return;
    setDraft(initial);
    setAttempted(false);
    setServerError('');
    setCodeTaken('');
  }, [open, initial]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  useUnsavedChangesWarning(open && dirty);

  const errors = validatePromoDraft(draft, editing !== null);
  // The code is checked as it is typed; everything else once Save was pressed.
  const shown = attempted ? errors : errors.code ? { code: errors.code } : {};
  const codeError =
    shown.code ??
    (codeTaken && codeTaken === normalizePromoCodeText(draft.code)
      ? 'A code with this name already exists.'
      : undefined);
  const preset = presetOfDraft(draft);
  const preview = promoPreview(draft);
  const days = Number(draft.trialDays);
  const planOptions = promoPlanOptions(assignablePlanIds, draft.planIds);

  const patch = (next: Partial<PromoDraft>) => setDraft((current) => ({ ...current, ...next }));
  const confirmDiscard = (): boolean | Promise<boolean> =>
    !dirty ||
    requestConfirm({
      title: 'Discard promo code?',
      body: 'Discard this promo code?',
      confirmLabel: 'Discard',
      tone: 'danger',
    });

  const toggle = <T extends string>(list: readonly T[], value: T): T[] =>
    list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

  const choosePreset = (id: PromoPresetId) =>
    setDraft((current) => promoDraftForPreset(id, current));

  const submit = async () => {
    setAttempted(true);
    setServerError('');
    if (Object.keys(errors).length > 0) return;
    const input = promoInputFromDraft(draft);
    setSaving(true);
    try {
      if (editing) {
        const changes = promoPatch(editing, input);
        if (Object.keys(changes).length === 0) {
          onClose();
          return;
        }
        const res = await updatePromoCode(editing.id, changes);
        if (!res.ok) {
          setServerError(res.error || 'Could not save the promo code');
          return;
        }
        toast(`Saved ${res.data.code}`, 'good');
        onSaved(res.data, false);
        return;
      }
      const res = await createPromoCode(input, intentKey.current.for(JSON.stringify(input)));
      if (!res.ok) {
        if (res.status === 409) setCodeTaken(input.code ?? '');
        else setServerError(res.error || 'Could not create the promo code');
        return;
      }
      intentKey.current.settle();
      toast(`Created ${res.data.code}`, 'good');
      onSaved(res.data, true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      icon={TicketPercentIcon}
      title={editing ? `Edit ${editing.code}` : 'New promo code'}
      description="A free trial at Checkout. The customer always enters a card."
      width="w-[min(96vw,36rem)]"
      confirmDismiss={confirmDiscard}
      footer={
        <>
          {dirty ? <UnsavedPill className="me-auto" /> : null}
          <button
            tabIndex={saving ? -1 : 0}
            type="button"
            className={btnCls}
            onClick={() => {
              const allowed = confirmDiscard();
              if (typeof allowed === 'boolean') {
                if (allowed) onClose();
                return;
              }
              void allowed.then((ok) => {
                if (ok) onClose();
              });
            }}
            disabled={saving}
          >
            Cancel
          </button>
          <button
            tabIndex={saving ? -1 : 0}
            type="submit"
            form={formId}
            className={primaryBtnCls}
            disabled={saving}
          >
            {saving ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <SaveIcon className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {editing ? 'Save changes' : 'Create code'}
          </button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="space-y-3"
        aria-label={editing ? `Edit ${editing.code}` : 'New promo code'}
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <fieldset className="space-y-1.5">
          <legend className={consoleChrome.metaLabel}>Start from</legend>
          <div className="grid grid-cols-3 gap-1">
            {PROMO_PRESETS.map((option) => (
              <label
                key={option.id}
                className={cn(
                  // The radio is visually hidden, so the card carries its focus ring.
                  'flex cursor-pointer flex-col gap-0.5 rounded-lg border px-2.5 py-1.5 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]',
                  preset === option.id
                    ? 'border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)]'
                    : 'border-edge hover:bg-panel2',
                )}
              >
                <input
                  type="radio"
                  name={`${formId}-preset`}
                  className="sr-only"
                  aria-label={option.label}
                  checked={preset === option.id}
                  onChange={() => choosePreset(option.id)}
                />
                <span className="text-xs font-semibold text-ink">{option.label}</span>
                <span className="text-[10px] text-ink3">{option.hint}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {editing ? (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-edge bg-panel2 px-2.5 py-1.5">
            <span className="text-[11px] font-semibold text-ink3">Code</span>
            <span className="font-mono text-xs font-bold text-ink">{editing.code}</span>
          </div>
        ) : (
          <Field
            label="Code (optional)"
            hint="Leave blank and the server generates one, e.g. MONTH-7KQ2XP."
            {...(codeError ? { error: codeError } : {})}
          >
            <input
              className={cn(inputCls, 'font-mono uppercase')}
              value={draft.code}
              maxLength={32}
              autoComplete="off"
              spellCheck={false}
              placeholder="Promo code"
              onChange={(event) => patch({ code: event.target.value.toUpperCase() })}
            />
          </Field>
        )}

        <Field
          label="Description"
          hint="Shown to the customer under the headline on the pricing page."
          {...(shown.description ? { error: shown.description } : {})}
        >
          <textarea
            className={cn(inputCls, 'h-16 resize-none')}
            value={draft.description}
            maxLength={PROMO_DESCRIPTION_MAX}
            placeholder="Your first month of Pro is on us."
            onChange={(event) => patch({ description: event.target.value })}
          />
        </Field>

        <div className="grid grid-cols-2 gap-2">
          <Field
            label="Trial days"
            required
            {...(shown.trialDays ? { error: shown.trialDays } : {})}
          >
            <input
              className={inputCls}
              type="number"
              inputMode="numeric"
              min={1}
              max={365}
              value={draft.trialDays}
              onChange={(event) => patch({ trialDays: event.target.value })}
            />
          </Field>
          <Field
            label="Uses per customer"
            required
            {...(shown.perCustomerLimit ? { error: shown.perCustomerLimit } : {})}
          >
            <input
              className={inputCls}
              type="number"
              inputMode="numeric"
              min={1}
              max={10}
              value={draft.perCustomerLimit}
              onChange={(event) => patch({ perCustomerLimit: event.target.value })}
            />
          </Field>
          <Field
            label="Max redemptions"
            {...(shown.maxRedemptions ? { error: shown.maxRedemptions } : {})}
          >
            <input
              className={inputCls}
              type="number"
              inputMode="numeric"
              min={1}
              value={draft.maxRedemptions}
              placeholder="Unlimited"
              onChange={(event) => patch({ maxRedemptions: event.target.value })}
            />
          </Field>
          <Field label="Campaign" {...(shown.campaign ? { error: shown.campaign } : {})}>
            <input
              className={inputCls}
              value={draft.campaign}
              maxLength={PROMO_CAMPAIGN_MAX}
              placeholder="newsletter-nov"
              onChange={(event) => patch({ campaign: event.target.value })}
            />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <fieldset className="space-y-1">
            <legend className="text-[11px] font-semibold text-ink3">Plans</legend>
            {planOptions.map((id) => (
              <label key={id} className="flex items-center gap-1.5 text-xs text-ink">
                <input
                  type="checkbox"
                  className="size-3.5 accent-[var(--accent)]"
                  checked={draft.planIds.includes(id)}
                  onChange={() => patch({ planIds: toggle(draft.planIds, id) })}
                />
                {planLabel(id)}
              </label>
            ))}
            {shown.planIds ? (
              <p role="alert" className="text-[11px] text-bad">
                {shown.planIds}
              </p>
            ) : null}
          </fieldset>
          <fieldset className="space-y-1">
            <legend className="text-[11px] font-semibold text-ink3">Billing cycles</legend>
            {BILLING_INTERVALS.map((interval) => (
              <label key={interval} className="flex items-center gap-1.5 text-xs text-ink">
                <input
                  type="checkbox"
                  className="size-3.5 accent-[var(--accent)]"
                  checked={draft.intervals.includes(interval)}
                  onChange={() => patch({ intervals: toggle(draft.intervals, interval) })}
                />
                {CYCLE_LABEL[interval]}
              </label>
            ))}
            {shown.intervals ? (
              <p role="alert" className="text-[11px] text-bad">
                {shown.intervals}
              </p>
            ) : null}
          </fieldset>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Field label="Starts" hint="Blank: redeemable at once.">
            <input
              className={inputCls}
              type="datetime-local"
              value={draft.startsAt}
              onChange={(event) => patch({ startsAt: event.target.value })}
            />
          </Field>
          <Field
            label="Ends"
            {...(shown.expiresAt ? { error: shown.expiresAt } : { hint: 'Blank: never expires.' })}
          >
            <input
              className={inputCls}
              type="datetime-local"
              value={draft.expiresAt}
              onChange={(event) => patch({ expiresAt: event.target.value })}
            />
          </Field>
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          <label className="flex items-center gap-1.5 text-xs text-ink">
            <input
              type="checkbox"
              className="size-3.5 accent-[var(--accent)]"
              checked={draft.newCustomersOnly}
              onChange={(event) => patch({ newCustomersOnly: event.target.checked })}
            />
            New customers only
          </label>
          <label className="flex items-center gap-1.5 text-xs text-ink">
            <input
              type="checkbox"
              className="size-3.5 accent-[var(--accent)]"
              checked={draft.active}
              onChange={(event) => patch({ active: event.target.checked })}
            />
            Active
          </label>
        </div>

        <section
          aria-label="Preview"
          className="rounded-lg border border-[color:color-mix(in_srgb,var(--accent)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_6%,transparent)] px-3 py-2"
        >
          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-ink3">
            What the customer sees
          </p>
          <p className="mt-0.5 text-sm font-bold text-ink">
            {Number.isInteger(days) && days > 0 ? promoHeadline(days) : 'Free trial'}
          </p>
          <p className="text-xs text-ink2" data-testid="promo-preview">
            {preview.sentence}
          </p>
          <p className="mt-1 text-[11px] text-ink3">{preview.terms.join(' · ')}</p>
        </section>

        {serverError ? (
          <p role="alert" className="text-xs text-bad">
            {serverError}
          </p>
        ) : null}
      </form>
    </Sheet>
  );
}
