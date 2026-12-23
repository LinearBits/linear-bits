import { STORAGE_KEYS } from '@/store/storageKeys';
import type { CheckoutPriceQuote } from '@/platform/api/billingApi';
import { purchasablePlanId, type PurchasablePlanId } from '@/platform';
import type { BillingCycle } from '../cards/PlanCard';
import { planCurrencyForCycle, type PricingPlan } from '../catalog/pricingCatalog';
import type { BillingPriceBook } from '@linearbits/shared/billing/types';

export const PENDING_CHECKOUT_VERSION = 4;

export type PendingCheckout = {
  planId: string;
  planName: string;
  cycle: BillingCycle;
  priceBook: BillingPriceBook;
  quote: CheckoutPriceQuote;
  returnRoute: string;
  accountId?: string;
  fallbackPlan?: PricingPlan;
  /** The promo code the visitor chose with; resuming without it would sell full price. */
  promoCode?: string;
  /** True when the visitor clicked a CTA that promised a plan free trial. */
  hadTrial?: boolean;
};

type StoredCheckoutIntent = {
  v: typeof PENDING_CHECKOUT_VERSION;
  planId: PurchasablePlanId;
  cycle: BillingCycle;
  priceBook: BillingPriceBook;
  quote: CheckoutPriceQuote;
  returnRoute: string;
  accountId?: string;
  promoCode?: string;
  hadTrial?: boolean;
};

/**
 * The interval Stripe will actually charge.
 */
export function checkoutInterval(plan: PricingPlan, cycle: BillingCycle): BillingCycle {
  return plan.cyclePriceCents[cycle] ? cycle : 'month';
}

export function planPriceBook(plan: PricingPlan): BillingPriceBook {
  return plan.priceBook ?? 'standard';
}

export function busyKey(plan: PricingPlan, cycle: BillingCycle): string {
  return `${plan.id}:${checkoutInterval(plan, cycle)}:${planPriceBook(plan)}`;
}

export function checkoutPriceQuote(plan: PricingPlan, interval: BillingCycle): CheckoutPriceQuote {
  return {
    priceCents: plan.cyclePriceCents[interval] ?? plan.priceCents,
    currency: planCurrencyForCycle(plan, interval)?.trim().toLowerCase() || 'usd',
  };
}

export function sameCheckoutPrice(first: CheckoutPriceQuote, second: CheckoutPriceQuote): boolean {
  return first.priceCents === second.priceCents && first.currency === second.currency;
}

export function checkoutReturnRoute(): string | null {
  if (typeof window === 'undefined') return null;
  const url = new URL(window.location.href);
  url.searchParams.delete('auth');
  url.searchParams.delete('auth_error');
  const route = `${url.pathname}${url.search}${url.hash}`;
  return route.startsWith('/') && !route.startsWith('//') ? route : null;
}

export function clearStoredCheckoutIntent(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT);
  } catch {
    // Storage is best-effort; the in-memory queue still supports non-OAuth sign-in.
  }
}

export function storeCheckoutIntent(pending: PendingCheckout): void {
  const planId = purchasablePlanId(pending.planId);
  const returnRoute = checkoutReturnRoute();
  if (!planId || planId !== pending.planId || !returnRoute || pending.returnRoute !== returnRoute) {
    clearStoredCheckoutIntent();
    return;
  }
  const value: StoredCheckoutIntent = {
    v: PENDING_CHECKOUT_VERSION,
    planId,
    cycle: pending.cycle,
    priceBook: pending.priceBook,
    quote: pending.quote,
    returnRoute,
    ...(pending.accountId ? { accountId: pending.accountId } : {}),
    ...(pending.promoCode ? { promoCode: pending.promoCode } : {}),
    ...(pending.hadTrial ? { hadTrial: true } : {}),
  };
  try {
    window.sessionStorage.setItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT, JSON.stringify(value));
  } catch {
    // Storage is best-effort; the in-memory queue still supports non-OAuth sign-in.
  }
}

export function readStoredCheckoutIntent(): Omit<
  PendingCheckout,
  'planName' | 'fallbackPlan'
> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object') {
      clearStoredCheckoutIntent();
      return null;
    }
    const candidate = value as Partial<StoredCheckoutIntent>;
    const planId =
      typeof candidate.planId === 'string' ? purchasablePlanId(candidate.planId) : null;
    const cycle = candidate.cycle;
    const priceBook = candidate.priceBook;
    const quote = candidate.quote;
    const returnRoute = checkoutReturnRoute();
    if (
      candidate.v !== PENDING_CHECKOUT_VERSION ||
      !planId ||
      planId !== candidate.planId ||
      (cycle !== 'week' && cycle !== 'month' && cycle !== 'year') ||
      (priceBook !== 'standard' && priceBook !== 'access') ||
      !quote ||
      !Number.isSafeInteger(quote.priceCents) ||
      quote.priceCents <= 0 ||
      typeof quote.currency !== 'string' ||
      !/^[a-z]{3}$/.test(quote.currency) ||
      (candidate.accountId !== undefined &&
        (typeof candidate.accountId !== 'string' || !candidate.accountId.trim())) ||
      !returnRoute ||
      candidate.returnRoute !== returnRoute
    ) {
      clearStoredCheckoutIntent();
      return null;
    }
    return {
      planId,
      cycle,
      priceBook,
      quote,
      returnRoute,
      ...(candidate.accountId ? { accountId: candidate.accountId } : {}),
      ...(typeof candidate.promoCode === 'string' && candidate.promoCode
        ? { promoCode: candidate.promoCode }
        : {}),
      ...(candidate.hadTrial === true ? { hadTrial: true } : {}),
    };
  } catch {
    clearStoredCheckoutIntent();
    return null;
  }
}
