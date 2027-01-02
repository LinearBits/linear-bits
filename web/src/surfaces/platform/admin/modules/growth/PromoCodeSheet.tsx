import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Loader2Icon, SaveIcon, TicketPercentIcon } from 'lucide-react';
import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import {
  DialogTemplateRail,
  LivePreviewBlock,
  MultiPillChoiceGroup,
  QuickFillChips,
  SyntaxClauseChip,
} from '@linearbits/design/ui/DialogStudio';
import {
  DialogStepFooter,
  DialogStepTabs,
  dialogTabPanelProps,
  useDialogTabs,
  type DialogStepTabItem,
} from '@linearbits/design/ui/DialogStudioTabs';
import { cn } from '@linearbits/shared/ui/cn';
import { createOperatorIntentKey } from '@admin/modules/billing/operatorIntentKey';
import { usePlanOptions } from '@admin/modules/billing/usePlanOptions';
import {
  Field,
  inputCls,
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
  const savingRef = useRef(false);
  const [serverError, setServerError] = useState('');
  const [codeTaken, setCodeTaken] = useState('');
  const intentKey = useRef(createOperatorIntentKey());
  const { assignablePlanIds } = usePlanOptions('admin');
  const tabIds = useMemo(() => ['offer', 'eligibility', 'limits'] as const, []);
  const tabs = useDialogTabs(tabIds, { resetKey: `${open}:${editing?.id ?? 'new'}` });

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

  const choosePreset = (id: PromoPresetId) =>
    setDraft((current) => promoDraftForPreset(id, current));

  const submit = async () => {
    if (savingRef.current || saving) return;
    setAttempted(true);
    setServerError('');
    if (Object.keys(errors).length > 0) {
      if (errors.code || errors.description || errors.trialDays) tabs.setActiveTab('offer');
      else if (errors.planIds || errors.intervals) tabs.setActiveTab('eligibility');
      else tabs.setActiveTab('limits');
      return;
    }
    const input = promoInputFromDraft(draft);
    savingRef.current = true;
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
        if (res.status === 409) {
          setCodeTaken(input.code ?? '');
          tabs.setActiveTab('offer');
        } else {
          setServerError(res.error || 'Could not create the promo code');
        }
        return;
      }
      intentKey.current.settle();
      toast(`Created ${res.data.code}`, 'good');
      onSaved(res.data, true);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const offerErrCount = [codeError, shown.description, shown.trialDays].filter(Boolean).length;
  const eligibilityErrCount = [shown.planIds, shown.intervals].filter(Boolean).length;
  const limitsErrCount = [
    shown.perCustomerLimit,
    shown.maxRedemptions,
    shown.campaign,
    shown.expiresAt,
  ].filter(Boolean).length;

  const stepTabItems: readonly DialogStepTabItem<'offer' | 'eligibility' | 'limits'>[] = [
    {
      id: 'offer',
      label: 'Offer',
      description:
        offerErrCount > 0
          ? `${offerErrCount} ${offerErrCount === 1 ? 'error' : 'errors'}`
          : Number.isInteger(days) && days > 0
            ? `${days}d trial`
            : 'Trial days required',
      status:
        offerErrCount > 0 ? 'error' : Number.isInteger(days) && days > 0 ? 'complete' : 'pending',
    },
    {
      id: 'eligibility',
      label: 'Eligibility',
      description:
        eligibilityErrCount > 0
          ? `${eligibilityErrCount} ${eligibilityErrCount === 1 ? 'error' : 'errors'}`
          : `${draft.planIds.length} ${draft.planIds.length === 1 ? 'plan' : 'plans'} · ${draft.intervals.length} ${draft.intervals.length === 1 ? 'cycle' : 'cycles'}`,
      status:
        eligibilityErrCount > 0
          ? 'error'
          : draft.planIds.length > 0 && draft.intervals.length > 0
            ? 'complete'
            : 'pending',
    },
    {
      id: 'limits',
      label: 'Limits & Schedule',
      description:
        limitsErrCount > 0
          ? `${limitsErrCount} ${limitsErrCount === 1 ? 'error' : 'errors'}`
          : draft.maxRedemptions.trim()
            ? `Cap ${draft.maxRedemptions.trim()} · ${draft.perCustomerLimit || '1'}/user`
            : `${draft.perCustomerLimit || '1'}/user · Unlimited`,
      status: limitsErrCount > 0 ? 'error' : 'optional',
    },
  ];
  const nextTabLabel =
    tabs.nextTabId === 'eligibility'
      ? 'Eligibility'
      : tabs.nextTabId === 'limits'
        ? 'Limits & Schedule'
        : undefined;

  const handleCancel = () => {
    const allowed = confirmDiscard();
    if (typeof allowed === 'boolean') {
      if (allowed) onClose();
      return;
    }
    void allowed.then((ok) => {
      if (ok) onClose();
    });
  };

  const templateItems = useMemo(
    () =>
      PROMO_PRESETS.map((option) => ({
        id: option.id,
        title: option.label,
        description: option.hint,
        badge: option.id.includes('year')
          ? 'ANNUAL'
          : option.id.includes('month')
            ? 'TRIAL'
            : 'CUSTOM',
        badgeTone: option.id === preset ? ('accent' as const) : ('muted' as const),
      })),
    [preset],
  );

  return (
    <Sheet
      open={open}
      onClose={onClose}
      icon={TicketPercentIcon}
      title={editing ? `Edit ${editing.code}` : 'New promo code'}
      description="A free trial at Checkout. The customer always enters a card."
      width="w-[min(96vw,38rem)]"
      confirmDismiss={confirmDiscard}
      scrollResetKey={tabs.activeTab}
      tabs={
        <DialogStepTabs
          idPrefix={formId}
          surface="overlay"
          aria-label="Promo code sections"
          items={stepTabItems}
          value={tabs.activeTab}
          onChange={tabs.setActiveTab}
        />
      }
      shortcutHint={null}
      defaultSideRailOpen={!editing}
      sideRailCount={templateItems.length}
      sideRail={
        <DialogTemplateRail
          title="Promo templates"
          items={templateItems}
          activeId={preset}
          onSelect={(item) => choosePreset(item.id as PromoPresetId)}
        />
      }
      onSubmitShortcut={() => {
        if (!saving) void submit();
      }}
      footer={
        <DialogStepFooter
          stepIndex={tabs.stepIndex}
          stepCount={tabs.stepCount}
          nextStepLabel={nextTabLabel}
          onBack={tabs.goBack}
          onNext={tabs.goNext}
          onCancel={handleCancel}
          leading={dirty ? <UnsavedPill /> : undefined}
          formId={formId}
          submitLabel={editing ? 'Save changes' : 'Create code'}
          submitIcon={
            saving ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <SaveIcon className="h-3.5 w-3.5" aria-hidden="true" />
            )
          }
          submitting={saving}
          allowEarlySubmit
        />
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
        {tabs.activeTab === 'offer' ? (
          <div className="space-y-3" {...dialogTabPanelProps(formId, 'offer')}>
            {editing ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-edge bg-panel2 px-2.5 py-1.5">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-ink3">
                  Code <SyntaxClauseChip>immutable</SyntaxClauseChip>
                </span>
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

            <div className="space-y-1.5">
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
              <QuickFillChips
                label="Quick trial days"
                activeValue={draft.trialDays}
                onPick={(value) => patch({ trialDays: value })}
                options={[
                  { label: '7d', value: '7' },
                  { label: '14d', value: '14' },
                  { label: '30d', value: '30' },
                  { label: '60d', value: '60' },
                  { label: '90d', value: '90' },
                ]}
              />
            </div>

            <LivePreviewBlock
              label="What the customer sees"
              lockedHint="Live preview — use options above to edit"
              copyText={draft.code.trim() || undefined}
            >
              <p className="m-0 text-sm font-bold text-ink">
                {Number.isInteger(days) && days > 0 ? promoHeadline(days) : 'Free trial'}
              </p>
              <p className="mt-0.5 mb-0 text-xs text-ink2" data-testid="promo-preview">
                {preview.sentence}
              </p>
              <p className="mt-1 mb-0 text-[12px] text-ink3">{preview.terms.join(' · ')}</p>
            </LivePreviewBlock>
          </div>
        ) : null}

        {tabs.activeTab === 'eligibility' ? (
          <div className="space-y-4" {...dialogTabPanelProps(formId, 'eligibility')}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-[12px] font-semibold text-ink3">Plans</span>
                  <SyntaxClauseChip>in</SyntaxClauseChip>
                </div>
                <MultiPillChoiceGroup
                  aria-label="Plans"
                  values={draft.planIds}
                  onChange={(next) => patch({ planIds: next })}
                  options={planOptions.map((id) => ({ value: id, label: planLabel(id) }))}
                />
                {shown.planIds ? (
                  <p role="alert" className="text-[12px] text-bad">
                    {shown.planIds}
                  </p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-[12px] font-semibold text-ink3">Billing cycles</span>
                  <SyntaxClauseChip>for</SyntaxClauseChip>
                </div>
                <MultiPillChoiceGroup
                  aria-label="Billing cycles"
                  values={draft.intervals}
                  onChange={(next) => patch({ intervals: next })}
                  options={BILLING_INTERVALS.map((interval) => ({
                    value: interval,
                    label: CYCLE_LABEL[interval],
                  }))}
                />
                {shown.intervals ? (
                  <p role="alert" className="text-[12px] text-bad">
                    {shown.intervals}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-edge pt-3">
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
          </div>
        ) : null}

        {tabs.activeTab === 'limits' ? (
          <div className="space-y-3" {...dialogTabPanelProps(formId, 'limits')}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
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
                <QuickFillChips
                  label="Quick per-customer limit"
                  activeValue={draft.perCustomerLimit}
                  onPick={(value) => patch({ perCustomerLimit: value })}
                  options={[
                    { label: '1', value: '1' },
                    { label: '2', value: '2' },
                    { label: '5', value: '5' },
                  ]}
                />
              </div>
              <div className="space-y-1.5">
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
                <QuickFillChips
                  label="Quick redemption cap"
                  activeValue={draft.maxRedemptions}
                  onPick={(value) => patch({ maxRedemptions: value })}
                  options={[
                    { label: 'Unlimited', value: '' },
                    { label: '50', value: '50' },
                    { label: '100', value: '100' },
                    { label: '500', value: '500' },
                  ]}
                />
              </div>
            </div>

            <Field label="Campaign" {...(shown.campaign ? { error: shown.campaign } : {})}>
              <input
                className={inputCls}
                value={draft.campaign}
                maxLength={PROMO_CAMPAIGN_MAX}
                placeholder="newsletter-nov"
                onChange={(event) => patch({ campaign: event.target.value })}
              />
            </Field>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                {...(shown.expiresAt
                  ? { error: shown.expiresAt }
                  : { hint: 'Blank: never expires.' })}
              >
                <input
                  className={inputCls}
                  type="datetime-local"
                  value={draft.expiresAt}
                  onChange={(event) => patch({ expiresAt: event.target.value })}
                />
              </Field>
            </div>
          </div>
        ) : null}

        {serverError ? (
          <p role="alert" className="text-xs text-bad">
            {serverError}
          </p>
        ) : null}
      </form>
    </Sheet>
  );
}
