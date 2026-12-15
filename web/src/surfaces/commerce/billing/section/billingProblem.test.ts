import { describe, expect, it } from 'vitest';
import {
  billingProblemMessage,
  canManageBilling,
  manageUnavailableNotice,
  promoCodeOffered,
  refundedPeriodEnd,
  refundedPlanMessage,
  scheduledCancellationLabel,
  subscriptionStatusLabel,
} from './billingStatus';
import { learnErrors } from '@/lib/errors/learnErrors';

describe('billingProblemMessage', () => {
  it('warns a subscriber whose renewal failed, and says access has not ended yet', () => {
    const message = billingProblemMessage('past_due');
    expect(message).toBe(learnErrors.billing.pastDue);
    // The reassurance is the point: a subscriber who believes Pro is already
    // gone cancels instead of updating the card Stripe is still retrying.
    expect(message).toMatch(/retry/i);
  });

  it('tells an unpaid subscriber that features are already off', () => {
    expect(billingProblemMessage('unpaid')).toBe(learnErrors.billing.unpaid);
  });

  it('does not say access has ended while an unpaid period is still open', () => {
    expect(billingProblemMessage('unpaid', true)).toBe(learnErrors.billing.pastDue);
    expect(billingProblemMessage('past_due', true)).toBe(learnErrors.billing.pastDue);
  });

  it('says Pro is off once a failed renewal outlasts its 14-day grace', () => {
    // Stripe can keep retrying past the grace; "update to keep Pro" would
    // promise access the account no longer has.
    expect(billingProblemMessage('past_due', false)).toBe(learnErrors.billing.unpaid);
    expect(billingProblemMessage('past_due', false)).toMatch(/switched off/);
  });

  it('stays silent for every healthy state', () => {
    for (const status of ['active', 'trialing', 'none', '']) {
      expect(billingProblemMessage(status), `warned on healthy status "${status}"`).toBeNull();
    }
    expect(billingProblemMessage(null)).toBeNull();
    expect(billingProblemMessage(undefined)).toBeNull();
  });

  it('tells a subscriber how to finish or resume a stuck Stripe state', () => {
    expect(billingProblemMessage('incomplete')).toBe(learnErrors.billing.incomplete);
    expect(billingProblemMessage('incomplete_expired')).toBe(learnErrors.billing.incompleteExpired);
    expect(billingProblemMessage('paused')).toBe(learnErrors.billing.paused);
  });

  it('stays silent for Stripe statuses this UI has no advice for', () => {
    // Stripe keeps adding statuses. Defaulting to a scary banner would fire on
    // states that need no user action at all.
    for (const status of ['canceled', 'future']) {
      expect(billingProblemMessage(status), `warned on "${status}"`).toBeNull();
    }
  });

  it('never claims a card problem without telling the reader what to do', () => {
    for (const status of ['past_due', 'unpaid']) {
      expect(billingProblemMessage(status)).toMatch(/payment method/i);
    }
  });

  it('tells an unfinished checkout what to do next', () => {
    expect(billingProblemMessage('incomplete')).toMatch(/manage billing/i);
    expect(billingProblemMessage('incomplete_expired')).toMatch(/checkout/i);
    expect(billingProblemMessage('paused')).toMatch(/manage billing/i);
  });

  it('says refunded, not failed payment, for a refunded period', () => {
    // A full refund records past_due so access ends. "Update your payment
    // method" sent the member to fix a card that never failed.
    const refund = { periodEnd: '2026-12-01T10:31:00Z' };
    for (const status of ['past_due', 'unpaid']) {
      for (const open of [true, false, undefined]) {
        const message = billingProblemMessage(status, open, refund);
        expect(message).toMatch(/refunded/i);
        expect(message).not.toMatch(/payment method|failed/i);
      }
    }
    expect(billingProblemMessage('past_due', false, refund)).toMatch(/renew/i);
    expect(billingProblemMessage('active', true, refund)).toBeNull();
  });

  it('tells a refunded member who already cancelled that nothing more is charged', () => {
    const message = refundedPlanMessage({ periodEnd: '2026-12-01T10:31:00Z', cancelled: true });
    expect(message).toMatch(/will not charge again/);
    expect(message).not.toMatch(/renew/);
  });
});

describe('refundedPeriodEnd', () => {
  it('reads the refunded period end from the billing payload', () => {
    expect(refundedPeriodEnd({ refunded_period_end: '2026-12-01T10:31:00Z' })).toBe(
      '2026-12-01T10:31:00Z',
    );
  });

  it('is null when the payload carries no usable refund', () => {
    expect(refundedPeriodEnd(null)).toBeNull();
    expect(refundedPeriodEnd(undefined)).toBeNull();
    expect(refundedPeriodEnd({})).toBeNull();
    expect(refundedPeriodEnd({ refunded_period_end: null })).toBeNull();
    expect(refundedPeriodEnd({ refunded_period_end: 'not a date' })).toBeNull();
  });
});

describe('canManageBilling', () => {
  it('hides Manage for free accounts whose status is the DB default "none"', () => {
    // Regression: !!'none' is true, which used to render Manage → portal 400.
    expect(canManageBilling(true, 'free', 'none', true)).toBe(false);
    expect(canManageBilling(true, 'free', null, true)).toBe(false);
    expect(canManageBilling(true, 'free', '', true)).toBe(false);
  });

  it('shows Manage only when Stripe has a customer on file', () => {
    expect(canManageBilling(true, 'pro', 'active', true)).toBe(true);
    expect(canManageBilling(true, 'free', 'past_due', true)).toBe(true);
    // Paid-looking plan without cus_ (admin comp / unfinished checkout) must
    // not offer Manage — portal would 409.
    expect(canManageBilling(true, 'pro', 'none', false)).toBe(false);
    expect(canManageBilling(true, 'pro', 'active', false)).toBe(false);
    expect(canManageBilling(true, 'pro', 'active', null)).toBe(false);
    expect(canManageBilling(true, 'pro', 'active', undefined)).toBe(false);
  });

  it('stays off when checkout is disabled', () => {
    expect(canManageBilling(false, 'pro', 'active', true)).toBe(false);
  });
});

describe('subscriptionStatusLabel', () => {
  it('turns trialing into free-trial copy with the first charge date', () => {
    const label = subscriptionStatusLabel('trialing', '2026-08-17T00:00:00Z');
    expect(label).toMatch(/^Free trial · first charge /);
  });

  it('degrades to plain trial copy when the period end is missing or junk', () => {
    expect(subscriptionStatusLabel('trialing', null)).toBe('Free trial');
    expect(subscriptionStatusLabel('trialing', 'not-a-date')).toBe('Free trial');
  });

  it('renders every other status in plain language, never the Stripe enum', () => {
    expect(subscriptionStatusLabel('active', '2026-08-17T00:00:00Z')).toBe('Active');
    expect(subscriptionStatusLabel('comp', null)).toBe('Included');
    expect(subscriptionStatusLabel('past_due', null)).toBe('Payment failed');
    expect(subscriptionStatusLabel('incomplete_expired', null)).toBe('Checkout expired');
    expect(subscriptionStatusLabel(null, null)).toBe('No subscription');
  });

  it('gives a gift its end date and says nothing is charged', () => {
    expect(subscriptionStatusLabel('comp', '2027-03-03T12:00:00Z')).toMatch(
      /^Included · no charge, ends .*2027/,
    );
    expect(subscriptionStatusLabel('comp', 'not-a-date')).toBe('Included');
  });

  it('says a gift that lapsed has ended rather than giving it a past end date', () => {
    const now = new Date('2026-11-01T00:00:00Z');
    expect(subscriptionStatusLabel('comp', '2026-10-01T12:00:00Z', now)).toMatch(
      /^Included access ended .*2026/,
    );
    expect(subscriptionStatusLabel('comp', '2026-12-01T12:00:00Z', now)).toMatch(
      /^Included · no charge, ends /,
    );
  });

  it('title-cases an unknown status rather than printing a raw token', () => {
    expect(subscriptionStatusLabel('some_new_state', null)).toBe('Some new state');
  });
});

describe('manageUnavailableNotice', () => {
  it('gives a subscriber a cancel path when the portal is unreachable', () => {
    // Checkout switched off, or `/api/billing/me` reporting no portal, used to
    // render nothing at all — an active subscriber with no way to stop paying.
    expect(manageUnavailableNotice(false, 'pro', 'active')).toMatch(/cancel/i);
    expect(manageUnavailableNotice(false, 'free', 'past_due')).toMatch(/cancel/i);
  });

  it('says nothing when the portal works, or when there is nothing to cancel', () => {
    expect(manageUnavailableNotice(true, 'pro', 'active')).toBeNull();
    expect(manageUnavailableNotice(false, 'free', 'none')).toBeNull();
    expect(manageUnavailableNotice(false, null, null)).toBeNull();
  });

  it('does not send a gifted member to support to cancel a subscription they do not have', () => {
    expect(manageUnavailableNotice(false, 'pro', 'comp')).toBeNull();
  });
});

describe('scheduledCancellationLabel', () => {
  it('gives a running plan that was cancelled its end date', () => {
    const ends = new Date('2026-12-01T10:31:00Z').toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    expect(scheduledCancellationLabel('active', '2026-12-01T10:31:00Z', true)).toBe(
      `Cancels on ${ends}`,
    );
    expect(scheduledCancellationLabel('trialing', '2026-12-01T10:31:00Z', false)).toBe(
      `Cancels on ${ends}`,
    );
    expect(scheduledCancellationLabel('past_due', null, true)).toBe(
      'Cancels at the end of this billing period',
    );
  });

  it('says nothing for a renewing, ended or gifted plan', () => {
    expect(scheduledCancellationLabel('active', null, false)).toBeNull();
    expect(scheduledCancellationLabel('active', undefined, undefined)).toBeNull();
    expect(scheduledCancellationLabel('canceled', '2026-12-01T10:31:00Z', true)).toBeNull();
    expect(scheduledCancellationLabel('comp', '2026-12-01T10:31:00Z', true)).toBeNull();
    expect(scheduledCancellationLabel('none', null, true)).toBeNull();
  });
});

describe('promoCodeOffered', () => {
  it('offers a promo code to a member whose gift lapsed', () => {
    // The plan resolved to Free but the status still says comp.
    expect(promoCodeOffered('free', 'comp')).toBe(true);
  });

  it('offers it on Free and after a cancelled or never-started subscription', () => {
    for (const status of [null, 'none', 'canceled', 'incomplete_expired']) {
      expect(promoCodeOffered('free', status)).toBe(true);
    }
  });

  it('withholds it from live paid or included access', () => {
    expect(promoCodeOffered('pro', 'active')).toBe(false);
    expect(promoCodeOffered('pro', 'comp')).toBe(false);
    expect(promoCodeOffered('pro', 'past_due')).toBe(false);
  });

  it('withholds it while a Stripe subscription would refuse a new checkout', () => {
    // past_due past its grace reads as Free, but the subscription is still on file.
    expect(promoCodeOffered('free', 'past_due')).toBe(false);
    expect(promoCodeOffered('free', 'unpaid')).toBe(false);
  });
});
