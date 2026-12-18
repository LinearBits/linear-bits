import { useCallback, useEffect, useRef, useState } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { learnErrors } from '@/lib/errors/learnErrors';
import { currentAcquisitionCampaign } from '@/lib/analytics/acquisitionCampaign';
import { track } from '@/lib/analytics/track';
import { trackGa4Ecommerce } from '@/lib/analytics/ga4Ecommerce';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { minorToMajor } from '@/lib/utils/currencyMinorUnits';
import { STORAGE_KEYS } from '@/store/storageKeys';
import type { CheckoutPriceQuote } from '@/platform/api/billingApi';
import {
  createCheckoutAttemptKey,
  effectivePlanId,
  planHeldDuringOutage,
  normalizePlanId,
  purchasablePlanId,
  startCheckout,
  type PlanId,
  type PurchasablePlanId,
} from '@/platform';
import { STAFF_VIEW_UPGRADE_NOTICE, staffAccess, staffIdentity } from '@/store/billing/staffAccess';
import { isTrustedBillingRedirect } from './billingRedirectUrl';
import { clearPendingPremiumAction } from './pendingPremiumAction';
import { useAuthOptional } from '@/platform/session/authContext';
import { promptSignIn } from '@/shell/auth/authEvents';
import {
  useOptionalEmbeddedCheckout,
  type CheckoutPresentation,
  type EmbeddedCheckoutApi,
} from './embeddedCheckoutContext';
import type { BillingCycle } from '../cards/PlanCard';
import { planCurrencyForCycle, type PricingPlan } from '../catalog/pricingCatalog';
import type { BillingPriceBook } from '@linearbits/shared/billing/types';
import {
  clearPendingPlanPurchaseAnalytics,
  storePendingPlanPurchaseAnalytics,
} from '@/store/billing/pendingPurchaseAnalytics';

export interface PlanCheckout {
  signedIn: boolean;
  /** Plan the visitor is actually entitled to right now ('free' when signed out). */
  currentPlan: PlanId;
  /**
   * Platform admin: full access without a paid membership. Checkout must not
   * start, and pricing copy must not call this a Pro plan.
   */
  staffAccess: boolean;
  /** `/api/billing/me` failed. Paid checkout stays shut until it answers. */
  billingUnreadable: boolean;
  busyPlan: string | null;
  error: string | null;
  /** Set while a signed-out visitor has a plan queued behind the sign-in popover. */
  pendingPlanName: string | null;
  select: (plan: PricingPlan, cycle: BillingCycle) => void;
  /**
   * Whether this card's CTA is the one awaiting Stripe.
   *
   * Prefer this over comparing `busyPlan` by hand: the key is built from the
   * interval actually charged, which is not the toggled cycle when a plan has no
   * annual price. Surfaces that rebuilt the key themselves showed no spinner at
   * all for a monthly-only plan while the year toggle was on.
   */
  isBusy: (plan: PricingPlan, cycle: BillingCycle) => boolean;
}

/**
 * The interval Stripe will actually charge.
 *
 * A cycle is only chargeable when the catalog priced it, and the catalog only
 * prices a cycle when the backend resolved a Stripe price for it. Falling back
 * to monthly here is the one safe direction: it is the cycle every paid plan
 * has. Never invent a price for a cycle the plan does not sell — the server
 * rejects that with ErrCycleNotConfigured rather than billing a different one.
 */
function checkoutInterval(plan: PricingPlan, cycle: BillingCycle): BillingCycle {
  return plan.cyclePriceCents[cycle] ? cycle : 'month';
}

function planPriceBook(plan: PricingPlan): BillingPriceBook {
  return plan.priceBook ?? 'standard';
}

function busyKey(plan: PricingPlan, cycle: BillingCycle): string {
  return `${plan.id}:${checkoutInterval(plan, cycle)}:${planPriceBook(plan)}`;
}

const PENDING_CHECKOUT_VERSION = 4;

function checkoutPriceQuote(plan: PricingPlan, interval: BillingCycle): CheckoutPriceQuote {
  return {
    priceCents: plan.cyclePriceCents[interval] ?? plan.priceCents,
    currency: planCurrencyForCycle(plan, interval)?.trim().toLowerCase() || 'usd',
  };
}

function sameCheckoutPrice(first: CheckoutPriceQuote, second: CheckoutPriceQuote): boolean {
  return first.priceCents === second.priceCents && first.currency === second.currency;
}

type PendingCheckout = {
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

function checkoutReturnRoute(): string | null {
  if (typeof window === 'undefined') return null;
  const url = new URL(window.location.href);
  url.searchParams.delete('auth');
  url.searchParams.delete('auth_error');
  const route = `${url.pathname}${url.search}${url.hash}`;
  return route.startsWith('/') && !route.startsWith('//') ? route : null;
}

function clearStoredCheckoutIntent(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT);
  } catch {
    // Storage is best-effort; the in-memory queue still supports non-OAuth sign-in.
  }
}

function storeCheckoutIntent(pending: PendingCheckout): void {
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

function readStoredCheckoutIntent(): Omit<PendingCheckout, 'planName' | 'fallbackPlan'> | null {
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

export type PlanCheckoutOutcome =
  | { ok: true }
  | { ok: false; error: string; reason?: 'pricing_changed' | 'promo_rejected' };

/**
 * A pricing surface's applied promo code, handed to {@link usePlanCheckout}.
 * Owned by `usePromoCode`; a surface without a promo field passes nothing and
 * checkout carries no code.
 */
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
 *
 * Every surface that sells a plan goes through here, so none of them can lose
 * the 409 → portal guidance, the contract-break report, or the checkout_start
 * measurement by rebuilding the call themselves.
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
  // A hold that is already true must not create a Stripe session. The check
  // after the response still covers a plan read that fails while this request
  // is in flight.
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
      // The code was valid when previewed but billing refused it now (used up,
      // expired, already redeemed on this account). Its sentence is the answer.
      return {
        ok: false,
        error: res.error.trim() || 'That promo code can no longer be used.',
        reason: 'promo_rejected',
      };
    }
    if (!res.ok) {
      const pricingChanged = res.status === 409 && /pricing[\s_-]*changed/i.test(res.error.trim());
      // 409 means a subscription is already on file (typically past_due), which
      // the portal fixes — blaming Stripe configuration sends them nowhere.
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
      // A 2xx session carrying neither handle is a backend contract break, so
      // every status check upstream waves it through and the visitor is left
      // with a generic failure no sink ever saw.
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
    // A purchase that carries no return route is not finishing a locked
    // action. One saved earlier would otherwise replay after it.
    if (!returnUrls) clearPendingPremiumAction();
    const currency = presentation?.currency ?? 'usd';
    const majorPrice = quote ? minorToMajor(quote.priceCents, currency) : undefined;
    // Fired here rather than on button press: this is the point the visitor
    // actually reaches Stripe, so checkout_start ÷ purchase is a real
    // conversion rate and not diluted by unsellable plans and API failures.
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
    // Hosted redirect fallback (tests / mounts without EmbeddedCheckoutProvider).
    if (hostedUrl) {
      window.location.assign(hostedUrl);
      return { ok: true };
    }
    return { ok: false, error: learnErrors.billing.checkoutFailed };
  } catch (err) {
    if (purchaseContextStored) clearPendingPlanPurchaseAnalytics();
    // This catch spans much more than the API call — `track`, Stripe's embedded
    // `open` and the hosted redirect all sit inside it — and platformFetchResult
    // resolves its HTTP and network failures rather than throwing. So a throw
    // arriving here is an unreported client-side break that stops every purchase
    // behind one generic message.
    reportCrash(err, {
      where: 'plan-checkout-crash',
      extra: { plan: intent, embedded: Boolean(embedded) },
    });
    return { ok: false, error: learnErrors.billing.checkoutFailed };
  }
}

/**
 * Shared CTA behaviour for every pricing surface.
 *
 * A signed-out visitor is never routed away to /profile (the guest preview has
 * no billing section) — the sign-in popover is prompted in place and the chosen
 * plan is resumed into checkout as soon as the session lands.
 */
export function usePlanCheckout({
  onFree,
  plans,
  returnUrls,
  promo,
}: {
  onFree: () => void;
  /** Current live catalog rows, used to revalidate a guest's saved choice after sign-in. */
  plans?: readonly PricingPlan[];
  /** Optional verified-return route for a selling flow that owns its own completion screen. */
  returnUrls?: { success_url?: string; cancel_url?: string };
  /** The surface's applied promo code, when it shows a promo field. */
  promo?: PlanCheckoutPromo | null;
}): PlanCheckout {
  const auth = useAuthOptional();
  const embedded = useOptionalEmbeddedCheckout();
  const entitlements = useOptionalEntitlements();
  const refreshCatalog = entitlements?.refreshCatalog;
  const signedIn = !!auth?.profile && !auth.isAnonymous;
  const isStaff =
    entitlements?.accountMismatch !== true &&
    (staffAccess(auth?.profile?.is_admin) ||
      staffIdentity(auth?.profile) ||
      staffAccess(entitlements?.isAdmin) ||
      staffAccess(entitlements?.me?.is_admin) ||
      staffIdentity(entitlements?.me));
  const staffAccessRef = useRef(isStaff);
  staffAccessRef.current = isStaff;
  const impersonatingRef = useRef(false);
  impersonatingRef.current = auth?.impersonating === true;
  const accountIdRef = useRef(auth?.profile?.id ?? null);
  accountIdRef.current = auth?.profile?.id ?? null;
  // A failed /api/billing/me reads as Free so paid content stays shut. That
  // must not also open a second checkout for someone who may already pay.
  const billingUnreadableRef = useRef(false);
  billingUnreadableRef.current = entitlements?.meError === true;
  const planStillUnreadRef = useRef(false);
  planStillUnreadRef.current = planPayloadUnread(entitlements);
  // Prefer the provider's answer: it resolves `/api/billing/me`'s
  // `effective_plan_id`, which is the only place a comped or grandfathered plan
  // shows up. Deriving from plan_id/subscription_status alone reported those
  // accounts as 'free', so the pricing cards dropped their "Current plan" badge
  // and offered them checkout for a plan they already hold. Falls back to the
  // profile pair when the provider is absent (tests, embeds) or still loading.
  // Admins resolve to Pro on the server without a subscription — use the stored
  // plan so pricing never treats that bypass as a membership they bought.
  const profilePlan = effectivePlanId(
    auth?.profile?.plan_id,
    auth?.profile?.subscription_status,
    auth?.profile?.current_period_end,
  );
  // A missing payload fail-closes to Free, and so does the first paint before
  // billing answers. Using that Free took the Current plan badge off a
  // subscriber. A payload that is still here (a comp the profile does not
  // name) keeps the badge.
  const currentPlan: PlanId =
    !signedIn || entitlements?.accountMismatch
      ? 'free'
      : isStaff
        ? normalizePlanId(auth?.profile?.plan_id)
        : planHeldDuringOutage(
            entitlements?.meError === true || planStillUnreadRef.current,
            entitlements?.effectivePlanId,
            profilePlan,
          );

  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingCheckout | null>(() => {
    const restored = readStoredCheckoutIntent();
    if (!restored) return null;
    const restoredPlan = plans?.find((candidate) => candidate.id === restored.planId);
    return {
      ...restored,
      planName: restoredPlan?.name ?? restored.planId,
    };
  });
  const plansRef = useRef(plans);
  plansRef.current = plans;
  const returnUrlsRef = useRef(returnUrls);
  returnUrlsRef.current = returnUrls;
  const promoRef = useRef(promo);
  promoRef.current = promo;
  const promoPending = promo?.pending === true;
  // The code the visitor sees applied to this plan and cycle, kept with a
  // queued checkout so a resume after sign-in can tell whether it still holds.
  const promoFor = (plan: PricingPlan, cycle: BillingCycle): { promoCode?: string } => {
    const purchasable = purchasablePlanId(plan.id);
    const code = purchasable
      ? promoRef.current?.codeFor(purchasable, checkoutInterval(plan, cycle))
      : null;
    return code ? { promoCode: code } : {};
  };
  const trialFor = (plan: PricingPlan, cycle: BillingCycle): { hadTrial?: boolean } => {
    const interval = checkoutInterval(plan, cycle);
    return (plan.cycleTrialDays[interval] ?? plan.trialDays) > 0 ? { hadTrial: true } : {};
  };
  const checkoutInFlightRef = useRef(false);
  const checkoutAttemptRef = useRef<{
    intent: string;
    key: string;
    quote: CheckoutPriceQuote;
    promo?: string;
  } | null>(null);
  const autoResumeAttemptRef = useRef<string | null>(null);
  const onFreeRef = useRef(onFree);
  onFreeRef.current = onFree;

  const checkout = useCallback(
    async (plan: PricingPlan, cycle: BillingCycle) => {
      setError(null);
      if (impersonatingRef.current) {
        setError(STAFF_VIEW_UPGRADE_NOTICE);
        return false;
      }
      if (billingUnreadableRef.current) {
        setError('Billing could not be read just now. Nothing was charged.');
        return false;
      }
      if (planStillUnreadRef.current) return false;
      if (!plan.priceConfirmed) {
        setError(learnErrors.billing.checkoutFailed);
        return false;
      }
      // A plan id the API cannot sell (free, or a catalog entry this build predates)
      // used to be cast straight to 'starter' | 'pro' and posted anyway, so the
      // visitor got a generic checkout failure instead of an honest answer.
      const purchasablePlan = purchasablePlanId(plan.id);
      if (!purchasablePlan) {
        setError(learnErrors.billing.checkoutFailed);
        return false;
      }
      if (checkoutInFlightRef.current) return false;
      checkoutInFlightRef.current = true;
      const interval = checkoutInterval(plan, cycle);
      const accountIdAtStart = accountIdRef.current;
      const priceBook = planPriceBook(plan);
      const intent = `${purchasablePlan}:${interval}:${priceBook}`;
      const quote = checkoutPriceQuote(plan, interval);
      const promoCode = promoRef.current?.codeFor(purchasablePlan, interval) ?? null;
      // A code changes the Stripe session, so it needs its own idempotency key.
      const attempt =
        checkoutAttemptRef.current?.intent === intent &&
        sameCheckoutPrice(checkoutAttemptRef.current.quote, quote) &&
        (checkoutAttemptRef.current.promo ?? null) === promoCode
          ? checkoutAttemptRef.current
          : {
              intent,
              key: createCheckoutAttemptKey(),
              quote,
              ...(promoCode ? { promo: promoCode } : {}),
            };
      checkoutAttemptRef.current = attempt;
      setBusyPlan(intent);
      try {
        const outcome = await runPlanCheckout(
          purchasablePlan,
          interval,
          attempt.key,
          embedded,
          {
            planName: plan.name,
            interval,
            priceCents: quote.priceCents,
            // Per-cycle trial, exactly as PlanCard reads it: `trialDays` is the
            // month row's, so falling back to it can advertise a trial this
            // cycle does not sell — on the last screen before the charge, which
            // is the most expensive place to make a promise checkout won't keep.
            trialDays:
              entitlements?.me?.trial_eligible === false
                ? 0
                : (plan.cycleTrialDays[interval] ?? plan.trialDays),
            currency: quote.currency,
            priceBook,
            adaptivePricing: plan.adaptivePricing ?? false,
          },
          returnUrlsRef.current,
          priceBook,
          () =>
            billingUnreadableRef.current ||
            planStillUnreadRef.current ||
            accountIdRef.current !== accountIdAtStart,
          accountIdAtStart,
          promoCode,
        );
        if (!outcome.ok) {
          if (outcome.reason === 'promo_rejected') {
            if (checkoutAttemptRef.current?.key === attempt.key) checkoutAttemptRef.current = null;
            promoRef.current?.onRejected(outcome.error);
            setError(promoRef.current ? PROMO_REJECTED_NOTICE : outcome.error);
            return false;
          }
          if (outcome.reason === 'pricing_changed') {
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new Event('linearbits:billing-catalog-refresh'));
            }
            await refreshCatalog?.();
          }
          setError(outcome.error);
          return false;
        }
        if (checkoutAttemptRef.current?.key === attempt.key) checkoutAttemptRef.current = null;
        return true;
      } finally {
        checkoutInFlightRef.current = false;
        setBusyPlan(null);
      }
    },
    [embedded, entitlements?.me?.trial_eligible, refreshCatalog],
  );

  const select = useCallback(
    (plan: PricingPlan, cycle: BillingCycle) => {
      if (checkoutInFlightRef.current) return;
      const intent = busyKey(plan, cycle);
      if (checkoutAttemptRef.current && checkoutAttemptRef.current.intent !== intent) {
        checkoutAttemptRef.current = null;
      }
      if (plan.priceCents <= 0) {
        checkoutAttemptRef.current = null;
        setPending(null);
        clearStoredCheckoutIntent();
        onFreeRef.current();
        return;
      }
      if (staffAccessRef.current || impersonatingRef.current) {
        checkoutAttemptRef.current = null;
        setPending(null);
        clearStoredCheckoutIntent();
        if (impersonatingRef.current) setError(STAFF_VIEW_UPGRADE_NOTICE);
        return;
      }
      if (
        signedIn &&
        entitlements?.me != null &&
        currentPlan !== 'free' &&
        plan.id === currentPlan
      ) {
        setPending(null);
        clearStoredCheckoutIntent();
        return;
      }
      const waitingForBilling = !signedIn || planPayloadUnread(entitlements);
      if (waitingForBilling || pending) {
        const interval = checkoutInterval(plan, cycle);
        const nextPending: PendingCheckout = {
          planId: plan.id,
          planName: plan.name,
          cycle: interval,
          ...promoFor(plan, cycle),
          ...trialFor(plan, cycle),
          priceBook: planPriceBook(plan),
          quote: checkoutPriceQuote(plan, interval),
          returnRoute: checkoutReturnRoute() ?? pending?.returnRoute ?? '/',
          ...(signedIn && accountIdRef.current ? { accountId: accountIdRef.current } : {}),
          fallbackPlan: plan,
        };
        setPending(nextPending);
        storeCheckoutIntent(nextPending);
      }
      if (waitingForBilling) {
        setError(null);
        if (!signedIn) promptSignIn();
        return;
      }
      void checkout(plan, cycle).then((ok) => {
        if (!ok) return;
        setPending(null);
        clearStoredCheckoutIntent();
      });
    },
    [currentPlan, entitlements, signedIn, checkout, pending],
  );

  const resuming = useRef(false);
  const wasSignedInRef = useRef(signedIn);
  useEffect(() => {
    if (!signedIn) {
      autoResumeAttemptRef.current = null;
      // A plan kept as a retry target belongs to the account that queued it.
      // Left in memory it opened Stripe for whoever signed in next on this page.
      if (wasSignedInRef.current) {
        wasSignedInRef.current = false;
        setPending(null);
        clearStoredCheckoutIntent();
      }
      return;
    }
    wasSignedInRef.current = true;
    if (staffAccessRef.current || impersonatingRef.current) {
      setPending(null);
      clearStoredCheckoutIntent();
      return;
    }
    if (!pending) return;
    if (pending.accountId && pending.accountId !== accountIdRef.current) {
      setPending(null);
      clearStoredCheckoutIntent();
      return;
    }
    if (resuming.current) return;
    if (!pending.accountId && accountIdRef.current) {
      // A guest choice becomes this account's choice as soon as sign-in lands.
      // A later account switch must not resume that stored checkout for another learner.
      const bound = { ...pending, accountId: accountIdRef.current };
      setPending(bound);
      storeCheckoutIntent(bound);
      return;
    }
    // Every fallback card has priceConfirmed=false. Keep the selection while
    // the live catalog loads instead of reporting a checkout failure or dropping it.
    if (plansRef.current && !plansRef.current.some((plan) => plan.priceConfirmed)) return;
    const latestPlan = plansRef.current
      ? plansRef.current.find((candidate) => candidate.id === pending.planId)
      : pending.fallbackPlan;
    if (!latestPlan) {
      setPending(null);
      clearStoredCheckoutIntent();
      setError(learnErrors.billing.checkoutFailed);
      return;
    }
    if (!latestPlan.priceConfirmed) return;
    if (planPriceBook(latestPlan) !== pending.priceBook) {
      setPending(null);
      clearStoredCheckoutIntent();
      setError(learnErrors.billing.pricingChanged);
      return;
    }
    if (!latestPlan.cyclePriceCents[pending.cycle]) {
      setPending(null);
      clearStoredCheckoutIntent();
      setError(learnErrors.billing.checkoutFailed);
      return;
    }
    if (!sameCheckoutPrice(checkoutPriceQuote(latestPlan, pending.cycle), pending.quote)) {
      setPending(null);
      clearStoredCheckoutIntent();
      setError(learnErrors.billing.pricingChanged);
      return;
    }
    // A queued guest choice used to open Stripe before billing answered. That
    // sold a second plan to someone whose complimentary access had not loaded.
    // `loading` is still false on the first paint, so an unanswered `me` has to
    // count too. The ref is written during render, so this effect can depend on
    // the billing fields instead of the whole entitlements object.
    if (entitlements?.loading || billingUnreadableRef.current || planStillUnreadRef.current) return;
    // A parked promo code is re-checked for this account after sign-in; opening
    // Stripe before it answers would sell the plan without the trial it promised.
    if (promoPending) return;
    if (pending.promoCode) {
      const purchasable = purchasablePlanId(latestPlan.id);
      const stillApplies = purchasable
        ? (promoRef.current?.codeFor(purchasable, pending.cycle) ?? null)
        : null;
      if (stillApplies !== pending.promoCode) {
        setPending(null);
        clearStoredCheckoutIntent();
        setError(PROMO_DROPPED_NOTICE);
        return;
      }
    }
    if (
      pending.hadTrial &&
      !pending.promoCode &&
      (entitlements?.me?.trial_eligible === false ||
        (latestPlan.cycleTrialDays[pending.cycle] ?? latestPlan.trialDays) <= 0)
    ) {
      setPending(null);
      clearStoredCheckoutIntent();
      setError(TRIAL_DROPPED_NOTICE);
      return;
    }
    if (currentPlan !== 'free' && pending.planId === currentPlan) {
      setPending(null);
      clearStoredCheckoutIntent();
      return;
    }
    const resumeIntent = `${pending.planId}:${pending.cycle}:${pending.priceBook}`;
    if (autoResumeAttemptRef.current === resumeIntent) return;
    // Dropping the plan before `checkout` resolved meant a failed Stripe call left
    // the visitor signed in with nothing selected — they had to hunt for the plan
    // again. Keep it until the redirect actually happens so a retry resumes it.
    resuming.current = true;
    autoResumeAttemptRef.current = resumeIntent;
    void checkout(latestPlan, pending.cycle).then((ok) => {
      resuming.current = false;
      if (!ok) {
        if (billingUnreadableRef.current || planStillUnreadRef.current) {
          autoResumeAttemptRef.current = null;
        }
        return;
      }
      setPending(null);
      clearStoredCheckoutIntent();
    });
  }, [
    currentPlan,
    auth?.profile?.id,
    entitlements?.loading,
    entitlements?.me,
    entitlements?.meError,
    signedIn,
    pending,
    checkout,
    plans,
    promoPending,
  ]);

  return {
    signedIn,
    currentPlan,
    /** `/api/billing/me` failed. Paid checkout stays shut until it answers. */
    billingUnreadable: entitlements?.meError === true,
    staffAccess: isStaff,
    busyPlan,
    error,
    // Only a signed-out visitor is *waiting*; once signed in the retained plan is
    // just the retry target, not a queued one.
    pendingPlanName: signedIn ? null : (pending?.planName ?? null),
    select,
    isBusy: (plan, cycle) => busyPlan === busyKey(plan, cycle),
  };
}
