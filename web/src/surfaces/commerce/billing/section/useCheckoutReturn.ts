import {
  clearOfferCheckoutSnapshot,
  takeOfferCheckoutSnapshot,
} from '@linearbits/shared/billing/offerCheckoutSnapshot';
import type { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { replaceAppUrl } from '@/lib/navigation/appRoute';
import { invalidateBillingPlansCache } from '@/shell/auth';
import { learnErrors } from '@/lib/errors/learnErrors';
import { track } from '@/lib/analytics/track';
import { trackGa4Ecommerce } from '@/lib/analytics/ga4Ecommerce';
import {
  clearPendingPlanPurchaseAnalytics,
  hasPendingPlanPurchaseAnalytics,
  purchasePlanAnalyticsId,
  takePendingPlanPurchaseAnalytics,
} from '@/store/billing/pendingPurchaseAnalytics';
import { planDisplayName, type BillingPlan, type PlanId } from '@/platform';
import { refreshTokens } from '@/store/billing/tokensStore';
import { checkoutReturnConfirmed } from '../checkout/checkoutReturn';
import {
  portalScheduleKey,
  totalCreditBalance,
  unlockedContentCount,
} from './billingReturnSignals';

type SharedEntitlements = ReturnType<typeof useOptionalEntitlements>;

export function useCheckoutReturn({
  accountSession,
  accountSessionRef,
  sharedEntitlements,
  sharedEntitlementsRef,
  refreshEntitlementsRef,
  refreshProfile,
  planForReturn,
  statusForReturn,
  periodEndNow,
  catalog,
}: {
  accountSession: string;
  accountSessionRef: MutableRefObject<{ key: string; userId: string | null | undefined }>;
  sharedEntitlements: SharedEntitlements;
  sharedEntitlementsRef: MutableRefObject<SharedEntitlements>;
  refreshEntitlementsRef: MutableRefObject<(() => Promise<unknown> | void) | undefined>;
  refreshProfile: () => Promise<unknown>;
  planForReturn: PlanId;
  statusForReturn: string | null | undefined;
  periodEndNow: string | null;
  catalog: BillingPlan[] | undefined;
}): string | null {
  const runtime = useAppRuntime();
  const [successMessageFor, setSuccessMessageFor] = useState<{
    session: string;
    message: string;
  } | null>(null);
  const successMessage =
    successMessageFor?.session === accountSession ? successMessageFor.message : null;

  // `?billing=success` only triggers a re-read; purchase confirmation uses refreshed account state.
  const checkoutReturnHandledRef = useRef(false);
  const creditsBeforeRef = useRef(0);
  const unlocksBeforeRef = useRef(0);
  const planBeforeRef = useRef(planForReturn);
  const statusBeforeRef = useRef(statusForReturn);
  const periodEndBeforeRef = useRef<string | null>(periodEndNow);
  const planNowRef = useRef(planForReturn);
  const statusNowRef = useRef(statusForReturn);
  const periodEndNowRef = useRef<string | null>(periodEndNow);
  // The cancellation schedule as billing reported it before a portal visit;
  // null until billing has answered once.
  const portalScheduleBeforeRef = useRef<string | null>(null);
  planNowRef.current = planForReturn;
  statusNowRef.current = statusForReturn;
  periodEndNowRef.current = periodEndNow;
  const [pendingCheckout, setPendingCheckout] = useState<{
    kind: 'plan' | 'credits' | 'portal';
    session: string;
    profileId: string;
  } | null>(null);

  useEffect(() => {
    if (checkoutReturnHandledRef.current) return;
    const url = new URL(window.location.href);
    const billing = url.searchParams.get('billing');
    const credits = url.searchParams.get('credits');
    const returnSession = accountSessionRef.current.key;
    const returnProfileId = accountSessionRef.current.userId;
    if (billing === 'cancel') {
      checkoutReturnHandledRef.current = true;
      clearPendingPlanPurchaseAnalytics();
      // An abandoned checkout's baseline must not be read by a later return.
      clearOfferCheckoutSnapshot();
      url.searchParams.delete('billing');
      replaceAppUrl(`${url.pathname}${url.search}${url.hash}`);
      return;
    }
    if (billing === 'portal') {
      if (!returnProfileId) return;
      // Re-read after customer portal return in case Stripe's redirect beat the webhook.
      checkoutReturnHandledRef.current = true;
      url.searchParams.delete('billing');
      replaceAppUrl(`${url.pathname}${url.search}${url.hash}`);
      planBeforeRef.current = planNowRef.current;
      statusBeforeRef.current = statusNowRef.current;
      portalScheduleBeforeRef.current = portalScheduleKey(sharedEntitlementsRef.current?.me);
      void (async () => {
        await Promise.allSettled([
          refreshProfile(),
          refreshEntitlementsRef.current?.(),
          refreshTokens(undefined, runtime),
        ]);
        if (accountSessionRef.current.key !== returnSession) return;
        // A cold load from the portal has no billing read yet: the first one is the baseline.
        portalScheduleBeforeRef.current ??= portalScheduleKey(sharedEntitlementsRef.current?.me);
        setPendingCheckout({ kind: 'portal', session: returnSession, profileId: returnProfileId });
      })();
      return;
    }
    if (billing !== 'success' && credits !== 'success') return;
    if (!returnProfileId) return;
    checkoutReturnHandledRef.current = true;
    invalidateBillingPlansCache(runtime);
    url.searchParams.delete('billing');
    url.searchParams.delete('credits');
    replaceAppUrl(`${url.pathname}${url.search}${url.hash}`);
    const startedHere = takeOfferCheckoutSnapshot();
    const meAtReturn = sharedEntitlementsRef.current?.me;
    const baselineKnown = startedHere != null || meAtReturn != null;
    creditsBeforeRef.current = totalCreditBalance(startedHere ?? meAtReturn);
    unlocksBeforeRef.current = startedHere?.unlocks ?? unlockedContentCount(meAtReturn);
    planBeforeRef.current = planNowRef.current;
    statusBeforeRef.current = statusNowRef.current;
    periodEndBeforeRef.current = periodEndNowRef.current;
    void (async () => {
      await Promise.allSettled([
        refreshProfile(),
        refreshEntitlementsRef.current?.(),
        refreshTokens(undefined, runtime),
      ]);
      if (accountSessionRef.current.key !== returnSession) return;
      if (!baselineKnown) {
        const firstRead = sharedEntitlementsRef.current?.me;
        creditsBeforeRef.current = totalCreditBalance(firstRead);
        unlocksBeforeRef.current = unlockedContentCount(firstRead);
      }
      setPendingCheckout({
        kind: credits === 'success' ? 'credits' : 'plan',
        session: returnSession,
        profileId: returnProfileId,
      });
    })();
  }, [
    refreshProfile,
    accountSession,
    accountSessionRef,
    refreshEntitlementsRef,
    runtime,
    sharedEntitlementsRef,
  ]);

  const [confirmTick, setConfirmTick] = useState(0);
  useEffect(() => {
    if (!pendingCheckout) return;
    if (pendingCheckout.session !== accountSession) {
      setPendingCheckout(null);
      setConfirmTick(0);
      return;
    }
    const { kind, session, profileId } = pendingCheckout;
    if (kind === 'portal') {
      const scheduleNow = portalScheduleKey(sharedEntitlements?.me);
      const scheduleBefore = portalScheduleBeforeRef.current;
      const changed =
        planForReturn !== planBeforeRef.current ||
        statusForReturn !== statusBeforeRef.current ||
        (scheduleBefore !== null && scheduleNow !== null && scheduleNow !== scheduleBefore);
      if (!changed && confirmTick < 8) {
        const timer = window.setTimeout(() => {
          void Promise.allSettled([
            refreshProfile(),
            refreshEntitlementsRef.current?.(),
            refreshTokens(undefined, runtime),
          ]).then(() => setConfirmTick((tick) => tick + 1));
        }, 2000);
        return () => window.clearTimeout(timer);
      }
      setPendingCheckout(null);
      setConfirmTick(0);
      return undefined;
    }
    const creditsGrew = totalCreditBalance(sharedEntitlements?.me) > creditsBeforeRef.current;
    const unlocksGrew = unlockedContentCount(sharedEntitlements?.me) > unlocksBeforeRef.current;
    const confirmed = checkoutReturnConfirmed({
      kind,
      planBefore: planBeforeRef.current,
      planNow: planForReturn,
      statusBefore: statusBeforeRef.current ?? '',
      statusNow: statusForReturn ?? '',
      creditsGrew,
      unlocksGrew,
      pendingPurchase: hasPendingPlanPurchaseAnalytics(profileId),
      periodEndBefore: periodEndBeforeRef.current,
      periodEndNow: periodEndNowRef.current,
    });
    if (!confirmed && confirmTick < 15) {
      const timer = window.setTimeout(() => {
        void Promise.allSettled([
          refreshProfile(),
          refreshEntitlementsRef.current?.(),
          refreshTokens(undefined, runtime),
        ]).then(() => setConfirmTick((tick) => tick + 1));
      }, 2000);
      return () => window.clearTimeout(timer);
    }
    setSuccessMessageFor({
      session,
      message: confirmed
        ? kind === 'credits'
          ? learnErrors.billing.creditsAdded
          : learnErrors.billing.subscriptionUpdated
        : learnErrors.billing.checkoutUnconfirmed,
    });
    const purchaseContext = takePendingPlanPurchaseAnalytics(profileId);
    if (confirmed) {
      const matchingPlanContext =
        kind === 'plan' && purchaseContext?.plan === planForReturn ? purchaseContext : null;
      track('purchase', {
        plan:
          kind === 'credits'
            ? 'credits'
            : purchasePlanAnalyticsId(
                matchingPlanContext?.plan ?? planForReturn,
                matchingPlanContext?.interval,
              ),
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
            item_id:
              kind === 'credits'
                ? 'credits'
                : `${matchingPlanContext?.plan ?? planForReturn}:${matchingPlanContext?.interval ?? 'month'}`,
            item_name:
              kind === 'credits' ? 'Credits Pack' : planDisplayName(planForReturn, catalog),
            ...(matchingPlanContext ? { item_category: matchingPlanContext.priceBook } : {}),
          },
        ],
      });
    }
    setPendingCheckout(null);
    setConfirmTick(0);
    return undefined;
  }, [
    pendingCheckout,
    accountSession,
    confirmTick,
    sharedEntitlements,
    planForReturn,
    statusForReturn,
    refreshProfile,
    refreshEntitlementsRef,
    catalog,
    runtime,
  ]);

  return successMessage;
}
