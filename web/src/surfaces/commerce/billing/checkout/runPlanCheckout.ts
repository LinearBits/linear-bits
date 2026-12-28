import { learnErrors } from '@/lib/errors/learnErrors';
import { currentAcquisitionCampaign } from '@/lib/analytics/acquisitionCampaign';
import { track } from '@/lib/analytics/track';
import { trackGa4Ecommerce } from '@/lib/analytics/ga4Ecommerce';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { minorToMajor } from '@linearbits/shared/billing/money';
import { startCheckout, type PurchasablePlanId } from '@/platform';
import { isTrustedBillingRedirect } from './billingRedirectUrl';
import { clearPendingPremiumAction } from './pendingPremiumAction';
import type { CheckoutPresentation, EmbeddedCheckoutApi } from './embeddedCheckoutContext';
import type { BillingCycle } from '../cards/PlanCard';
import type { BillingPriceBook } from '@linearbits/shared/billing/types';
import {
  clearPendingPlanPurchaseAnalytics,
  storePendingPlanPurchaseAnalytics,
} from '@/store/billing/pendingPurchaseAnalytics';

export type PlanCheckoutOutcome =
  { ok: true } | { ok: false; error: string; reason?: 'pricing_changed' | 'promo_rejected' };

export interface PlanCheckoutPromo {
  /** The code to send for this plan and interval, or null when none applies. */
  codeFor: (planId: string, interval: BillingCycle) => string | null;
  /** A parked code is still being checked: a queued checkout waits for the answer. */
  pending: boolean;
  /** Billing refused the code when the session was created (422). */
  onRejected: (message: string) => void;
}

/** Shown beside the plan cards when checkout refused a code; the field says why. */
export const PROMO_REJECTED_NOTICE =
  'The promo code was not applied, so checkout did not open. Nothing was charged.';

/** A queued checkout whose code no longer applies after sign-in is not resumed at full price. */
export const PROMO_DROPPED_NOTICE =
  'Your promo code does not apply to this account, so checkout did not open. Check the price and choose a plan again.';

/** A queued trial checkout whose signed-in account already spent its trial is not resumed at full price. */
export const TRIAL_DROPPED_NOTICE =
  'This account has already used its free trial, so checkout did not open. Check the price and choose a plan again.';

/**
 * One plan checkout attempt, from `startCheckout` to Stripe on screen.
 */
export async function runPlanCheckout(
  plan: PurchasablePlanId,
  interval: BillingCycle,
  attemptKey: string,
  embedded: EmbeddedCheckoutApi | null,
  presentation?: CheckoutPresentation,
  returnUrls?: { success_url?: string; cancel_url?: string },
  expectedPriceBook: BillingPriceBook = 'standard',
  hold?: () => boolean,
  profileId?: string | null,
  promoCode?: string | null,
): Promise<PlanCheckoutOutcome> {
  const intent = `${plan}:${interval}:${expectedPriceBook}`;
  clearPendingPlanPurchaseAnalytics();
  let purchaseContextStored = false;
  if (hold?.()) {
    return {
      ok: false,
      error: 'We could not confirm your plan just now. Nothing was charged.',
    };
  }
  try {
    const args = [
      plan,
      interval,
      returnUrls,
      attemptKey,
      expectedPriceBook,
      currentAcquisitionCampaign() ?? undefined,
    ] as const;
    const quote =
      typeof presentation?.priceCents === 'number'
        ? { priceCents: presentation.priceCents, currency: presentation.currency }
        : undefined;
    const res = await startCheckout(...args, promoCode ?? undefined, quote);
    if (!res.ok && res.status === 422 && promoCode) {
      return {
        ok: false,
        error: res.error.trim() || 'That promo code can no longer be used.',
        reason: 'promo_rejected',
      };
    }
    if (!res.ok) {
      const pricingChanged = res.status === 409 && /pricing[\s_-]*changed/i.test(res.error.trim());
      return {
        ok: false,
        error: pricingChanged
          ? learnErrors.billing.pricingChanged
          : res.status === 409
            ? learnErrors.billing.alreadySubscribed
            : learnErrors.billing.checkoutFailed,
        ...(pricingChanged ? { reason: 'pricing_changed' as const } : {}),
      };
    }
    const clientSecret = res.data?.client_secret?.trim() ?? '';
    const hostedUrl = res.data?.url?.trim() ?? '';
    if (!clientSecret && !hostedUrl) {
      reportCrash(new Error('Checkout session returned no client secret or URL'), {
        where: 'plan-checkout',
        extra: { plan: intent, status: res.status },
      });
      return { ok: false, error: learnErrors.billing.checkoutFailed };
    }
    if (hold?.()) {
      return {
        ok: false,
        error: 'We could not confirm your plan just now. Nothing was charged.',
      };
    }
    if (clientSecret && embedded && embedded.open(clientSecret, presentation) === false) {
      return {
        ok: false,
        error: 'We could not confirm your plan just now. Nothing was charged.',
      };
    }
    if ((!clientSecret || !embedded) && !isTrustedBillingRedirect(hostedUrl)) {
      return { ok: false, error: learnErrors.billing.checkoutFailed };
    }
    storePendingPlanPurchaseAnalytics(
      plan,
      interval,
      expectedPriceBook,
      presentation?.currency ?? 'usd',
      profileId,
    );
    purchaseContextStored = true;
    if (!returnUrls) clearPendingPremiumAction();
    const currency = presentation?.currency ?? 'usd';
    const majorPrice = quote ? minorToMajor(quote.priceCents, currency) : undefined;
    track('checkout_start', {
      plan: `${plan}:${interval}`,
      price_book: expectedPriceBook,
      ...(presentation?.currency.toLowerCase() === 'usd' ? { currency: 'usd' as const } : {}),
    });
    trackGa4Ecommerce('begin_checkout', {
      currency,
      ...(majorPrice !== undefined ? { value: majorPrice } : {}),
      ...(promoCode ? { coupon: promoCode } : {}),
      items: [
        {
          item_id: `${plan}:${interval}`,
          item_name: presentation?.planName ?? plan,
          item_category: expectedPriceBook,
          item_variant: interval,
          ...(majorPrice !== undefined ? { price: majorPrice } : {}),
        },
      ],
    });
    if (clientSecret && embedded) {
      return { ok: true };
    }
    if (hostedUrl) {
      window.location.assign(hostedUrl);
      return { ok: true };
    }
    return { ok: false, error: learnErrors.billing.checkoutFailed };
  } catch (err) {
    if (purchaseContextStored) clearPendingPlanPurchaseAnalytics();
    reportCrash(err, {
      where: 'plan-checkout-crash',
      extra: { plan: intent, embedded: Boolean(embedded) },
    });
    return { ok: false, error: learnErrors.billing.checkoutFailed };
  }
}
