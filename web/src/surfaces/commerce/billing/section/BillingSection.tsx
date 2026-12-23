import {
  clearOfferCheckoutSnapshot,
  takeOfferCheckoutSnapshot,
} from '@linearbits/shared/billing/offerCheckoutSnapshot';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangleIcon,
  CalendarClockIcon,
  CreditCardIcon,
  Loader2Icon,
  XCircleIcon,
} from 'lucide-react';
import { BillingReturnMessage } from './BillingReturnMessage';
import { cn } from '@/lib/utils/cn';
import { replaceAppUrl } from '@/lib/navigation/appRoute';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { chromeText } from '@/shell/chromeUi';
import { useAuth, invalidateBillingPlansCache, useEntitlements } from '@/shell/auth';
import { learnErrors } from '@/lib/errors/learnErrors';
import { humanizeRequestError } from '@/shell/auth/humanizeRequestError';
import { track } from '@/lib/analytics/track';
import { trackGa4Ecommerce } from '@/lib/analytics/ga4Ecommerce';
import { CycleSavingsBanner } from '../cards/CycleSavingsBanner';
import { CycleToggle } from '../cards/CycleToggle';
import { PlanCard, type BillingCycle } from '../cards/PlanCard';
import { SubscriptionHealthCard } from './SubscriptionHealthCard';
import {
  defaultCycle,
  featureLabeler,
  isRegionalAccessPricing,
  planCurrencyForCycle,
  pricingCardSlotsForCycle,
  freePlanCardMeter,
  usePricingModel,
  checkoutBlocked,
  checkoutBlockedNotice,
} from '../catalog/pricingCatalog';
import { usePlanCheckout } from '../checkout/usePlanCheckout';
import { PromoCodeField } from '../promo/PromoCodeField';
import { LazyCancelPlanDialog, LazyCompanyCoverageNotice } from './billingSectionOverlays';
import { useParkedPromoCode, usePromoCode } from '../promo/usePromoCode';
import { isTrustedBillingRedirect } from '../checkout/billingRedirectUrl';
import {
  staffPlanCardFlags,
  STAFF_ACCESS_LEDE,
  STAFF_ACCESS_NAME,
  useStaffAccess,
} from '@/store/billing/staffAccess';
import {
  clearPendingPlanPurchaseAnalytics,
  hasPendingPlanPurchaseAnalytics,
  purchasePlanAnalyticsId,
  takePendingPlanPurchaseAnalytics,
} from '@/store/billing/pendingPurchaseAnalytics';
import {
  billingProblemMessage,
  canManageBilling,
  cancelOffered,
  companySeatLive,
  hasBillingRelationship,
  isIncludedAccess,
  manageUnavailableNotice,
  promoCodeOffered,
  refundedPeriodEnd,
  scheduledCancellationLabel,
  subscriptionStatusLabel,
  trialEndingNotice,
} from './billingStatus';
import { useSiteContactEmail } from '@/platform/config/useSiteConfigFeatures';
import { STORE_LABEL } from '@/lib/chrome/landingCta';
import {
  effectivePlanId as planFromProfile,
  openBillingPortal,
  planDisplayName,
  planHeldDuringOutage,
} from '@/platform';
import { refreshTokens } from '@/store/billing/tokensStore';
import { checkoutReturnConfirmed } from '../checkout/checkoutReturn';
import {
  portalScheduleKey,
  totalCreditBalance,
  unlockedContentCount,
} from './billingReturnSignals';

export { checkoutReturnConfirmed };

export function BillingSection({
  onOpenUsage,
  onOpenStore,
}: {
  onOpenUsage?: () => void;
  onOpenStore?: () => void;
}) {
  const { refreshProfile, profile, userId, identityEpoch } = useAuth();
  // A plan activation keeps the identity epoch, so a checkout that upgrades
  // the plan does not read as a new session.
  const accountSession = `${userId ?? ''}\0${identityEpoch}`;
  const accountSessionRef = useRef({ key: accountSession, userId });
  accountSessionRef.current = { key: accountSession, userId };
  const portalRequestRef = useRef<string | null>(null);
  const { effectivePlanId, subscriptionStatus, catalog, billingEnabled, ensureCatalog } =
    useEntitlements();
  const model = usePricingModel();
  const contactEmail = useSiteContactEmail();
  const sharedEntitlements = useOptionalEntitlements();
  const refreshEntitlementsRef = useRef(sharedEntitlements?.refresh);
  refreshEntitlementsRef.current = sharedEntitlements?.refresh;
  const sharedEntitlementsRef = useRef(sharedEntitlements);
  sharedEntitlementsRef.current = sharedEntitlements;
  // Failed or unread billing fail-closes to Free; check profile so real payments confirm.
  const planUnconfirmed = sharedEntitlements?.meError === true;
  const planStillUnread = planPayloadUnread(sharedEntitlements);
  const profileHeldPlan = planFromProfile(
    profile?.plan_id,
    profile?.subscription_status,
    profile?.current_period_end,
  );
  const billingUnread = planUnconfirmed || planStillUnread;
  const planForReturn = planHeldDuringOutage(billingUnread, effectivePlanId, profileHeldPlan);
  const statusForReturn =
    billingUnread && (effectivePlanId === 'free' || !effectivePlanId)
      ? profile?.subscription_status || subscriptionStatus
      : subscriptionStatus;
  const [portalBusyFor, setPortalBusyFor] = useState<string | null>(null);
  const portalBusy = portalBusyFor === accountSession;
  const [cancelOpenFor, setCancelOpenFor] = useState<string | null>(null);
  const cancelOpen = cancelOpenFor === accountSession;
  const [portalError, setPortalError] = useState<{ key: string; message: string } | null>(null);
  const error = portalError?.key === accountSession ? portalError.message : null;
  const [successMessageFor, setSuccessMessageFor] = useState<{
    session: string;
    message: string;
  } | null>(null);
  const successMessage =
    successMessageFor?.session === accountSession ? successMessageFor.message : null;

  useEffect(() => ensureCatalog(), [ensureCatalog]);

  // `?billing=success` only triggers a re-read; purchase confirmation uses refreshed account state.
  const checkoutReturnHandledRef = useRef(false);
  const creditsBeforeRef = useRef(0);
  const unlocksBeforeRef = useRef(0);
  const periodEndNow =
    sharedEntitlements?.me?.current_period_end ?? profile?.current_period_end ?? null;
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
          refreshTokens(),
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
    invalidateBillingPlansCache();
    url.searchParams.delete('billing');
    url.searchParams.delete('credits');
    replaceAppUrl(`${url.pathname}${url.search}${url.hash}`);
    // This is a cold load: billing has usually not answered, and an empty
    // "before" makes any balance the account already held look like a purchase.
    // The tab that started the checkout left the real baseline behind. Without
    // one, the first authoritative read is the baseline, so a typed success URL
    // can never report growth.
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
        refreshTokens(),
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
  }, [refreshProfile, accountSession]);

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
      // Scheduling a cancel or replacing a card keeps the plan and its status, so
      // those alone never looked settled and every such visit polled all 8 rounds.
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
            refreshTokens(),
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
      statusBefore: statusBeforeRef.current,
      statusNow: statusForReturn,
      creditsGrew,
      unlocksGrew,
      pendingPurchase: hasPendingPlanPurchaseAnalytics(profileId),
      periodEndBefore: periodEndBeforeRef.current,
      periodEndNow: periodEndNowRef.current,
    });
    // Stripe's redirect routinely beats its own webhook by a few seconds, so a
    // one-shot verdict told real payers their payment hadn't landed. Re-read a
    // few times (bounded, ~30s) before settling on "unconfirmed".
    if (!confirmed && confirmTick < 15) {
      const timer = window.setTimeout(() => {
        void Promise.allSettled([
          refreshProfile(),
          refreshEntitlementsRef.current?.(),
          refreshTokens(),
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
    // Only on a confirmed flip. `?billing=success` is a URL anyone can type and
    // can also beat its own webhook, so counting the redirect would inflate
    // conversion with visits that never became paid.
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
    catalog,
  ]);

  // The plan cards' Free and Manage actions reach this without the disabled
  // state the header buttons carry, so a double click opened two portal sessions.
  const manage = useCallback(async (expectedSession?: string) => {
    const { key, userId: currentUserId } = accountSessionRef.current;
    if (!currentUserId || (expectedSession && expectedSession !== key)) return;
    if (portalRequestRef.current === key) return;
    portalRequestRef.current = key;
    setPortalError(null);
    setPortalBusyFor(key);
    track('billing_portal_open');
    try {
      const res = await openBillingPortal();
      if (accountSessionRef.current.key !== key) return;
      if (!res.ok || !res.data?.url) {
        setPortalError({
          key,
          message: !res.ok
            ? humanizeRequestError(res, learnErrors.billing.portalFailed)
            : learnErrors.billing.portalFailed,
        });
        return;
      }
      if (!isTrustedBillingRedirect(res.data.url)) {
        setPortalError({ key, message: learnErrors.billing.portalFailed });
        return;
      }
      window.location.assign(res.data.url);
    } catch {
      if (accountSessionRef.current.key === key) {
        setPortalError({ key, message: learnErrors.billing.portalFailed });
      }
    } finally {
      if (portalRequestRef.current === key) portalRequestRef.current = null;
      setPortalBusyFor((current) => (current === key ? null : current));
    }
  }, []);

  // Downgrades happen in the Stripe portal, so a paying member selecting the
  // free card is routed there rather than to a checkout that cannot sell it.
  const labelFor = featureLabeler(model);
  // One Pro card behind the same cycle toggle every other pricing surface uses.
  // null until the catalog answers — see LandingPricing for why this is not
  // seeded with a concrete cycle.
  const [cycle, setCycle] = useState<BillingCycle | null>(null);
  const promoParked = useParkedPromoCode();
  const activeCycle = cycle ?? defaultCycle(model.availableCycles, { promoParked });
  const cards = pricingCardSlotsForCycle(model.plans, activeCycle);
  const paidPlan = model.plans.find((plan) => plan.priceCents > 0);
  const isStaff = useStaffAccess();
  const billingStatus =
    billingUnread && (effectivePlanId === 'free' || !effectivePlanId)
      ? profile?.subscription_status || subscriptionStatus
      : subscriptionStatus || profile?.subscription_status;
  // The profile's plan cards honour a parked `?promo=` code like the pricing
  // page does, so upgrading from here keeps the free month.
  const promo = usePromoCode({
    planId: paidPlan?.priceConfirmed ? paidPlan.id : null,
    interval: activeCycle,
    enabled:
      !isStaff &&
      promoCodeOffered(planForReturn, billingStatus) &&
      !checkoutBlocked(model, billingEnabled),
  });
  const checkout = usePlanCheckout({ onFree: () => void manage(), plans: model.plans, promo });
  const checkoutEnabled = model.billingEnabled ?? billingEnabled;
  // A failed billing read fail-closes the live plan to Free. The profile still
  // knows what this account held, and this page is where that has to stay visible.
  const membershipPlanId = isStaff ? checkout.currentPlan : planForReturn;
  const showManage = canManageBilling(
    checkoutEnabled,
    membershipPlanId,
    billingStatus,
    sharedEntitlements?.me?.portal_available,
  );

  // Picking Free as a paying member opens the Stripe portal (see `manage`), so
  // the button must say so — "Start free" described a signup that never happens.
  const billingRelationship = hasBillingRelationship(membershipPlanId, billingStatus);
  // A gift has no portal behind it: "Switch to Free in billing" only ever
  // reached a portal error, and the access lapses to Free on its own anyway.
  const includedAccess = !isStaff && !showManage && isIncludedAccess(billingStatus);
  const companyCovers = companySeatLive(sharedEntitlements?.me, profile);
  const companyIncludes = includedAccess && companyCovers;
  // Already cancelled in the portal: the plan runs to the end of its period.
  // Offering "Cancel plan" again read as though the cancellation had not taken.
  const scheduledCancel = isStaff
    ? null
    : scheduledCancellationLabel(
        billingStatus,
        sharedEntitlements?.me?.cancel_at,
        sharedEntitlements?.me?.cancel_at_period_end,
      );

  const manageNotice = manageUnavailableNotice(showManage, membershipPlanId, billingStatus);

  // The current period's charge was fully refunded: the status reads past_due
  // so access ends, and the copy has to say refund, not failed payment.
  const refundEnd = isStaff ? null : refundedPeriodEnd(sharedEntitlements?.me);
  const refund = refundEnd ? { periodEnd: refundEnd, cancelled: scheduledCancel != null } : null;
  const billingProblem = billingProblemMessage(billingStatus, membershipPlanId !== 'free', refund);

  const trialNotice = trialEndingNotice(
    billingStatus,
    sharedEntitlements?.me?.current_period_end ?? profile?.current_period_end,
    undefined,
    scheduledCancel != null,
  );

  return (
    <div id="billing" className="min-w-0 space-y-4 [overflow-wrap:anywhere]">
      {trialNotice ? (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-lg border border-accent/40 bg-accent/10 px-4 py-3 text-sm text-ink2"
        >
          <CalendarClockIcon className="h-4 w-4 shrink-0 text-accent" aria-hidden />
          <span className="min-w-0 flex-1">{trialNotice}</span>
          {showManage ? (
            <button
              tabIndex={portalBusy ? -1 : 0}
              type="button"
              onClick={() => void manage()}
              disabled={portalBusy}
              className="inline-flex min-w-0 max-w-full items-center gap-2 rounded-md border border-accent/50 bg-accent/5 px-3 py-1.5 text-sm font-semibold transition hover:bg-accent/15 active:scale-[0.98] disabled:opacity-50 touch-manipulation"
            >
              {portalBusy ? <Loader2Icon className="h-4 w-4 animate-spin" /> : null}
              {scheduledCancel ? 'Resume or manage' : 'Manage or cancel'}
            </button>
          ) : null}
        </div>
      ) : null}
      {billingProblem ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-lg border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn"
        >
          <AlertTriangleIcon className="h-4 w-4 shrink-0 text-warn" aria-hidden />
          <span className="min-w-0 flex-1">{billingProblem}</span>
          {showManage ? (
            <button
              tabIndex={portalBusy ? -1 : 0}
              type="button"
              onClick={() => void manage()}
              disabled={portalBusy}
              className="inline-flex min-w-0 max-w-full items-center gap-2 rounded-md border border-warn/50 bg-warn/5 px-3 py-1.5 text-sm font-semibold transition hover:bg-warn/15 active:scale-[0.98] disabled:opacity-50 touch-manipulation"
            >
              {portalBusy ? <Loader2Icon className="h-4 w-4 animate-spin" /> : null}
              {refund ? 'Manage billing' : 'Update payment method'}
            </button>
          ) : null}
        </div>
      ) : null}
      <LazyCancelPlanDialog
        key={accountSession}
        open={cancelOpen}
        planName={planDisplayName(membershipPlanId, catalog)}
        onClose={() => setCancelOpenFor(null)}
        onContinueToPortal={() => {
          if (accountSessionRef.current.key !== accountSession) return;
          setCancelOpenFor(null);
          void manage(accountSession);
        }}
        onKept={() => {
          if (accountSessionRef.current.key !== accountSession) return;
          void refreshProfile();
          void refreshEntitlementsRef.current?.();
        }}
      />
      <LazyCompanyCoverageNotice
        signedIn={Boolean(userId && !profile?.is_anonymous)}
        covered={companyCovers}
        ownPlanRenews={!isStaff && cancelOffered(billingStatus) && !scheduledCancel}
      />
      <section
        aria-label="Plan summary"
        className="overflow-hidden rounded-lg border border-border-default bg-surface-100"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 p-4">
          <div className="min-w-0 flex-[1_1_14rem]">
            <h2 className="flex flex-wrap items-center gap-2 heading-default text-ink">
              Current plan:{' '}
              <span className="rounded-md border border-border-default bg-surface-75 px-2 py-0.5 text-xs font-medium text-ink">
                {isStaff ? STAFF_ACCESS_NAME : planDisplayName(membershipPlanId, catalog)}
              </span>
            </h2>
            <p className={cn('mt-0.5 text-xs text-foreground-light', chromeText.base)}>
              {isStaff ? (
                STAFF_ACCESS_LEDE
              ) : (
                <>
                  Status:{' '}
                  {scheduledCancel ??
                    (refund
                      ? 'Period refunded'
                      : companyIncludes
                        ? 'Included with your company plan'
                        : subscriptionStatusLabel(
                            billingStatus,
                            sharedEntitlements?.me?.current_period_end ??
                              profile?.current_period_end,
                          ))}
                  {checkoutBlockedNotice(model, billingEnabled)
                    ? ' · Upgrades are unavailable'
                    : null}
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {showManage ? (
              <button
                tabIndex={portalBusy || !checkoutEnabled ? -1 : 0}
                type="button"
                onClick={() => void manage()}
                disabled={portalBusy || !checkoutEnabled}
                className="inline-flex items-center gap-2 rounded-md border border-border-control bg-control px-3 py-2 text-xs font-medium pointer-coarse:min-h-11 text-foreground-light transition hover:border-border-control-hover hover:bg-surface-200 hover:text-ink active:scale-[0.98] disabled:opacity-50 touch-manipulation"
              >
                {portalBusy ? (
                  <Loader2Icon className="h-4 w-4 animate-spin" />
                ) : (
                  <CreditCardIcon className="h-4 w-4" />
                )}
                {scheduledCancel ? 'Resume or manage' : 'Manage billing'}
              </button>
            ) : null}
            {showManage && cancelOffered(billingStatus) && !scheduledCancel ? (
              <button
                tabIndex={portalBusy || !checkoutEnabled ? -1 : 0}
                type="button"
                onClick={() => setCancelOpenFor(accountSession)}
                disabled={portalBusy || !checkoutEnabled}
                className="inline-flex items-center gap-2 rounded-md border border-border-control bg-control px-3 py-2 text-xs font-medium pointer-coarse:min-h-11 text-foreground-lighter transition hover:border-border-warning hover:bg-surface-200 hover:text-ink active:scale-[0.98] disabled:opacity-50 touch-manipulation"
              >
                <XCircleIcon className="h-4 w-4" />
                Cancel plan
              </button>
            ) : null}
            {onOpenUsage ? (
              <button
                tabIndex={0}
                type="button"
                onClick={onOpenUsage}
                className="inline-flex items-center gap-2 rounded-md border border-border-control bg-control px-3 py-2 text-xs font-medium pointer-coarse:min-h-11 text-foreground-light transition hover:border-border-control-hover hover:bg-surface-200 hover:text-ink active:scale-[0.98] touch-manipulation"
              >
                Billing &amp; usage
              </button>
            ) : null}
            {onOpenStore ? (
              <button
                tabIndex={0}
                type="button"
                onClick={onOpenStore}
                className="inline-flex items-center gap-2 rounded-md border border-border-control bg-control px-3 py-2 text-xs font-medium pointer-coarse:min-h-11 text-foreground-light transition hover:border-border-control-hover hover:bg-surface-200 hover:text-ink active:scale-[0.98] touch-manipulation"
              >
                {STORE_LABEL}
              </button>
            ) : null}
          </div>
        </div>
        {manageNotice ? (
          <p
            className={cn(
              'border-t border-border-muted bg-surface-75 px-4 py-2.5 text-xs text-foreground-light',
              chromeText.base,
            )}
          >
            {manageNotice}{' '}
            <a className="font-semibold text-accent" href={`mailto:${contactEmail}`}>
              {contactEmail}
            </a>
          </p>
        ) : null}
      </section>

      {!isStaff && !refund ? (
        <SubscriptionHealthCard
          planName={planDisplayName(membershipPlanId, catalog)}
          status={billingStatus ?? 'none'}
          periodEnd={sharedEntitlements?.me?.current_period_end ?? profile?.current_period_end}
          scheduledCancel={scheduledCancel}
          onOpenUsage={onOpenUsage}
        />
      ) : null}

      {cards.length > 0 ? (
        <h2 className="border-t border-border-default pt-4 heading-subSection text-ink">
          Plan comparison
        </h2>
      ) : null}

      {paidPlan?.priceConfirmed ? (
        <CycleSavingsBanner
          paidPlan={paidPlan}
          activeCycle={activeCycle}
          trialEligible={sharedEntitlements?.me?.trial_eligible}
          regionalAccess={isRegionalAccessPricing(model)}
        />
      ) : null}

      {paidPlan?.priceConfirmed ? (
        <CycleToggle
          cycles={model.availableCycles}
          value={activeCycle}
          monthlyCents={paidPlan.cyclePriceCents.month ?? paidPlan.priceCents}
          priceFor={(c) => paidPlan.cyclePriceCents[c]}
          onChange={setCycle}
          currencyFor={(interval) => planCurrencyForCycle(paidPlan, interval)}
        />
      ) : null}
      <div className="pcards pcards--pair">
        {cards.map(({ plan, cycle, featured }) => {
          const membership = staffPlanCardFlags(isStaff, true, membershipPlanId, plan);
          return (
            <PlanCard
              key={`${plan.id}:${cycle}`}
              plan={plan}
              cycle={cycle}
              featured={featured}
              labelFor={labelFor}
              isCurrent={membership.isCurrent}
              isPlanActive={membership.isPlanActive}
              accessIncluded={membership.accessIncluded}
              busy={checkout.isBusy(plan, cycle)}
              checkoutDisabled={
                checkoutBlocked(model, billingEnabled) || checkout.billingUnreadable
              }
              {...(plan.priceCents <= 0 ? freePlanCardMeter(plan) : {})}
              promoTrial={promo.appliedFor(plan.id, cycle)}
              {...(includedAccess
                ? {
                    freeActionLabel: companyIncludes
                      ? 'Your company pays for Pro'
                      : 'Starts when your included access ends',
                    freeActionDisabled: true,
                  }
                : scheduledCancel
                  ? { freeActionLabel: 'Starts when your plan ends', freeActionDisabled: true }
                  : billingRelationship
                    ? { freeActionLabel: 'Switch to Free in billing' }
                    : {})}
              onSelect={(selected) => checkout.select(selected, cycle)}
              {...(showManage ? { onManage: () => void manage() } : {})}
            />
          );
        })}
      </div>

      {paidPlan?.priceConfirmed &&
      !isStaff &&
      promoCodeOffered(membershipPlanId, billingStatus) &&
      !checkoutBlocked(model, billingEnabled) &&
      !checkout.billingUnreadable ? (
        <PromoCodeField
          promo={promo}
          planId={paidPlan.id}
          interval={activeCycle}
          currency={planCurrencyForCycle(paidPlan, activeCycle)}
        />
      ) : null}

      {successMessage ? <BillingReturnMessage message={successMessage} /> : null}
      {checkout.billingUnreadable && !successMessage ? (
        <p role="status" className="text-sm text-ink2">
          We could not confirm your plan just now. Nothing was charged.
        </p>
      ) : null}
      {checkout.error ? (
        <p role="alert" className="text-sm font-medium text-bad">
          {checkout.error}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm font-medium text-bad">
          {error}
        </p>
      ) : null}
    </div>
  );
}
