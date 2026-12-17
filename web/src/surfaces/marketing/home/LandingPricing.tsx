import { useEffect, useState } from 'react';
import {
  CycleToggle,
  PlanCard,
  usePlanCheckout,
  type BillingCycle,
} from '@/surfaces/commerce/billing';
import { staffPlanCardFlags } from '@/store/billing/staffAccess';
import {
  checkoutBlocked,
  checkoutBlockedNotice,
  checkoutCurrencyNotice,
  defaultCycle,
  featureLabeler,
  pricingCardSlotsForCycle,
  freePlanCardMeter,
  isRegionalAccessPricing,
  planCurrencyForCycle,
  regionalAccessPending,
  usePricingModel,
} from '@/surfaces/commerce/billing';
import { PromoCodeField } from '@/surfaces/commerce/billing/promo/PromoCodeField';
import { useParkedPromoCode, usePromoCode } from '@/surfaces/commerce/billing/promo/usePromoCode';
import { subscribeAppLocation } from '@/lib/navigation/useAppLocation';
import { useSiteStats } from '@/shell/config/siteStats';
import { useFreeTierCopy } from '@/surfaces/commerce/billing/catalog/freeTierCopy';
import { PRICING_SECTION_ID, scrollToPricing, wantsPricingAnchor } from './pricingAnchor';
import { DocLink } from './landingLinks';
import { COMPARE_CTA } from '@/lib/chrome/landingCta';
import './home.css';

/** Landing pricing section: the same catalog-driven cards as the /pricing page. */
export function LandingPricing({
  onStartFree,
  learnEnabled,
  onManagePlan,
  onComparePlans,
  compareHref,
}: {
  onStartFree: () => void;
  /**
   * False when an operator has switched the learn product off. `onStartFree`
   * then only scrolls to the method band, so the free card must not keep
   * promising "Start free" — it signs nobody up.
   */
  learnEnabled: boolean;
  /** Profile route — billing portal for people who already subscribe. */
  onManagePlan: () => void;
  /** Dedicated pricing page with the full feature matrix. */
  onComparePlans: () => void;
  /** Canonical `/pricing` path so the comparison link is a real, crawlable anchor. */
  compareHref?: string | undefined;
}) {
  const model = usePricingModel();
  // null until the catalog answers: the available cycles are not known on the
  // first render, and defaulting to month before then would flip the toggle
  // under the visitor once weekly arrives.
  const [cycle, setCycle] = useState<BillingCycle | null>(null);
  const promoParked = useParkedPromoCode();
  const activeCycle = cycle ?? defaultCycle(model.availableCycles, { promoParked });
  const paid = model.plans.find((p) => p.priceCents > 0);
  // Only a code a `?promo=` link parked shows here; typing one is /pricing's job.
  const promo = usePromoCode({
    planId: paid?.priceConfirmed ? paid.id : null,
    interval: activeCycle,
  });
  const checkout = usePlanCheckout({ onFree: onStartFree, plans: model.plans, promo });
  const onPaidPlan = checkout.signedIn && !checkout.staffAccess && checkout.currentPlan !== 'free';

  useEffect(() => {
    // `/home#pricing` lands above the fold: the hash resolves before this section mounts,
    // so honour it once the cards have a layout box — and again when Back/Forward
    // or an in-app write arrives at the anchor later.
    let frame = 0;
    let wasTarget = false;
    const follow = () => {
      const isTarget = wantsPricingAnchor();
      const arrived = isTarget && !wasTarget;
      wasTarget = isTarget;
      if (!arrived) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => scrollToPricing('instant'));
    };
    follow();
    const unsubscribe = subscribeAppLocation(follow);
    return () => {
      cancelAnimationFrame(frame);
      unsubscribe();
    };
  }, []);

  const labelFor = featureLabeler(model);
  const { problemCount } = useSiteStats();
  const copy = useFreeTierCopy(problemCount);
  const cards = pricingCardSlotsForCycle(model.plans, activeCycle);

  return (
    <section
      id={PRICING_SECTION_ID}
      className="lp-band lp-pricing border-t border-border-default bg-studio"
      aria-labelledby="pricing-title"
      data-cycle={activeCycle}
    >
      <div className="lp-wrap lp-sechead lp-pricing__head">
        <p className="lp-kick heading-meta">Simple pricing</p>
        <h2 id="pricing-title">
          {paid ? 'Start free. Go Pro when you need more.' : 'Practice for free'}
        </h2>

        {isRegionalAccessPricing(model) && !regionalAccessPending(model) ? (
          <p className="lp-body lp-body--tight">
            Regional Access pricing gives you the same Pro plan at a lower US dollar price. Stripe
            shows the final local amount at checkout.
          </p>
        ) : null}
        <p className="lp-body">{paid ? copy.heroLede : copy.faqAnswer}</p>

        {paid?.priceConfirmed ? (
          <CycleToggle
            cycles={model.availableCycles}
            value={activeCycle}
            monthlyCents={paid.cyclePriceCents.month ?? paid.priceCents}
            priceFor={(c) => paid.cyclePriceCents[c]}
            onChange={setCycle}
            currencyFor={(interval) => planCurrencyForCycle(paid, interval)}
          />
        ) : null}

        <div className="pcards pcards--pair">
          {cards.map(({ plan, cycle, featured }) => {
            const membership = staffPlanCardFlags(
              checkout.staffAccess,
              checkout.signedIn,
              checkout.currentPlan,
              plan,
            );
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
                promoTrial={promo.appliedFor(plan.id, cycle)}
                busy={checkout.isBusy(plan, cycle)}
                checkoutDisabled={checkoutBlocked(model) || checkout.billingUnreadable}
                // A paying member leaves for Free in billing. "Start free" sent
                // them into the first-room walk with the subscription running.
                onSelect={(selected) =>
                  selected.priceCents <= 0 && onPaidPlan
                    ? onManagePlan()
                    : checkout.select(selected, cycle)
                }
                onManage={onManagePlan}
                {...(plan.priceCents <= 0 ? freePlanCardMeter(plan) : {})}
                {...(plan.priceCents <= 0 && !learnEnabled
                  ? { freeActionLabel: 'See how it works' }
                  : {})}
                {...(plan.priceCents <= 0 && onPaidPlan
                  ? { freeActionLabel: 'Switch to Free in billing' }
                  : {})}
              />
            );
          })}
        </div>

        {paid?.priceConfirmed &&
        !onPaidPlan &&
        !checkout.staffAccess &&
        !checkoutBlocked(model) &&
        !checkout.billingUnreadable ? (
          <PromoCodeField
            promo={promo}
            planId={paid.id}
            interval={activeCycle}
            currency={planCurrencyForCycle(paid, activeCycle)}
            quietUntilUsed
          />
        ) : null}

        {checkout.billingUnreadable ? (
          <p role="status" className="lp-pricing__alert">
            We could not confirm your plan just now. Nothing was charged.
          </p>
        ) : null}
        {checkout.error ? (
          <p role="alert" className="lp-pricing__alert lp-pricing__alert--bad">
            {checkout.error}
          </p>
        ) : null}
        {checkout.pendingPlanName ? (
          <p role="status" className="lp-pricing__alert">
            Sign in to continue. We’ll confirm your {checkout.pendingPlanName} plan and regional
            price before checkout.
          </p>
        ) : null}

        <p className="lp-pricing__foot">
          {checkoutBlockedNotice(model) ??
            `Secure Stripe checkout · Cancel anytime · ${checkoutCurrencyNotice(model)}`}
          {' · '}
          <DocLink href={compareHref} onClick={onComparePlans}>
            {paid ? COMPARE_CTA : 'View plan details'} <span aria-hidden>→</span>
          </DocLink>
        </p>
      </div>
    </section>
  );
}
