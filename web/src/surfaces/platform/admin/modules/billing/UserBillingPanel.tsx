import { useEffect, useRef, useState } from 'react';
import {
  BriefcaseBusinessIcon,
  GaugeIcon,
  Loader2Icon,
  RefreshCwIcon,
  SaveIcon,
} from 'lucide-react';
import { type Profile } from '@linearbits/shared/api/types';
import {
  clearAdminUserBilling,
  patchAdminUserBilling,
  type BillingState,
} from '@linearbits/shared/api/adminUsersApi';
import {
  btnCls,
  ErrorRetry,
  Field,
  inputCls,
  LoadingLine,
  primaryBtnCls,
  UnsavedPill,
  useAdminSaveShortcut,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { useAdminModulePermission, useIsPlatformOwner } from '@admin/shell/useAdminPermission';
import { cn } from '@admin/lib/cn';
import { formatDateTime, READABLE_DATE_TIME } from '@admin/lib/format';
import { CreditSheet } from './CreditSheet';
import { CopyTextButton } from '@admin/shell/CopyTextButton';
import { LearnTokenSheet } from './LearnTokenSheet';
import { SupportBillingPanel } from './SupportBillingPanel';
import { UserBillingHistorySection } from './UserBillingHistorySection';
import { getAdminUserBillingResult, resyncUserBilling } from './billingUserApi';

const COMP_DURATION_MONTHS = [1, 3, 6] as const;
// Statuses Stripe may still charge in. Kept identical to the server guard
// (internal/domains/admin/admin/billing_guard.go) and to the double-subscription check in
// billing.startCheckout — the whole point is that the three agree.
const STRIPE_BILLING_STATUSES = ['active', 'trialing', 'past_due', 'unpaid'];
// Mirrors paidBillingOverride in internal/admin/handler.go: a billing manager
// may write these only as the platform owner.
const PAID_OVERRIDE_STATUSES = ['active', 'trialing', 'comp'];
const paidBillingOverride = (plan: string, status: string) =>
  plan !== 'free' || PAID_OVERRIDE_STATUSES.includes(status);

/**
 * "cancels: Dec 1, 2026, 10:31 AM · at period end" when the member cancelled in
 * the Stripe portal and the subscription runs to the end of its period, else ''.
 * Only a subscription Stripe still bills can be ending.
 */
function scheduledCancellation(state: BillingState | null | undefined): string {
  if (
    !state?.stripe_subscription_id?.trim() ||
    !STRIPE_BILLING_STATUSES.includes((state.subscription_status ?? '').trim().toLowerCase())
  ) {
    return '';
  }
  const at = state.cancel_at ?? (state.cancel_at_period_end ? state.current_period_end : null);
  const how = state.cancel_at_period_end ? 'at period end' : 'scheduled';
  if (at) return `cancels: ${formatDateTime(at, READABLE_DATE_TIME)} · ${how}`;
  return state.cancel_at_period_end ? `cancels: ${how}` : '';
}

function addMonthsUTC(months: number): string {
  const d = new Date();
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + months;
  // Clamp to the target month's last day: `setUTCMonth` rolled Jan 31 + 1 into Mar 3.
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const utc = new Date(Date.UTC(year, month, Math.min(d.getUTCDate(), lastDay)));
  return utc.toISOString().slice(0, 10);
}

export function UserBillingPanel({
  user,
  onUpdated,
  assignablePlanIds,
}: {
  user: Profile;
  onUpdated?: () => void;
  /**
   * Assignment, not filtering: only ids the server will store, plus whatever
   * this customer is already on (pinned below) so an off-catalog plan stays
   * visible instead of re-rendering as something it is not. Passed in because
   * this panel remounts per subscriber and the catalog read belongs to the workbench.
   */
  assignablePlanIds: readonly string[];
}) {
  // The access grid, not the role table: every billing mutation here is
  // CanManageBilling server-side, which reads the grid, so a view-only grant
  // must not render controls that 403.
  const canEditBilling = useAdminModulePermission('billing', 'manage');
  const isOwner = useIsPlatformOwner();
  const [planId, setPlanId] = useState('free');
  const [subStatus, setSubStatus] = useState('none');
  const [periodEnd, setPeriodEnd] = useState('');
  const [stripeCustomer, setStripeCustomer] = useState('');
  const [stripeSub, setStripeSub] = useState('');
  const [cancelNote, setCancelNote] = useState('');
  const [loadedCancelPending, setLoadedCancelPending] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [billingError, setBillingError] = useState('');
  const [loadedBillingKey, setLoadedBillingKey] = useState('');
  // Bumped by re-sync, Clear comp, and Retry. A reload re-reads this panel's own
  // Stripe state instead of leaning on the parent to tear the panel down.
  const [reloadNonce, setReloadNonce] = useState(0);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [tokensOpen, setTokensOpen] = useState(false);
  const [resyncing, setResyncing] = useState(false);
  const [resyncRef, setResyncRef] = useState('');
  const [clearOpen, setClearOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const { toast } = useToast();
  const activeUserIdRef = useRef(user.id);
  const mountedRef = useRef(false);
  activeUserIdRef.current = user.id;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setSaving(false);
    setResyncing(false);
    setResyncRef('');
    setCreditsOpen(false);
    setTokensOpen(false);
    setClearOpen(false);
    setSaveOpen(false);
  }, [user.id]);

  const resync = async () => {
    const targetUserId = user.id;
    setResyncing(true);
    try {
      const res = await resyncUserBilling(targetUserId, resyncRef);
      if (!mountedRef.current || activeUserIdRef.current !== targetUserId) return;
      if (res.ok) {
        toast(
          `Re-synced from Stripe → ${res.data.plan_id} / ${res.data.subscription_status}`,
          'good',
        );
        // The response carries plan and status only; the customer, subscription
        // and period columns it also rewrote come back from a fresh read.
        setReloadNonce((nonce) => nonce + 1);
        onUpdated?.();
      } else {
        toast(res.error, 'bad');
      }
    } catch (err) {
      if (!mountedRef.current || activeUserIdRef.current !== targetUserId) return;
      toast(err instanceof Error ? err.message : 'Could not re-sync billing', 'bad');
    } finally {
      if (mountedRef.current && activeUserIdRef.current === targetUserId) setResyncing(false);
    }
  };

  useEffect(() => {
    let alive = true;
    const initial = reloadNonce === 0;
    // A reload keeps the form (and the payments panel below it) on screen; only
    // the first read is allowed to replace them with a spinner.
    if (initial) setLoading(true);
    else setRefreshing(true);
    setBillingError('');
    void getAdminUserBillingResult(user.id)
      .then((res) => {
        if (!alive) return;
        if (!res.ok) {
          // Never fall back to the profiles list row: those values look like a
          // loaded record, and saving them would clear the real renewal date.
          setBillingError(res.error || 'Could not load billing');
          return;
        }
        const billing = res.data;
        const nextPlan = billing?.plan_id ?? 'free';
        const nextStatus = billing?.subscription_status ?? 'none';
        const nextPeriod = billing?.current_period_end?.slice(0, 10) ?? '';
        setPlanId(nextPlan);
        setSubStatus(nextStatus);
        setStripeCustomer(billing?.stripe_customer_id ?? '');
        setStripeSub(billing?.stripe_subscription_id ?? '');
        setCancelNote(scheduledCancellation(billing));
        setLoadedCancelPending(
          typeof billing?.cancel_at_period_end === 'boolean' || billing?.cancel_at
            ? Boolean(billing?.cancel_at_period_end || billing?.cancel_at)
            : null,
        );
        setPeriodEnd(nextPeriod);
        setLoadedBillingKey(`${nextPlan}|${nextStatus}|${nextPeriod}`);
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setBillingError(err instanceof Error ? err.message : 'Could not load billing');
      })
      .finally(() => {
        if (!alive) return;
        setLoading(false);
        setRefreshing(false);
      });
    return () => {
      alive = false;
    };
  }, [reloadNonce, user.id]);

  const currentBillingKey = `${planId}|${subStatus}|${periodEnd}`;
  // Read-only roles have no Save button, so a dirty marker (and the browser's
  // leave-site prompt) would warn about a change that can never be committed.
  const billingDirty =
    canEditBilling && loadedBillingKey !== '' && loadedBillingKey !== currentBillingKey;
  useUnsavedChangesWarning(billingDirty);
  // The server refuses a paid override from anyone but the owner, so a manager
  // sees those choices disabled rather than a 403 after the confirm.
  const ownerOnlyPlan = (plan: string) => !isOwner && plan !== 'free';
  const ownerOnlyStatus = (status: string) => !isOwner && PAID_OVERRIDE_STATUSES.includes(status);
  const draftNeedsOwner = !isOwner && paidBillingOverride(planId, subStatus);
  const ownerHint =
    'Only the platform owner can grant paid billing (a plan other than free, or an active, trialing, or comp status).';
  // ⌘S opens the same confirm the button does: this write moves a paying
  // customer between plans, so no path to it may skip the transition summary.
  useAdminSaveShortcut(() => setSaveOpen(true), billingDirty && !saving && !draftNeedsOwner);

  const [loadedPlan = '', loadedStatus = '', loadedPeriod = ''] = loadedBillingKey.split('|');
  const userLabel = user.email ?? user.display_name;
  const stripeIsBilling =
    stripeSub.trim() !== '' && STRIPE_BILLING_STATUSES.includes(loadedStatus.trim().toLowerCase());
  // active and trialing renewals are owned by the webhook, and the entitlement
  // resolver ignores current_period_end for them. The field used to be offered
  // for every status and the summary claimed it applied, so "Pro until 31 Dec"
  // was really "Pro, forever, free". The server now refuses it; the form should
  // not offer it in the first place.
  const periodEndIgnored = ['active', 'trialing'].includes(subStatus);
  const periodSentence =
    periodEndIgnored && periodEnd
      ? ` Period end is not applied — ${subStatus} renewals are owned by Stripe.`
      : periodEnd === loadedPeriod
        ? ''
        : periodEnd
          ? ` Period end moves ${loadedPeriod || 'none'} → ${periodEnd}.`
          : ' Period end is cleared.';
  const saveSummary =
    `Moves ${userLabel} from ${loadedPlan || 'free'}/${loadedStatus || 'none'} to ${planId}/${subStatus}.` +
    `${periodSentence} Access changes on their next session refresh.`;

  const applySavedBilling = (state: BillingState) => {
    const nextPlan = state.plan_id;
    const nextStatus = state.subscription_status;
    const nextPeriod = state.current_period_end?.slice(0, 10) ?? '';
    setPlanId(nextPlan);
    setSubStatus(nextStatus);
    setPeriodEnd(nextPeriod);
    setCancelNote(scheduledCancellation(state));
    setLoadedBillingKey(`${nextPlan}|${nextStatus}|${nextPeriod}`);
    return {
      planId: nextPlan,
      subStatus: nextStatus,
      coerced: nextPlan !== planId || nextStatus !== subStatus,
    };
  };

  // Throws on failure: every save goes through the confirm, and ConfirmDialog
  // closes on a normal return — a refused write used to dismiss it as if it
  // had landed, leaving only a toast behind the closed dialog.
  const saveBilling = async () => {
    const targetUserId = user.id;
    setSaving(true);
    try {
      const periodEndIso = periodEnd ? `${periodEnd}T23:59:59Z` : null;
      // The form holds a day, the record an instant: re-sending an untouched
      // day rewrote a Stripe period end of 10:31 to 23:59:59 on every plan or
      // status change. Omitted is "leave as-is" server-side.
      const periodEndChanged = periodEnd !== loadedPeriod;
      const res = await patchAdminUserBilling(targetUserId, {
        plan_id: planId,
        subscription_status: subStatus,
        ...(periodEndIgnored || !periodEndChanged ? {} : { current_period_end: periodEndIso }),
      });
      if (!res.ok) throw new Error(res.error || 'Could not update billing');
      if (!mountedRef.current || activeUserIdRef.current !== targetUserId) return;
      // The server normalizes what it stores (an unknown plan id is
      // coerced to free). Showing the submitted values would hide that
      // downgrade, so adopt whatever came back instead.
      const saved = applySavedBilling(res.data);
      toast(
        saved.coerced
          ? `Billing saved — server adjusted it to ${saved.planId} / ${saved.subStatus}`
          : 'Billing updated',
        'good',
      );
      onUpdated?.();
    } finally {
      if (mountedRef.current && activeUserIdRef.current === targetUserId) setSaving(false);
    }
  };

  if (loading) {
    return <LoadingLine>Loading billing…</LoadingLine>;
  }

  // Nothing was ever read, so there is no record to edit. Showing the form here
  // is what let a failed read be saved back over the real one.
  if (billingError && !loadedBillingKey) {
    return (
      <ErrorRetry message={billingError} onRetry={() => setReloadNonce((nonce) => nonce + 1)} />
    );
  }

  // Billing view access reads both wallets; only a manager gets the adjust form.
  const walletButtons = (
    <>
      <button
        tabIndex={saving ? -1 : 0}
        type="button"
        className={btnCls}
        disabled={saving}
        onClick={() => setCreditsOpen(true)}
      >
        <BriefcaseBusinessIcon className="h-3.5 w-3.5" />{' '}
        {canEditBilling ? 'Adjust Jobs credits' : 'Jobs credits'}
      </button>
      <button
        tabIndex={saving ? -1 : 0}
        type="button"
        className={btnCls}
        disabled={saving}
        onClick={() => setTokensOpen(true)}
      >
        <GaugeIcon className="h-3.5 w-3.5" /> Learn tokens
      </button>
    </>
  );

  return (
    <div className="space-y-2.5" aria-busy={saving || resyncing || refreshing}>
      <p className="text-[11px] text-ink3">
        Manual override without Stripe; a comp with a period end expires on its own.
      </p>
      {canEditBilling && !isOwner ? <p className="text-[11px] text-ink3">{ownerHint}</p> : null}
      {(stripeCustomer || stripeSub) && (
        <div className="space-y-0.5 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-2 py-1.5 font-mono text-[10px] text-ink3">
          {stripeCustomer ? <p>customer: {stripeCustomer}</p> : null}
          {stripeSub ? <p>subscription: {stripeSub}</p> : null}
          {cancelNote ? <p>{cancelNote}</p> : null}
        </div>
      )}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-2">
        <Field label="Plan">
          <select
            className={inputCls}
            value={planId}
            disabled={saving || !canEditBilling}
            onChange={(e) => setPlanId(e.target.value)}
          >
            {!assignablePlanIds.includes(planId) ? (
              <option value={planId} disabled={ownerOnlyPlan(planId)}>
                {planId}
              </option>
            ) : null}
            {assignablePlanIds.map((option) => (
              <option key={option} value={option} disabled={ownerOnlyPlan(option)}>
                {option}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Subscription status">
          <select
            className={inputCls}
            value={subStatus}
            disabled={saving || !canEditBilling}
            onChange={(e) => setSubStatus(e.target.value)}
          >
            {!['none', 'active', 'comp', 'canceled'].includes(subStatus) ? (
              <option value={subStatus} disabled={ownerOnlyStatus(subStatus)}>
                {subStatus}
              </option>
            ) : null}
            {['none', 'active', 'comp', 'canceled'].map((option) => (
              <option key={option} value={option} disabled={ownerOnlyStatus(option)}>
                {option}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field
        label="Period end (optional)"
        {...(periodEndIgnored
          ? {
              hint: `Ignored for ${subStatus} — renewals are owned by Stripe. Use the comp status for a grant that expires on a date.`,
            }
          : {})}
      >
        <input
          className={inputCls}
          type="date"
          value={periodEnd}
          disabled={saving || !canEditBilling || periodEndIgnored}
          onChange={(e) => setPeriodEnd(e.target.value)}
        />
      </Field>
      {subStatus === 'comp' ? (
        <div className="flex flex-wrap gap-1.5">
          {COMP_DURATION_MONTHS.map((months) => (
            <button
              tabIndex={saving || !canEditBilling ? -1 : 0}
              key={months}
              type="button"
              className={btnCls}
              disabled={saving || !canEditBilling}
              onClick={() => setPeriodEnd(addMonthsUTC(months))}
            >
              {months} mo
            </button>
          ))}
        </div>
      ) : null}
      {billingError ? (
        <p role="alert" className="text-xs text-bad">
          {billingError}
        </p>
      ) : null}

      {billingDirty && draftNeedsOwner ? (
        <p role="alert" className="text-[10px] text-bad">
          {ownerHint}
        </p>
      ) : null}
      {canEditBilling ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            tabIndex={saving || !billingDirty || draftNeedsOwner ? -1 : 0}
            type="button"
            className={primaryBtnCls}
            disabled={saving || !billingDirty || draftNeedsOwner}
            title={draftNeedsOwner ? ownerHint : undefined}
            onClick={() => setSaveOpen(true)}
          >
            {saving ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <SaveIcon className="h-3.5 w-3.5" />
            )}
            Save billing
          </button>
          {billingDirty ? <UnsavedPill /> : null}
          <button
            tabIndex={saving || stripeIsBilling ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={saving || stripeIsBilling}
            title={
              stripeIsBilling
                ? 'This account has a live Stripe subscription. Clearing it here ' +
                  'would stop nothing at Stripe, close their billing portal, and let ' +
                  'them buy a second subscription on top — cancel or refund it from ' +
                  'the billing tools instead.'
                : undefined
            }
            onClick={() => setClearOpen(true)}
          >
            Clear comp
          </button>
          {walletButtons}
          {/* Always available. Gating this on the local subscription id hid it
              in the one case it exists for: a webhook that never landed, so
              nothing is on file to re-sync from. */}
          <button
            tabIndex={resyncing || saving ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={resyncing || saving}
            onClick={() => void resync()}
          >
            <RefreshCwIcon className={cn('h-3.5 w-3.5', resyncing && 'animate-spin')} /> Re-sync
            from Stripe
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-1.5">{walletButtons}</div>
      )}
      {canEditBilling ? (
        <Field
          label="Stripe reference (optional)"
          hint={
            stripeSub
              ? 'Blank re-syncs the subscription on file. Paste sub_… or cs_… to re-sync a different object.'
              : 'No subscription on file. Paste the sub_… or cs_… id from Stripe so re-sync has something to read.'
          }
        >
          <input
            className={inputCls}
            value={resyncRef}
            disabled={resyncing || saving}
            placeholder="sub_… or cs_…"
            onChange={(e) => setResyncRef(e.target.value)}
          />
        </Field>
      ) : null}
      <SupportBillingPanel
        userId={user.id}
        hasSubscription={Boolean(stripeSub)}
        // The loaded status, not the draft select above: what support may offer
        // depends on the subscription that exists, not on an unsaved edit.
        subscriptionStatus={loadedStatus}
        trialing={loadedStatus === 'trialing'}
        cancelAtPeriodEnd={loadedCancelPending}
        onUpdated={() => {
          setReloadNonce((nonce) => nonce + 1);
          onUpdated?.();
        }}
      />
      <div className="flex flex-wrap items-center gap-1.5">
        <CopyTextButton label="Copy profile ID" text={user.id} />
        {stripeCustomer ? <CopyTextButton label="Copy customer ID" text={stripeCustomer} /> : null}
        {stripeSub ? <CopyTextButton label="Copy subscription ID" text={stripeSub} /> : null}
      </div>
      <UserBillingHistorySection userId={user.id} reloadNonce={reloadNonce} />
      <CreditSheet
        open={creditsOpen}
        onClose={() => setCreditsOpen(false)}
        userId={user.id}
        userLabel={user.email ?? user.display_name}
        canAdjust={canEditBilling}
      />
      <LearnTokenSheet
        open={tokensOpen}
        onClose={() => setTokensOpen(false)}
        userId={user.id}
        userLabel={user.email ?? user.display_name}
        canAdjust={canEditBilling}
      />
      <ConfirmDialog
        open={saveOpen}
        onClose={() => setSaveOpen(false)}
        title="Apply this billing change?"
        description={saveSummary}
        confirmLabel="Apply change"
        onConfirm={() => saveBilling()}
      />
      <ConfirmDialog
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        title="Clear complimentary billing?"
        description="Removes the manual plan override, revokes any timed full-catalog unlock, and returns this account to free / Stripe-managed billing."
        confirmLabel="Clear comp"
        onConfirm={async () => {
          const targetUserId = user.id;
          setSaving(true);
          try {
            const res = await clearAdminUserBilling(targetUserId);
            if (!mountedRef.current || activeUserIdRef.current !== targetUserId) return;
            if (!res.ok) throw new Error(res.error);
            toast('Comp cleared', 'good');
            setClearOpen(false);
            // The clear endpoint answers 204, so the cleared plan, status and
            // period only reach this form through a fresh read.
            setReloadNonce((nonce) => nonce + 1);
            onUpdated?.();
          } finally {
            if (mountedRef.current && activeUserIdRef.current === targetUserId) setSaving(false);
          }
        }}
      />
    </div>
  );
}
