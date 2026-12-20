import { learnErrors } from '@/lib/errors/learnErrors';

/**
 * In-product dunning copy for a subscription Stripe cannot collect on, or null
 * when nothing is wrong.
 *
 * A failed renewal used to surface only as the word "past_due" in small grey
 * status text, so the one moment a paying customer has to act looked exactly
 * like every ordinary state. Stripe's own dunning email routinely lands in spam,
 * which makes this the difference between an updated card and involuntary churn.
 *
 * Unknown and healthy statuses return null on purpose: warning someone whose
 * billing is fine is worse than saying nothing. Stripe statuses that still
 * need a subscriber action (unfinished checkout, pause) get advice below.
 */
export function billingProblemMessage(
  status: string | null | undefined,
  accessStillOpen?: boolean,
  refund?: PlanRefund | null,
): string | null {
  const key = (status ?? '').trim().toLowerCase();
  // A fully refunded period is recorded as past_due so access ends, but no
  // payment failed: "update your payment method" sent a refunded member to fix
  // a card that was fine, while the plan was still set to renew.
  if (refund && (key === 'past_due' || key === 'unpaid')) {
    return refundedPlanMessage(refund);
  }
  // Unpaid with the paid period still open is the same situation as past_due:
  // the card failed, and access has not ended. The "features are off" sentence
  // is only true once the period has.
  if (key === 'unpaid' && accessStillOpen === true) return learnErrors.billing.pastDue;
  // The reverse: past_due keeps Pro for at most 14 days after the renewal
  // failed (migration 347), while Stripe may go on retrying. Past that,
  // "update your payment method to keep Pro" promised access that had ended.
  if (key === 'past_due' && accessStillOpen === false) return learnErrors.billing.unpaid;
  switch (key) {
    case 'past_due':
      return learnErrors.billing.pastDue;
    case 'unpaid':
      return learnErrors.billing.unpaid;
    case 'incomplete':
      return learnErrors.billing.incomplete;
    case 'incomplete_expired':
      return learnErrors.billing.incompleteExpired;
    case 'paused':
      return learnErrors.billing.paused;
    default:
      return null;
  }
}

/** The plan period whose charge was fully refunded (`/api/billing/me`). */
export interface PlanRefund {
  /** End of the refunded period: when Stripe renews, and charges, unless cancelled. */
  periodEnd: string;
  /** The plan is already set to end, so nothing more will be charged. */
  cancelled?: boolean;
}

/**
 * `refunded_period_end` from a `/api/billing/me` payload, or null. Read loosely:
 * the shared payload type does not name the field yet.
 */
export function refundedPeriodEnd(me: unknown): string | null {
  if (!me || typeof me !== 'object') return null;
  const value = (me as { refunded_period_end?: unknown }).refunded_period_end;
  if (typeof value !== 'string' || !value.trim()) return null;
  return Number.isNaN(new Date(value).getTime()) ? null : value;
}

/** What a member whose current period was refunded is told instead of dunning copy. */
export function refundedPlanMessage(refund: PlanRefund): string {
  const lead = 'This billing period was refunded, so Pro is switched off.';
  if (refund.cancelled) {
    return `${lead} Your plan is cancelled and will not charge again.`;
  }
  const end = new Date(refund.periodEnd);
  const when = Number.isNaN(end.getTime())
    ? 'at the end of this billing period'
    : `on ${end.toLocaleDateString(undefined, LONG_DATE)}`;
  return `${lead} Your plan is still set to renew ${when} and will charge again unless you cancel it in Manage billing.`;
}

/**
 * True when Manage Billing should open the Stripe portal.
 *
 * Plan/status alone is not enough: admin comps and unfinished checkouts can
 * look paid while no `cus_` exists, and portal then 409s. Require
 * `portal_available` from `/api/billing/me`.
 */
export function canManageBilling(
  checkoutEnabled: boolean,
  planId: string | null | undefined,
  subscriptionStatus: string | null | undefined,
  portalAvailable?: boolean | null,
): boolean {
  if (!checkoutEnabled || !portalAvailable) return false;
  return hasBillingRelationship(planId, subscriptionStatus);
}

/**
 * Whether a "Cancel plan" step makes sense: a subscription that is running
 * (or being collected for). A cancelled or ended plan has nothing to cancel.
 */
export function cancelOffered(subscriptionStatus: string | null | undefined): boolean {
  switch ((subscriptionStatus ?? '').toLowerCase()) {
    case 'active':
    case 'trialing':
    case 'past_due':
    case 'unpaid':
      return true;
    default:
      return false;
  }
}

const LONG_DATE: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' };

/**
 * "Cancels on Dec 1, 2026" for a running plan the member already cancelled, or
 * null while it renews.
 *
 * Cancelling in the Stripe portal does not end a subscription: it stays active
 * until the paid period runs out. Without this the page read that member as an
 * ordinary renewing plan and offered "Cancel plan" again.
 */
export function scheduledCancellationLabel(
  subscriptionStatus: string | null | undefined,
  cancelAt: string | null | undefined,
  cancelAtPeriodEnd?: boolean | null,
): string | null {
  if (!cancelOffered(subscriptionStatus)) return null;
  const end = cancelAt ? new Date(cancelAt) : null;
  if (end && !Number.isNaN(end.getTime())) {
    return `Cancels on ${end.toLocaleDateString(undefined, LONG_DATE)}`;
  }
  return cancelAtPeriodEnd ? 'Cancels at the end of this billing period' : null;
}

/**
 * A gift or admin grant (`comp`): access with no Stripe subscription behind
 * it. There is no portal to open and nothing to cancel — it ends on its own.
 */
export function isIncludedAccess(subscriptionStatus: string | null | undefined): boolean {
  return (subscriptionStatus ?? '').trim().toLowerCase() === 'comp';
}

type CompanySeat = { company_access_until?: string | null | undefined } | null | undefined;

/** Whether a company pays for this account's Pro right now, by whichever read has answered. */
export function companySeatLive(me: CompanySeat, profile?: CompanySeat): boolean {
  const until = me ? me.company_access_until : profile?.company_access_until;
  return Date.parse(until ?? '') > Date.now();
}

/** Whether this account has anything to manage at all — paid plan or live Stripe status. */
export function hasBillingRelationship(
  planId: string | null | undefined,
  subscriptionStatus: string | null | undefined,
): boolean {
  const status = subscriptionStatus || '';
  const hasBillableStatus = Boolean(status) && status !== 'none';
  return (Boolean(planId) && planId !== 'free') || hasBillableStatus;
}

/**
 * Whether the promo-code field belongs on the billing page: the member holds no
 * live paid or included plan, and no Stripe subscription that would refuse a
 * new checkout (the same statuses the server's double-subscription guard
 * refuses).
 *
 * Not `!hasBillingRelationship`: a gift that lapsed keeps
 * `subscription_status: 'comp'`, which hid the field from a member who is back
 * on Free and is exactly who a promo code is for. A cancelled subscription
 * leaves nothing in the way either.
 */
export function promoCodeOffered(
  effectivePlanId: string | null | undefined,
  subscriptionStatus: string | null | undefined,
): boolean {
  if ((effectivePlanId || 'free') !== 'free') return false;
  switch ((subscriptionStatus ?? '').trim().toLowerCase()) {
    case 'active':
    case 'trialing':
    case 'past_due':
    case 'unpaid':
      return false;
    default:
      return true;
  }
}

/**
 * Fallback copy for a subscriber the Stripe portal is not reachable for — either
 * checkout is switched off or `/api/billing/me` reported no portal.
 *
 * Someone paying us must always be able to see how to stop paying us. Rendering
 * nothing at all in this state left active subscribers with no cancel path and no
 * explanation, which is the worst version of this screen.
 */
export function manageUnavailableNotice(
  canManage: boolean,
  planId: string | null | undefined,
  subscriptionStatus: string | null | undefined,
): string | null {
  if (
    canManage ||
    isIncludedAccess(subscriptionStatus) ||
    !hasBillingRelationship(planId, subscriptionStatus)
  ) {
    return null;
  }
  return 'The billing portal is not reachable right now. To cancel or change your subscription, email us and we will handle it:';
}

/**
 * Status line copy.
 *
 * These are Stripe's subscription-status enum values, which are internal tokens:
 * a subscriber shown "Status: past_due" or "Status: none" is being handed a
 * machine identifier and left to guess. Every value gets a plain-language label;
 * an enum value we do not know about is the only case that still shows through,
 * and it is normalized rather than printed raw.
 */
const SUBSCRIPTION_STATUS_LABELS: Readonly<Record<string, string>> = {
  none: 'No subscription',
  active: 'Active',
  // Not a Stripe status. Gifts and admin grants both land here, and "Comp"
  // is the column name, not something a learner can act on.
  comp: 'Included',
  past_due: 'Payment failed',
  unpaid: 'Payment failed',
  canceled: 'Canceled',
  cancelled: 'Canceled',
  incomplete: 'Payment not finished',
  incomplete_expired: 'Checkout expired',
  paused: 'Paused',
};

export function subscriptionStatusLabel(
  status: string | null | undefined,
  periodEnd?: string | null,
  now: Date = new Date(),
): string {
  if (isIncludedAccess(status)) {
    // The end date is the one fact a gifted member needs: nothing renews.
    const end = periodEnd ? new Date(periodEnd) : null;
    if (!end || Number.isNaN(end.getTime())) return 'Included';
    // Nothing clears a lapsed gift's status, so "ends" would be a past date
    // beside a plan that already reads Free.
    if (end.getTime() <= now.getTime()) {
      return `Included access ended ${end.toLocaleDateString(undefined, LONG_DATE)}`;
    }
    return `Included · no charge, ends ${end.toLocaleDateString(undefined, LONG_DATE)}`;
  }
  if (status !== 'trialing') {
    const key = (status || 'none').trim().toLowerCase();
    return (
      SUBSCRIPTION_STATUS_LABELS[key] ??
      // Unknown enum value: title-case it rather than print `some_new_state`.
      key.replace(/[_-]+/g, ' ').replace(/^./, (c) => c.toUpperCase())
    );
  }
  // 'trialing' is the one status a subscriber both sees often and cannot decode —
  // show it as the free trial it is, with the date the card is first charged.
  const end = periodEnd ? new Date(periodEnd) : null;
  if (!end || Number.isNaN(end.getTime())) return 'Free trial';
  return `Free trial · first charge ${end.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  })}`;
}

/**
 * Copy for a trial that is about to convert, or null when there is nothing to
 * say yet.
 *
 * The trial notice deliberately does not wait for the last day. Stripe's
 * `customer.subscription.trial_will_end` webhook (which now emails) fires three
 * days out; this is the in-app half of the same warning, so someone who never
 * opens that email still sees it where they are already standing.
 *
 * Only trialing subscriptions produce copy: telling a paying subscriber their
 * "trial" is ending would be false, and telling a free account anything about a
 * trial they never started is noise.
 */
export function trialEndingNotice(
  status: string | null | undefined,
  periodEnd: string | null | undefined,
  now: Date = new Date(),
  cancelled = false,
): string | null {
  if (status !== 'trialing' || !periodEnd) return null;
  const end = new Date(periodEnd);
  if (Number.isNaN(end.getTime())) return null;
  if (end.getTime() - now.getTime() <= 0) return null;
  // Count local calendar days, not 24-hour blocks: at 23:00 a trial ending
  // 22:00 tomorrow is 23h away, and flooring that announced "today" for a
  // charge that lands tomorrow. The date is named too so the day is never a
  // matter of rounding.
  const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const daysLeft = Math.round((dayStart(end) - dayStart(now)) / 86_400_000);
  if (daysLeft > 3) return null;
  const relative = daysLeft === 0 ? 'today' : daysLeft === 1 ? 'tomorrow' : `in ${daysLeft} days`;
  const when = `${relative} (${end.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })})`;
  // "Charged unless you cancel" told someone who already cancelled that money
  // was about to move.
  if (cancelled) {
    return `Your free trial ends ${when}. You already cancelled, so your card will not be charged — resume before then to keep your plan.`;
  }
  return `Your free trial ends ${when}. Your card is charged then unless you cancel — canceling now still leaves you full access until the trial runs out.`;
}
