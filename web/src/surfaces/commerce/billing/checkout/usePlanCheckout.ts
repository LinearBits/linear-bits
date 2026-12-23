import { useCallback, useEffect, useRef, useState } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { learnErrors } from '@/lib/errors/learnErrors';
import type { CheckoutPriceQuote } from '@/platform/api/billingApi';
import {
  createCheckoutAttemptKey,
  effectivePlanId,
  planHeldDuringOutage,
  normalizePlanId,
  purchasablePlanId,
  type PlanId,
} from '@/platform';
import { STAFF_VIEW_UPGRADE_NOTICE, staffAccess, staffIdentity } from '@/store/billing/staffAccess';
import { useAuthOptional } from '@/platform/session/authContext';
import { promptSignIn } from '@/shell/auth/authEvents';
import { useOptionalEmbeddedCheckout } from './embeddedCheckoutContext';
import type { BillingCycle } from '../cards/PlanCard';
import type { PricingPlan } from '../catalog/pricingCatalog';
import {
  busyKey,
  checkoutInterval,
  checkoutPriceQuote,
  checkoutReturnRoute,
  clearStoredCheckoutIntent,
  planPriceBook,
  readStoredCheckoutIntent,
  sameCheckoutPrice,
  storeCheckoutIntent,
  type PendingCheckout,
} from './planCheckoutStorage';
import {
  PROMO_DROPPED_NOTICE,
  PROMO_REJECTED_NOTICE,
  TRIAL_DROPPED_NOTICE,
  runPlanCheckout,
  type PlanCheckoutPromo,
} from './runPlanCheckout';

export {
  PROMO_DROPPED_NOTICE,
  PROMO_REJECTED_NOTICE,
  TRIAL_DROPPED_NOTICE,
  runPlanCheckout,
  type PlanCheckoutOutcome,
  type PlanCheckoutPromo,
} from './runPlanCheckout';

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
   */
  isBusy: (plan: PricingPlan, cycle: BillingCycle) => boolean;
}

/**
 * Shared CTA behaviour for every pricing surface.
 */
export function usePlanCheckout({
  onFree,
  plans,
  returnUrls,
  promo,
}: {
  onFree: () => void;
  plans?: readonly PricingPlan[];
  returnUrls?: { success_url?: string; cancel_url?: string };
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
  const billingUnreadableRef = useRef(false);
  billingUnreadableRef.current = entitlements?.meError === true;
  const planStillUnreadRef = useRef(false);
  planStillUnreadRef.current = planPayloadUnread(entitlements);
  const profilePlan = effectivePlanId(
    auth?.profile?.plan_id,
    auth?.profile?.subscription_status,
    auth?.profile?.current_period_end,
  );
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
      const bound = { ...pending, accountId: accountIdRef.current };
      setPending(bound);
      storeCheckoutIntent(bound);
      return;
    }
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
    if (entitlements?.loading || billingUnreadableRef.current || planStillUnreadRef.current) return;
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
    billingUnreadable: entitlements?.meError === true,
    staffAccess: isStaff,
    busyPlan,
    error,
    pendingPlanName: signedIn ? null : (pending?.planName ?? null),
    select,
    isBusy: (plan, cycle) => busyPlan === busyKey(plan, cycle),
  };
}
