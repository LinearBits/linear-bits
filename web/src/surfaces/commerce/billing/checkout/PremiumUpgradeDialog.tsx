import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  CheckIcon,
  CrownIcon,
  Loader2Icon,
  LockKeyholeIcon,
  ShieldCheckIcon,
  XIcon,
} from 'lucide-react';
import type { BillingInterval } from '@linearbits/shared/billing/types';
import { jobsUpgradeBenefits } from '@linearbits/jobs-contracts/lib/billingCatalog';
import { analyticsOriginOf } from '@/lib/analytics/origin';
import { trackGa4Ecommerce } from '@/lib/analytics/ga4Ecommerce';
import { track, type AnalyticsFeature } from '@/lib/analytics/track';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { minorToMajor } from '@linearbits/shared/billing/money';
import { proFeatureForSource } from '@/lib/billing/proFeatures';
import { useFreeTierCopy } from '@/surfaces/commerce/billing/catalog/freeTierCopy';
import {
  describeAllowance,
  runsAndTracesPhrase,
  useRunAllowances,
  type PlanAllowance,
} from '@/surfaces/commerce/billing/catalog/planAllowances';
import { interviewUpgradeLede } from '@/surfaces/learning/learn/interview-setup/interviewSetup';
import { normalizeLearningProfile } from '@/domain/learn/learnProfile';
import { useDeviceLearnProfile } from '@/store/persistence/learnProfile';
import { CycleToggle } from '../cards/CycleToggle';
import { BillingValueRoiCard } from '../cards/BillingValueRoiCard';
import {
  CYCLE_LABELS,
  CYCLE_SUFFIX,
  checkoutBlocked,
  checkoutBlockedNotice,
  checkoutCurrencyNotice,
  defaultCycle,
  formatAmount,
  isRegionalAccessPricing,
  planCurrencyForCycle,
  usePricingModel,
  yearlySavingPercent,
} from '../catalog/pricingCatalog';
import { usePlanCheckout } from './usePlanCheckout';
import { PromoCodeField } from '../promo/PromoCodeField';
import { promoCtaLabel } from '../promo/promoCode';
import { UpgradeFeatureDetail } from './UpgradeFeatureDetail';
import { useParkedPromoCode, usePromoCode } from '../promo/usePromoCode';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { effectivePlanId, planHeldDuringOutage } from '@/platform';
import { useAuthOptional } from '@/platform/session/authContext';
import { STAFF_ACCESS_LEDE, STAFF_ACCESS_NAME, useStaffAccess } from '@/store/billing/staffAccess';
import type { PremiumUpgradeRequest } from '@/store/billing/premiumUpgradeContext';
import { premiumActionReturnUrls } from './pendingPremiumAction';
import './PremiumUpgradeDialog.css';

/**
 * Pro's headline benefits, in the order the pricing card sells them: learning
 * saved to the account, hosted runs, then AI. Numbers come from the catalog
 * allowances; an unknown allowance is described without one.
 */
function proBenefits(
  limits: string | null,
  isJobsApply: boolean,
  jobAppliesLimit: number | null,
  resumeSlots: number | null,
  aiRequests: PlanAllowance | null | undefined,
): string[] {
  if (isJobsApply) {
    return jobsUpgradeBenefits(jobAppliesLimit, resumeSlots);
  }
  const coach =
    aiRequests && aiRequests.limit !== 0
      ? `AI Coach (${describeAllowance(aiRequests, ['request', 'requests'])}) and AI solution review`
      : 'AI Coach and AI solution review';
  return [
    'Progress, notes, and plans saved to your account on every device',
    'Go and Java solutions, plus every Game Dojo',
    'Curated practice plans, company sets, timed assessments, and printable packs',
    limits
      ? `${limits.charAt(0).toUpperCase()}${limits.slice(1)}, with verified submissions`
      : 'Hosted code runs, debug traces, and verified submissions',
    coach,
    'Mid & Senior company interview loops, Depth Rooms & Mistake Journal',
    'Interviewer twists and Performance Lab after every solve',
  ];
}

const CYCLE_WORD: Record<BillingInterval, string> = {
  week: 'week',
  month: 'month',
  year: 'year',
};

export function PremiumUpgradeDialog({
  request,
  restoreFocusTo,
  onClose,
}: {
  request: PremiumUpgradeRequest;
  restoreFocusTo?: HTMLElement | null;
  onClose: () => void;
}) {
  const titleId = useId();
  const detailId = useId();
  const compareId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(restoreFocusTo ?? null);
  restoreFocusRef.current = restoreFocusTo ?? null;
  const model = usePricingModel();
  const freeCopy = useFreeTierCopy();
  const storedProfile = useDeviceLearnProfile();
  const namedLede = interviewUpgradeLede(normalizeLearningProfile(storedProfile.profile));
  const returnUrls = useMemo(
    () => premiumActionReturnUrls(request.returnPath),
    [request.returnPath],
  );
  const paidPlan = useMemo(
    () =>
      model.plans.find((plan) => plan.id === request.planId && plan.priceCents > 0) ??
      model.plans.find((plan) => plan.id === 'pro' && plan.priceCents > 0) ??
      model.plans.find((plan) => plan.priceCents > 0),
    [model.plans, request.planId],
  );
  const cycles = useMemo(
    () =>
      paidPlan?.availableCycles.filter((cycle) => (paidPlan.cyclePriceCents[cycle] ?? 0) > 0) ?? [],
    [paidPlan],
  );
  const requestedCycle = request.initialCycle;
  const promoParked = useParkedPromoCode();
  const initialCycle =
    requestedCycle && cycles.includes(requestedCycle)
      ? requestedCycle
      : defaultCycle(cycles, { promoParked });
  const [cycle, setCycle] = useState<BillingInterval | null>(null);
  const [showCompare, setShowCompare] = useState(false);
  const activeCycle = cycle && cycles.includes(cycle) ? cycle : initialCycle;
  const auth = useAuthOptional();
  const entitlements = useOptionalEntitlements();
  const isStaff = useStaffAccess();
  const signedIn = !!auth?.profile && !auth.isAnonymous;
  const profilePlan = effectivePlanId(
    auth?.profile?.plan_id,
    auth?.profile?.subscription_status,
    auth?.profile?.current_period_end,
  );
  const preCheckoutPlan =
    !signedIn || entitlements?.accountMismatch || isStaff
      ? 'free'
      : planHeldDuringOutage(
          entitlements?.meError === true,
          entitlements?.effectivePlanId,
          profilePlan,
        );
  const onPaidPlan = signedIn && !isStaff && preCheckoutPlan !== 'free';
  const promo = usePromoCode({
    planId: paidPlan?.priceConfirmed ? paidPlan.id : null,
    interval: activeCycle,
    enabled: !isStaff && !onPaidPlan,
  });
  const checkout = usePlanCheckout({
    onFree: onClose,
    plans: model.plans,
    promo,
    ...(returnUrls ? { returnUrls } : {}),
  });
  const price = paidPlan?.cyclePriceCents[activeCycle] ?? null;
  const currency = paidPlan ? planCurrencyForCycle(paidPlan, activeCycle) : 'usd';
  const monthlyPrice = paidPlan?.cyclePriceCents.month ?? paidPlan?.priceCents ?? 0;
  const trialEligible = entitlements?.me?.trial_eligible !== false;
  const trialDays = trialEligible ? (paidPlan?.cycleTrialDays[activeCycle] ?? 0) : 0;
  const livePriceConfirmed = Boolean(
    paidPlan?.priceConfirmed && price !== null && price > 0 && cycles.includes(activeCycle),
  );
  const planUnread = checkout.billingUnreadable;
  const blocked = !paidPlan || !livePriceConfirmed || checkoutBlocked(model) || planUnread;
  const current = paidPlan ? checkout.currentPlan === paidPlan.id : false;
  const included = checkout.staffAccess;
  const busy = paidPlan ? checkout.isBusy(paidPlan, activeCycle) : false;
  const appliedPromo = paidPlan ? promo.appliedFor(paidPlan.id, activeCycle) : null;
  const runAllowances = useRunAllowances(paidPlan?.id ?? 'pro');
  const paidRunSummary = runsAndTracesPhrase(runAllowances.paidRuns, runAllowances.paidTraces);
  const freeRunSummary = runsAndTracesPhrase(
    runAllowances.freeRuns?.limit === 0 ? null : runAllowances.freeRuns,
    runAllowances.freeTraces?.limit === 0 ? null : runAllowances.freeTraces,
  );
  const askedFor = proFeatureForSource(request.source);
  const isJobsApply =
    askedFor?.id === 'ai-apply' ||
    request.featureLabel === 'AI Apply' ||
    request.source.startsWith('jobs:');
  const jobAppliesLimit = paidPlan?.jobApplies?.limit ?? null;
  const benefits = proBenefits(
    paidRunSummary,
    isJobsApply,
    jobAppliesLimit,
    paidPlan?.resumeSlots?.limit ?? null,
    paidPlan?.aiRequests,
  );
  const feature = isJobsApply ? null : askedFor;
  const blockedMessage = planUnread
    ? 'We could not confirm your plan just now. Nothing was charged.'
    : blocked
      ? (checkoutBlockedNotice(model) ?? 'Pro checkout is unavailable right now.')
      : null;
  const regionalAccess = isRegionalAccessPricing(model);
  const title = included
    ? `${STAFF_ACCESS_NAME} already includes this`
    : request.title?.trim() || (isJobsApply ? 'Unlock AI Apply with Pro' : 'Upgrade to Pro');
  const lede = included
    ? STAFF_ACCESS_LEDE
    : request.lede?.trim() ||
      (!isJobsApply && namedLede) ||
      (isJobsApply
        ? 'Pick the jobs you want. AI Apply can submit with prior approval and pauses for new questions.'
        : 'Save your learning to your account on every device, run and verify code on the hosted judge, and get AI help when you are stuck.');

  // Once per dialog, keyed on the source that opened it. `feature:<key>` sources
  // carry the gated entitlement; anything that is not a known key is dropped by
  // the analytics allowlist rather than sent.
  const source = request.source;
  useEffect(() => {
    if (included) return;
    const feature = source.startsWith('feature:') ? source.slice('feature:'.length) : '';
    track('upgrade_dialog_view', {
      origin: analyticsOriginOf(source),
      ...(feature ? { feature: feature as AnalyticsFeature } : {}),
    });
    if (paidPlan && livePriceConfirmed && price !== null) {
      const majorPrice = minorToMajor(price, currency);
      trackGa4Ecommerce('select_item', {
        item_list_id: 'upgrade_dialog',
        item_list_name: 'Upgrade Dialog',
        currency: currency.toUpperCase(),
        value: majorPrice,
        items: [
          {
            item_id: paidPlan.id,
            item_name: paidPlan.name,
            item_category: 'subscription',
            item_variant: activeCycle,
            price: majorPrice,
            quantity: 1,
          },
        ],
      });
    }
  }, [source, included, paidPlan, livePriceConfirmed, price, activeCycle, currency]);

  useFocusTrap(true, panelRef, {
    onEscape: onClose,
    initialFocusSelector: '.premium-upgrade-dialog__close',
    restoreFocusRef,
  });
  useBodyScrollLock(true);

  useEffect(() => {
    const previousPremiumState = document.body.dataset.premiumUpgradeOpen;
    document.body.dataset.premiumUpgradeOpen = 'true';
    return () => {
      if (previousPremiumState === undefined) delete document.body.dataset.premiumUpgradeOpen;
      else document.body.dataset.premiumUpgradeOpen = previousPremiumState;
    };
  }, []);

  const cta = included
    ? STAFF_ACCESS_NAME
    : blocked
      ? model.loading
        ? 'Confirming live price…'
        : 'Checkout unavailable'
      : current
        ? 'Pro is active'
        : busy
          ? 'Opening secure checkout…'
          : appliedPromo
            ? promoCtaLabel(appliedPromo.trialDays)
            : trialDays > 0
              ? `Start ${trialDays}-day trial`
              : !checkout.signedIn
                ? 'Continue to Pro'
                : 'Unlock Pro now';

  const yearSave =
    paidPlan &&
    activeCycle === 'year' &&
    price &&
    currency === planCurrencyForCycle(paidPlan, 'month')
      ? yearlySavingPercent(monthlyPrice, price)
      : null;
  const terms =
    livePriceConfirmed && price !== null
      ? appliedPromo
        ? `${appliedPromo.headline} with ${appliedPromo.code} — ${formatAmount(0, currency)} today, then ${formatAmount(price, currency)} per ${CYCLE_WORD[activeCycle]}. Card required.`
        : trialDays > 0
          ? `${trialDays}-day trial for eligible new members, then ${formatAmount(price, currency)} per ${CYCLE_WORD[activeCycle]}.`
          : `${formatAmount(price, currency)} billed every ${CYCLE_WORD[activeCycle]}${
              yearSave ? ` — ${yearSave}% less than monthly` : ''
            }.`
      : model.loading
        ? 'Confirming the live price…'
        : null;

  return (
    <div
      className="premium-upgrade-dialog ph-no-capture"
      data-analytics-sensitive="true"
      data-source={request.source}
      role="presentation"
    >
      <button
        tabIndex={0}
        type="button"
        className="premium-upgrade-dialog__backdrop"
        aria-label="Close plans"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        className="premium-upgrade-dialog__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={detailId}
      >
        <header className="premium-upgrade-dialog__header">
          <p className="premium-upgrade-dialog__brand">
            <span className="premium-upgrade-dialog__mark" aria-hidden>
              <CrownIcon />
            </span>
            {included
              ? STAFF_ACCESS_NAME
              : request.eyebrow?.trim() || `LinearBits ${paidPlan?.name ?? 'Pro'}`}
            {!included && regionalAccess ? (
              <span className="premium-upgrade-dialog__tag">Regional Access pricing</span>
            ) : null}
          </p>
          <button
            tabIndex={0}
            type="button"
            className="premium-upgrade-dialog__close"
            aria-label="Close"
            onClick={onClose}
          >
            <XIcon aria-hidden />
          </button>
        </header>
        <div className="premium-upgrade-dialog__body" data-included={included ? 'true' : undefined}>
          <section className="premium-upgrade-dialog__story">
            {included ? null : request.featureLabel ? (
              <span className="premium-upgrade-dialog__unlock-chip">
                <LockKeyholeIcon aria-hidden /> Unlocks {request.featureLabel}
              </span>
            ) : null}
            <h2 id={titleId}>{title}</h2>
            <p id={detailId} className="premium-upgrade-dialog__lede">
              {lede}
            </p>
            {included ? null : (
              <>
                {feature ? (
                  <UpgradeFeatureDetail
                    feature={feature}
                    onFollow={request.source === `pro:${feature.id}` ? null : onClose}
                  />
                ) : null}
                <ul className="premium-upgrade-dialog__benefits" aria-label="Included with Pro">
                  {benefits.map((benefit) => (
                    <li key={benefit}>
                      <span aria-hidden>
                        <CheckIcon />
                      </span>
                      {benefit}
                    </li>
                  ))}
                </ul>
                <div className="mt-2">
                  <button
                    tabIndex={0}
                    type="button"
                    aria-expanded={showCompare}
                    aria-controls={showCompare ? compareId : undefined}
                    onClick={() => setShowCompare((open) => !open)}
                    className="text-left text-xs font-medium text-accent underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-accent pointer-coarse:min-h-11"
                  >
                    {showCompare ? 'Hide Free vs. Pro breakdown' : 'Compare Free vs. Pro'}
                  </button>
                  {showCompare ? (
                    <div
                      data-testid="upgrade-dialog-compare"
                      id={compareId}
                      role="region"
                      aria-label="Free and Pro comparison"
                      className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-3 rounded-md border border-edge bg-panel2/50 p-3 text-xs text-ink2"
                    >
                      <div>
                        <p className="font-semibold text-ink">Free</p>
                        <p className="mt-0.5 text-ink3">
                          {freeCopy.freeLead}. {freeCopy.keepsLine}
                          {freeRunSummary ? ` Includes ${freeRunSummary}.` : ''}
                        </p>
                      </div>
                      <div>
                        <p className="font-semibold text-ink">{paidPlan?.name ?? 'Pro'}</p>
                        <p className="mt-0.5 text-ink3">
                          Learning saved to your account on every device, hosted verification, AI
                          Coach, and more live boards.
                          {paidRunSummary ? ` Includes ${paidRunSummary}.` : ''}
                        </p>
                      </div>
                    </div>
                  ) : null}
                </div>
                <BillingValueRoiCard signedIn={checkout.signedIn} compact className="mt-3" />
              </>
            )}
          </section>

          {included ? (
            <section className="premium-upgrade-dialog__offer" aria-label="Staff access">
              <button
                tabIndex={0}
                type="button"
                className="premium-upgrade-dialog__primary"
                onClick={onClose}
              >
                <span>Continue</span>
              </button>
            </section>
          ) : (
            <section className="premium-upgrade-dialog__offer" aria-label="Choose Pro billing">
              {paidPlan?.priceConfirmed ? (
                <CycleToggle
                  cycles={cycles}
                  value={activeCycle}
                  monthlyCents={monthlyPrice}
                  priceFor={(option) => paidPlan.cyclePriceCents[option]}
                  onChange={setCycle}
                  // The terms line below states the cycle; no second note.
                  hint=""
                  currencyFor={(interval) => planCurrencyForCycle(paidPlan, interval)}
                />
              ) : null}

              {/* The toggle carries the prices; this line states what the
                  selected cycle bills (or the trial / promo terms). With no
                  live price the status message below says so once. */}
              <p className="premium-upgrade-dialog__terms" aria-live="polite">
                {terms ?? ''}
              </p>

              <button
                tabIndex={blocked || busy || current || included ? -1 : 0}
                type="button"
                className="premium-upgrade-dialog__primary"
                disabled={blocked || busy || current || included}
                onClick={() => paidPlan && !included && checkout.select(paidPlan, activeCycle)}
              >
                {busy ? (
                  <Loader2Icon className="premium-upgrade-dialog__spinner" aria-hidden />
                ) : null}
                <span>{cta}</span>
                {!busy && !included && livePriceConfirmed && price !== null ? (
                  <small>{`${formatAmount(price, currency)}${CYCLE_SUFFIX[activeCycle]}`}</small>
                ) : null}
              </button>

              {paidPlan && !blocked && !current ? (
                <PromoCodeField
                  promo={promo}
                  planId={paidPlan.id}
                  interval={activeCycle}
                  currency={currency}
                  className="premium-upgrade-dialog__promo"
                />
              ) : null}

              {checkout.pendingPlanName ? (
                <p className="premium-upgrade-dialog__message" role="status">
                  Sign in to continue. Your {CYCLE_LABELS[activeCycle].toLowerCase()} selection is
                  saved, and your location-based price will be rechecked before checkout.
                </p>
              ) : checkout.error ? (
                <p
                  className="premium-upgrade-dialog__message premium-upgrade-dialog__message--error"
                  role="alert"
                >
                  {checkout.error}
                </p>
              ) : blockedMessage ? (
                <p className="premium-upgrade-dialog__message" role="status">
                  {blockedMessage}
                </p>
              ) : null}

              <ul className="premium-upgrade-dialog__trust" aria-label="Purchase assurances">
                <li>
                  <ShieldCheckIcon aria-hidden /> Secure Stripe checkout
                </li>
                <li>Cancel anytime</li>
                <li>{checkoutCurrencyNotice(model)}</li>
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
