import { useEffect, useRef, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { replaceAppUrl } from '@/lib/navigation/appRoute';
import { track } from '@/lib/analytics/track';
import { trackGa4Ecommerce } from '@/lib/analytics/ga4Ecommerce';
import { clearPendingPromoCode } from '@/lib/analytics/acquisitionCampaign';
import { effectivePlanId as planFromProfile, planHeldDuringOutage } from '@/platform';
import { invalidateBillingPlansCache, useAuth, useEntitlements } from '@/shell/auth';
import { refreshTokens } from '@/store/billing/tokensStore';
import { checkoutReturnConfirmed, paidPlanConfirmed } from './checkoutReturn';
import {
  clearPendingPlanPurchaseAnalytics,
  hasPendingPlanPurchaseAnalytics,
  purchasePlanAnalyticsId,
  takePendingPlanPurchaseAnalytics,
} from '@/store/billing/pendingPurchaseAnalytics';

export type PlanCheckoutReturnPhase = 'idle' | 'checking' | 'confirmed' | 'unconfirmed';

const MAX_CONFIRM_TICKS = 15;
const CONFIRM_INTERVAL_MS = 2000;

/**
 * Confirm a plan checkout after Stripe sends the visitor to `?billing=success`.
 * The query flag is not a purchase — only a plan/status flip in the tab that
 * started the checkout is.
 */
export type PlanCheckoutReturnSurface = 'subscribed';

type PlanPurchaseContext = NonNullable<ReturnType<typeof takePendingPlanPurchaseAnalytics>>;

function trackPlanPurchase(
  purchaseContext: PlanPurchaseContext,
  planForReturn: string,
  surface: PlanCheckoutReturnSurface,
): void {
  const matchingPlanContext = purchaseContext.plan === planForReturn ? purchaseContext : null;
  track('purchase', {
    plan: purchasePlanAnalyticsId(
      matchingPlanContext?.plan ?? planForReturn,
      matchingPlanContext?.interval,
    ),
    surface,
    ...(matchingPlanContext
      ? {
          price_book: matchingPlanContext.priceBook,
          currency: matchingPlanContext.currency,
        }
      : {}),
  });
  trackGa4Ecommerce('purchase', {
    currency: matchingPlanContext?.currency ?? 'usd',
    items: [
      {
        item_id: `${matchingPlanContext?.plan ?? planForReturn}:${matchingPlanContext?.interval ?? 'month'}`,
        item_name: matchingPlanContext?.plan ?? planForReturn,
        ...(matchingPlanContext ? { item_category: matchingPlanContext.priceBook } : {}),
      },
    ],
  });
}

export function usePlanCheckoutReturn(surface: PlanCheckoutReturnSurface): PlanCheckoutReturnPhase {
  const runtime = useAppRuntime();
  const { refreshProfile, profile, loading: authLoading } = useAuth();
  const profileId = profile?.id ?? null;
  const { effectivePlanId, subscriptionStatus } = useEntitlements();
  const sharedEntitlements = useOptionalEntitlements();
  const accountKey = sharedEntitlements?.accountKey ?? profileId ?? 'anonymous';
  const refreshEntitlementsRef = useRef(sharedEntitlements?.refresh);
  refreshEntitlementsRef.current = sharedEntitlements?.refresh;
  // A failed billing read fail-closes to Free, so a purchase that already
  // landed on the profile never looks confirmed and a subscriber who opens
  // the success URL sits in a 30s poll.
  const profilePlan = planFromProfile(
    profile?.plan_id,
    profile?.subscription_status,
    profile?.current_period_end,
  );
  // A missing payload and the first paint before billing answers both look
  // Free. A purchase that already landed on the profile has to confirm.
  const billingUnread =
    sharedEntitlements?.meError === true || planPayloadUnread(sharedEntitlements);
  const accountMismatch = sharedEntitlements?.accountMismatch === true;
  const planForReturn = accountMismatch
    ? 'free'
    : planHeldDuringOutage(billingUnread, effectivePlanId, profilePlan);
  const statusForReturn = accountMismatch
    ? 'none'
    : billingUnread && (effectivePlanId === 'free' || !effectivePlanId)
      ? profile?.subscription_status || subscriptionStatus
      : subscriptionStatus;

  const handledRef = useRef(false);
  const returnAccountKeyRef = useRef<string | null>(null);
  const periodEndNow = accountMismatch
    ? null
    : (sharedEntitlements?.me?.current_period_end ?? profile?.current_period_end ?? null);
  const planBeforeRef = useRef(planForReturn);
  const statusBeforeRef = useRef(statusForReturn);
  const periodEndBeforeRef = useRef<string | null>(periodEndNow);
  const planNowRef = useRef(planForReturn);
  const statusNowRef = useRef(statusForReturn);
  const periodEndNowRef = useRef<string | null>(periodEndNow);
  planNowRef.current = planForReturn;
  statusNowRef.current = statusForReturn;
  periodEndNowRef.current = periodEndNow;

  const [pending, setPending] = useState(false);
  const [phase, setPhase] = useState<PlanCheckoutReturnPhase>('idle');
  const [confirmTick, setConfirmTick] = useState(0);
  const unconfirmedPurchaseRef = useRef<PlanPurchaseContext | null>(null);

  useEffect(() => {
    if (handledRef.current) return;
    const url = new URL(window.location.href);
    const billing = url.searchParams.get('billing');
    if (billing === 'cancel') {
      handledRef.current = true;
      clearPendingPlanPurchaseAnalytics();
      url.searchParams.delete('billing');
      replaceAppUrl(`${url.pathname}${url.search}${url.hash}`);
      return;
    }
    if (billing !== 'success') return;
    if (authLoading) return;
    handledRef.current = true;
    const pendingForAccount = hasPendingPlanPurchaseAnalytics(profileId);
    if (hasPendingPlanPurchaseAnalytics() && !pendingForAccount) {
      clearPendingPlanPurchaseAnalytics();
      url.searchParams.delete('billing');
      replaceAppUrl(`${url.pathname}${url.search}${url.hash}`);
      setPhase('idle');
      return;
    }
    // Someone already on Pro who types the success URL did not just buy.
    // Settling here avoids a 30s "confirming" poll and a purchase event.
    // Active, trialing, and comp all hold the plan. A typed success URL on
    // any of them is not a new sale, and polling would end on "unconfirmed"
    // for a comp because that status never looks like a Stripe activation.
    if (planNowRef.current !== 'free' && !pendingForAccount) {
      url.searchParams.delete('billing');
      replaceAppUrl(`${url.pathname}${url.search}${url.hash}`);
      setPhase('idle');
      return;
    }
    returnAccountKeyRef.current = accountKey;
    invalidateBillingPlansCache(runtime);
    url.searchParams.delete('billing');
    replaceAppUrl(`${url.pathname}${url.search}${url.hash}`);
    planBeforeRef.current = planNowRef.current;
    statusBeforeRef.current = statusNowRef.current;
    periodEndBeforeRef.current = periodEndNowRef.current;
    setPhase('checking');
    void (async () => {
      await Promise.allSettled([
        refreshProfile(),
        refreshEntitlementsRef.current?.(),
        refreshTokens(undefined, runtime),
      ]);
      setPending(true);
    })();
  }, [accountKey, authLoading, profileId, refreshProfile, runtime]);

  useEffect(() => {
    if (returnAccountKeyRef.current === null || returnAccountKeyRef.current === accountKey) return;
    clearPendingPlanPurchaseAnalytics();
    unconfirmedPurchaseRef.current = null;
    setPhase('idle');
    setPending(false);
    setConfirmTick(0);
  }, [accountKey]);

  useEffect(() => {
    if (!pending) return;
    if (returnAccountKeyRef.current !== accountKey) {
      setPhase('idle');
      setPending(false);
      setConfirmTick(0);
      return;
    }
    const pendingForAccount = hasPendingPlanPurchaseAnalytics(profileId);
    if (hasPendingPlanPurchaseAnalytics() && !pendingForAccount) {
      clearPendingPlanPurchaseAnalytics();
      setPhase('idle');
      setPending(false);
      setConfirmTick(0);
      return;
    }
    const confirmed = checkoutReturnConfirmed({
      kind: 'plan',
      planBefore: planBeforeRef.current,
      planNow: planForReturn,
      statusBefore: statusBeforeRef.current,
      statusNow: statusForReturn,
      creditsGrew: false,
      unlocksGrew: false,
      pendingPurchase: pendingForAccount,
      periodEndBefore: periodEndBeforeRef.current,
      periodEndNow: periodEndNowRef.current,
    });
    const paidNow = paidPlanConfirmed(planForReturn, statusForReturn);
    const checkoutStartedHere = pendingForAccount;
    if (!confirmed && !(paidNow && checkoutStartedHere) && confirmTick < MAX_CONFIRM_TICKS) {
      const timer = window.setTimeout(() => {
        void Promise.allSettled([
          refreshProfile(),
          refreshEntitlementsRef.current?.(),
          refreshTokens(undefined, runtime),
        ]).then(() => setConfirmTick((tick) => tick + 1));
      }, CONFIRM_INTERVAL_MS);
      return () => window.clearTimeout(timer);
    }
    const purchaseContext = takePendingPlanPurchaseAnalytics(profileId);
    const paid = paidPlanConfirmed(planForReturn, statusForReturn);
    // A typed `/subscribed?billing=success` is not a sale, and neither is the plan
    // flip a cold load shows a subscriber: the "before" snapshot is taken while
    // auth and billing are still loading, when every plan reads Free, so the real
    // plan arriving a moment later looks exactly like a purchase. The pending
    // purchase slot, written when `checkout_start` fires, is the proof this tab
    // started the checkout, whether the webhook landed before the redirect or
    // after it. `confirmed` alone still decides the phase the page shows.
    const countPurchase = purchaseContext != null && (confirmed || paid);
    if (confirmed || countPurchase) {
      // The trial a code bought has started; the code is spent for this visitor.
      clearPendingPromoCode();
      if (countPurchase && purchaseContext) {
        trackPlanPurchase(purchaseContext, planForReturn, surface);
      }
      setPhase('confirmed');
    } else if (paid) {
      setPhase('idle');
    } else {
      // Held for the re-check below: a webhook slower than the poll is still a sale.
      unconfirmedPurchaseRef.current = purchaseContext;
      setPhase('unconfirmed');
    }
    setPending(false);
    setConfirmTick(0);
    return undefined;
  }, [
    accountKey,
    pending,
    confirmTick,
    planForReturn,
    statusForReturn,
    profileId,
    refreshProfile,
    surface,
    runtime,
  ]);

  // 'unconfirmed' is not final: a Re-check (or any later read) that finds the
  // paid plan active confirms it.
  const paidNowForReturn = paidPlanConfirmed(planForReturn, statusForReturn);
  useEffect(() => {
    if (phase !== 'unconfirmed' || !paidNowForReturn) return;
    clearPendingPromoCode();
    const purchaseContext = unconfirmedPurchaseRef.current;
    unconfirmedPurchaseRef.current = null;
    if (purchaseContext) trackPlanPurchase(purchaseContext, planForReturn, surface);
    setPhase('confirmed');
  }, [phase, paidNowForReturn, planForReturn, surface]);

  return phase;
}
