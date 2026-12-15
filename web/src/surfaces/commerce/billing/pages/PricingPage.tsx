import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { trackGa4Ecommerce } from '@/lib/analytics/ga4Ecommerce';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import { isExperimentsEnabled } from '@/lib/featureFlags/experimentsAccess';
import { breadcrumbNode, faqNode, softwareApplicationNode, webPageNode } from '@/lib/seo';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAuthOptional } from '@/platform/session/authContext';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useSiteStats } from '@/shell/config/siteStats';
import { LandingSiteFooterSlot } from '@/components/shared/surfaceSlots';
import { openInterviewCanvasTab } from '@/lib/navigation/openInterviewCanvas';
import { useWorkspaceNavigation } from '@/store/workspace';
import { planDisplayName } from '@/platform';
import { CycleSavingsBanner } from '../cards/CycleSavingsBanner';
import { CycleToggle } from '../cards/CycleToggle';
import { BillingValueRoiCard } from '../cards/BillingValueRoiCard';
import { PlanCard, type BillingCycle } from '../cards/PlanCard';
import { PricingComparison } from './PricingComparison';
import {
  PRICING_COMPARE_ANCHOR,
  consumePricingCompareRequest,
  pricingCompareRequested,
} from './pricingCompareIntent';
import {
  checkoutCurrencyNotice,
  defaultCycle,
  featureLabeler,
  formatAmount,
  planCurrencyForCycle,
  isRegionalAccessPricing,
  regionalAccessPending,
  pricingCardSlotsForCycle,
  freePlanCardMeter,
  usePricingModel,
  checkoutBlocked,
  checkoutBlockedNotice,
} from '../catalog/pricingCatalog';
import { usePlanCheckout } from '../checkout/usePlanCheckout';
import { PromoCodeField } from '../promo/PromoCodeField';
import { useParkedPromoCode, usePromoCode } from '../promo/usePromoCode';
import {
  staffPlanCardFlags,
  STAFF_ACCESS_LEDE,
  STAFF_ACCESS_NAME,
} from '@/store/billing/staffAccess';
import '@/styles/marketing-tokens.css';
import './PricingPage.css';
import { useFreeTierCopy } from '../catalog/freeTierCopy';
import { minorToMajor } from '@/lib/utils/currencyMinorUnits';
import { cycleFromUrl, faqEntries, yearOfferFromUrl } from './pricingFaq';

/** ISO 8601 period per cycle, for schema.org `billingDuration`. */
const BILLING_DURATION: Record<BillingCycle, string> = {
  week: 'P1W',
  month: 'P1M',
  year: 'P1Y',
};

/** Cycle noun used in the structured-data offer name ("Pro (yearly)"). */
const CYCLE_NOUN: Record<BillingCycle, string> = {
  week: 'weekly',
  month: 'monthly',
  year: 'yearly',
};

/** Dedicated pricing route: cycle toggle, Free + Pro cards, the collapsible matrix, and FAQ. */
export function PricingPage() {
  const model = usePricingModel();
  const { problemCount } = useSiteStats();
  const copy = useFreeTierCopy(problemCount);
  const paidPlan = model.plans.find((plan) => plan.priceCents > 0);
  const regionalAccess = isRegionalAccessPricing(model);
  const faq = faqEntries(copy, model.source === 'catalog' ? paidPlan : undefined, model);
  // Offers come from the live billing catalog rather than a second hardcoded
  // price list, so structured data can never quote a stale number.
  useSeoRoute('pricing', ({ origin, route }) => [
    webPageNode(origin, {
      path: route.path,
      name: route.title,
      description: route.description,
      breadcrumb: [{ name: 'Pricing', path: route.path }],
    }),
    breadcrumbNode(origin, route.path, [{ name: 'Pricing', path: route.path }]),
    softwareApplicationNode(
      origin,
      model.plans
        .filter((plan) => plan.priceConfirmed || plan.priceCents === 0)
        .flatMap((plan) => {
          const planRegionalAccess = plan.priceCents > 0 && plan.priceBook === 'access';
          const monthCurrency = planCurrencyForCycle(plan, 'month').toUpperCase();
          return [
            {
              name: planRegionalAccess ? `${plan.name} (Regional Access)` : plan.name,
              price: minorToMajor(plan.priceCents, monthCurrency),
              priceCurrency: monthCurrency,
              description: planRegionalAccess
                ? `Regional Access pricing. ${plan.description}`
                : plan.description,
              ...(plan.priceCents > 0 ? { billingDuration: 'P1M' } : {}),
            },
            // Every non-month cycle the plan sells, so structured data matches the
            // toggle rather than only the two cycles that predate plan_prices.
            ...plan.availableCycles
              .filter((cycle) => cycle !== 'month')
              .map((cycle) => {
                const priceCurrency = planCurrencyForCycle(plan, cycle).toUpperCase();
                return {
                  name: `${plan.name}${planRegionalAccess ? ' (Regional Access)' : ''} (${CYCLE_NOUN[cycle]})`,
                  price: minorToMajor(plan.cyclePriceCents[cycle] ?? 0, priceCurrency),
                  priceCurrency,
                  description: planRegionalAccess
                    ? `Regional Access pricing. ${plan.description}`
                    : plan.description,
                  billingDuration: BILLING_DURATION[cycle],
                };
              }),
          ];
        }),
    ),
    faqNode(
      origin,
      route.path,
      faq.map((entry) => ({ question: entry.q, answer: entry.a })),
    ),
  ]);
  const {
    goHome,
    enterBrowse,
    enterProfile,
    enterPlans,
    enterAbout,
    enterCourseMap,
    enterMindMaps,
    enterDojo,
    enterExperiments,
    enterMemoryLanguage,
    enterMemoryRooms,
    enterCertifications,
    enterMemoryAlphabet,
    enterProblems,
    enterPatternVerse,
    enterMobile,
    navigateToAppUrl,
  } = useWorkspaceNavigation();
  const learnEnabled = useFeatureFlag('learn');
  const plansEnabled = useFeatureFlag('plans');
  const interviewEnabled = useFeatureFlag('interview');
  const interviewCanvasEnabled = useFeatureFlag('interview_canvas');
  const dojoEnabled = useFeatureFlag('dojo');
  const mindMapsEnabled = useFeatureFlag('mind_maps');
  const roomsEnabled = useFeatureFlag('memory_rooms');
  const mobileEnabled = useFeatureFlag('mobile');
  const certsEnabled = useFeatureFlag('certifications');
  const alphabetEnabled = useFeatureFlag('memory_alphabet');
  const patternVerseEnabled = useFeatureFlag('pattern_verse');
  const memoryLanguageEnabled = useFeatureFlag('memory_language');
  useAppHeader({
    title: 'Pricing',
    onBack: goHome,
    backLabel: 'Back to home',
  });
  const auth = useAuthOptional();
  const signedIn = !!auth?.profile && !auth.isAnonymous;
  const openLibrary = useCallback(() => {
    enterBrowse();
  }, [enterBrowse]);
  const startFree = useCallback(() => {
    if (signedIn) enterBrowse();
    else openAuthDialog({ tab: 'signup', source: 'pricing-create-account' });
  }, [enterBrowse, signedIn]);
  const labelFor = featureLabeler(model);
  // Seeded from `?cycle=` when present, otherwise null until the catalog
  // answers — see LandingPricing for why this is not seeded with a concrete
  // cycle. A requested cycle the catalog does not sell falls back to the
  // default rather than pinning a toggle with no matching radio.
  const [cycle, setCycle] = useState<BillingCycle | null>(cycleFromUrl);
  // "Compare Free and Pro" links land on the open matrix. Read once, so a
  // later close sticks.
  const [compareOnArrival] = useState(pricingCompareRequested);
  const [compareOpen, setCompareOpen] = useState(compareOnArrival);
  const plansRef = useRef<HTMLElement>(null);
  const compareHeadingRef = useRef<HTMLHeadingElement>(null);
  const faqHeadingRef = useRef<HTMLHeadingElement>(null);
  const jumpToSection = (section: HTMLElement | null) => {
    section?.focus({ preventScroll: true });
    section?.scrollIntoView?.({ block: 'start' });
  };
  const showComparison = () => {
    setCompareOpen(true);
    jumpToSection(compareHeadingRef.current);
  };

  useEffect(() => {
    if (!compareOnArrival) return;
    consumePricingCompareRequest();
    const frame = requestAnimationFrame(() =>
      document.getElementById(PRICING_COMPARE_ANCHOR)?.scrollIntoView({ block: 'start' }),
    );
    return () => cancelAnimationFrame(frame);
  }, [compareOnArrival]);
  const showYearOffer = yearOfferFromUrl();
  const promoParked = useParkedPromoCode();
  const activeCycle =
    cycle && model.availableCycles.includes(cycle)
      ? cycle
      : defaultCycle(model.availableCycles, { promoParked });
  const priceCurrency = (
    paidPlan ? planCurrencyForCycle(paidPlan, activeCycle) : model.pricingContext.base_currency
  ).toUpperCase();
  // A parked `?promo=` code is previewed once the live price is known; the
  // field itself only shows where a guest or a Free member can buy.
  const promo = usePromoCode({
    planId: paidPlan?.priceConfirmed ? paidPlan.id : null,
    interval: activeCycle,
  });
  const checkout = usePlanCheckout({ onFree: startFree, plans: model.plans, promo });
  const cards = useMemo(
    () => pricingCardSlotsForCycle(model.plans, activeCycle),
    [model.plans, activeCycle],
  );
  const viewedListRef = useRef('');
  useEffect(() => {
    if (model.source !== 'catalog' || cards.length === 0) return;
    const key = `${priceCurrency}:${activeCycle}:${cards.map((c) => `${c.plan.id}:${c.plan.cyclePriceCents[c.cycle] ?? c.plan.priceCents}`).join(',')}`;
    if (viewedListRef.current === key) return;
    viewedListRef.current = key;
    trackGa4Ecommerce('view_item_list', {
      item_list_id: 'pricing_plans',
      item_list_name: 'Pricing Plans',
      currency: priceCurrency,
      items: cards.map((card) => ({
        item_id: card.plan.id,
        item_name: card.plan.name,
        item_category: 'subscription',
        item_variant: card.cycle,
        price: minorToMajor(
          card.plan.cyclePriceCents[card.cycle] ?? card.plan.priceCents,
          priceCurrency,
        ),
        quantity: 1,
      })),
    });
  }, [activeCycle, cards, model.source, priceCurrency]);
  const currentPlanMeta = model.plans.find((plan) => plan.id === checkout.currentPlan);
  const onStaffAccess = checkout.staffAccess;
  const onPaidPlan = checkout.signedIn && !onStaffAccess && checkout.currentPlan !== 'free';
  // Never default to "Pro": a subscriber on any other paid plan was being told
  // they were on Pro, and then told the Pro-only tools were theirs.
  const currentPlanName = currentPlanMeta?.name ?? planDisplayName(checkout.currentPlan);
  const savedPlan = currentPlanMeta?.grants('personalization') ?? false;
  const showPromo =
    !onStaffAccess &&
    !onPaidPlan &&
    !checkoutBlocked(model) &&
    !checkout.billingUnreadable &&
    Boolean(paidPlan?.priceConfirmed);
  const blockedNotice = checkoutBlockedNotice(model);
  const paidCheckoutBlocked = checkoutBlocked(model);
  const trust = ['Secure Stripe checkout', 'Cancel anytime', checkoutCurrencyNotice(model)];

  return (
    <div className="mk pricing-page relative isolate flex h-full flex-col overflow-hidden">
      <div className="pricing-page__scroll min-h-0 flex-1 overflow-y-auto">
        <div className="pricing-page__body">
          <header className="pxp-hero" aria-labelledby="pricing-page-title">
            <span className="pxp-kicker">
              {onStaffAccess
                ? 'Your access'
                : onPaidPlan
                  ? 'Your plan'
                  : regionalAccess
                    ? 'Regional Access pricing'
                    : 'Pricing'}
            </span>
            {onStaffAccess ? (
              <>
                <h1 id="pricing-page-title">{STAFF_ACCESS_NAME}</h1>
                <p className="pxp-lede">{STAFF_ACCESS_LEDE}</p>
              </>
            ) : onPaidPlan ? (
              <>
                <h1 id="pricing-page-title">
                  You&apos;re on {currentPlanName}.
                  {savedPlan ? <span> Your learning is saved.</span> : null}
                </h1>
              </>
            ) : (
              <>
                <h1 id="pricing-page-title">Simple pricing. Start free.</h1>
                <p className="pxp-lede">{copy.heroLede}</p>
                {regionalAccess && !regionalAccessPending(model) ? (
                  <p className="pxp-lede pxp-lede--small">
                    Same Pro benefits at a lower USD base price for your region. Stripe shows the
                    final local amount at checkout.
                  </p>
                ) : null}
              </>
            )}
            {showYearOffer && paidPlan?.cyclePriceCents.year ? (
              <p className="pxp-lede pxp-lede--small" role="status">
                Keep your learning across the year — yearly Pro is{' '}
                {formatAmount(
                  paidPlan.cyclePriceCents.year,
                  planCurrencyForCycle(paidPlan, 'year'),
                )}
                , billed once. Your progress, notes, and plans stay saved to your account, without
                renewing every seven days.
                {onPaidPlan ? ' Open billing to switch from weekly to yearly.' : ''}
              </p>
            ) : null}
            {onPaidPlan ? (
              <div className="pxp-status" role="status">
                <span className="pxp-status__icon" aria-hidden>
                  ★
                </span>
                <div className="pxp-status__copy">
                  <strong>{currentPlanName} is active on this account</strong>
                  <p>
                    {showYearOffer
                      ? 'Open billing to switch this weekly plan to yearly, update payment, or cancel.'
                      : 'Open billing to switch billing cycle, update payment, or cancel.'}
                  </p>
                </div>
                <button type="button" onClick={enterProfile} className="pxp-status__action">
                  Manage billing
                </button>
              </div>
            ) : null}
          </header>

          <nav className="pxp-nav" aria-label="Pricing sections">
            <button type="button" onClick={() => jumpToSection(plansRef.current)}>
              Plans
            </button>
            <button type="button" onClick={showComparison}>
              Compare plans
            </button>
            <button type="button" onClick={() => jumpToSection(faqHeadingRef.current)}>
              Questions
            </button>
          </nav>

          <section aria-label="Plans" className="pxp-plans" ref={plansRef} tabIndex={-1}>
            {paidPlan?.priceConfirmed ? (
              <div className="pxp-cycle">
                <CycleToggle
                  cycles={model.availableCycles}
                  value={activeCycle}
                  monthlyCents={paidPlan.cyclePriceCents.month ?? paidPlan.priceCents}
                  priceFor={(c) => paidPlan.cyclePriceCents[c]}
                  onChange={setCycle}
                  currencyFor={(interval) => planCurrencyForCycle(paidPlan, interval)}
                />
                <div className="mt-3">
                  <CycleSavingsBanner
                    paidPlan={paidPlan}
                    activeCycle={activeCycle}
                    regionalAccess={regionalAccess}
                  />
                </div>
              </div>
            ) : null}

            <div className="pcards pcards--pair">
              {cards.map(({ plan, cycle, featured }) => {
                const membership = staffPlanCardFlags(
                  onStaffAccess,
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
                    {...(plan.priceCents <= 0 ? freePlanCardMeter(plan) : {})}
                    {...(plan.priceCents <= 0 && onPaidPlan
                      ? { freeActionLabel: 'Switch to Free in billing' }
                      : {})}
                    isCurrent={membership.isCurrent}
                    isPlanActive={membership.isPlanActive}
                    accessIncluded={membership.accessIncluded}
                    promoTrial={promo.appliedFor(plan.id, cycle)}
                    busy={checkout.isBusy(plan, cycle)}
                    checkoutDisabled={paidCheckoutBlocked || checkout.billingUnreadable}
                    // A paying member leaves for Free in billing. "Start free"
                    // dropped them into Learn with the subscription still running.
                    onSelect={(selected) =>
                      selected.priceCents <= 0 && onPaidPlan
                        ? enterProfile()
                        : checkout.select(selected, cycle)
                    }
                    onManage={enterProfile}
                  />
                );
              })}
            </div>

            {showPromo && paidPlan ? (
              <PromoCodeField
                promo={promo}
                planId={paidPlan.id}
                interval={activeCycle}
                currency={planCurrencyForCycle(paidPlan, activeCycle)}
              />
            ) : null}

            {checkout.error ? (
              <p role="alert" className="pxp-alert pxp-alert--bad">
                {checkout.error}
              </p>
            ) : null}
            {checkout.pendingPlanName ? (
              <p role="status" className="pxp-alert">
                Sign in to continue — your {checkout.pendingPlanName} selection and location-based
                price will be rechecked before checkout opens.
              </p>
            ) : null}
            {blockedNotice ? <p className="pxp-alert">{blockedNotice}</p> : null}
            {model.billingEnabled === false && !model.loading && model.source === 'catalog' ? (
              <section
                data-testid="oss-self-host-cloud-bridge"
                aria-label="Self-hosted instance and Managed Cloud options"
                className="mt-3 rounded-lg border border-edge bg-panel p-4 text-xs space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-sm text-ink">Self-hosted instance</strong>
                  <span className="rounded-full bg-good/15 px-2.5 py-0.5 font-mono text-2xs font-semibold text-good">
                    Checkout disabled
                  </span>
                </div>
                <p className="text-ink2">
                  The application uses Business Source License 1.1. Check the license map for
                  production permissions and separate terms for Canvas, packages and content.
                </p>
                <div className="grid gap-2 grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] pt-1">
                  <div className="rounded-lg border border-edge/70 bg-bg/60 p-2.5">
                    <strong className="block text-ink">1. Local Code Runner</strong>
                    <span className="text-ink3">
                      Run JS in your browser or attach a local Piston judge via{' '}
                      <code>make community-dev</code>.
                    </span>
                  </div>
                  <div className="rounded-lg border border-edge/70 bg-bg/60 p-2.5">
                    <strong className="block text-ink">2. Free BYOK AI Keys</strong>
                    <span className="text-ink3">
                      Connect your own OpenAI, Gemini, Anthropic, or Grok key in Profile →
                      Integrations.
                    </span>
                  </div>
                  <div className="rounded-lg border border-edge/70 bg-bg/60 p-2.5">
                    <strong className="block text-ink">3. Managed Cloud Pro</strong>
                    <span className="text-ink3">
                      Prefer zero server setup? Hosted 6-language judging, time-travel debug, and AI
                      Apply run on LinearBits Cloud.
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={enterProfile}
                    className="rounded-lg border border-edge bg-panel2 px-3 py-1.5 font-semibold text-ink hover:border-accent/50"
                  >
                    Configure BYOK AI Keys
                  </button>
                  <button
                    type="button"
                    onClick={showComparison}
                    className="rounded-lg border border-accent/40 bg-accent/15 px-3 py-1.5 font-semibold text-accent hover:bg-accent/25"
                  >
                    Compare Free vs. Managed Cloud Pro
                  </button>
                </div>
              </section>
            ) : null}
            {checkout.billingUnreadable ? (
              <p role="status" className="pxp-alert">
                We could not confirm your plan just now. Nothing was charged.
              </p>
            ) : null}

            {!paidCheckoutBlocked ? (
              <ul className="pxp-trust" aria-label="Billing guarantees">
                {trust.map((label) => (
                  <li key={label}>
                    <span className="pxp-trust__ok" aria-hidden>
                      ✓
                    </span>
                    {label}
                  </li>
                ))}
              </ul>
            ) : null}
            <BillingValueRoiCard signedIn={checkout.signedIn} className="mt-5" />
          </section>

          <section
            id={PRICING_COMPARE_ANCHOR}
            className="pxp-section"
            aria-labelledby="pricing-compare-title"
          >
            <h2
              id="pricing-compare-title"
              ref={compareHeadingRef}
              tabIndex={-1}
              className="pxp-section__title"
            >
              Compare plans
            </h2>
            {/* Closed by default: the two cards answer most buyers. The matrix
                stays in the DOM for crawlers and find-in-page, and opens on its
                own for "Compare Free and Pro" links (`/pricing#compare`). */}
            <details
              className="pxp-compare"
              open={compareOpen}
              onToggle={(event) => setCompareOpen(event.currentTarget.open)}
            >
              <summary>Every feature, Free and Pro side by side</summary>
              <PricingComparison model={model} cycle={activeCycle} />
            </details>
          </section>

          <section className="pxp-section" aria-labelledby="pricing-faq-title">
            <h2
              id="pricing-faq-title"
              className="pxp-section__title"
              ref={faqHeadingRef}
              tabIndex={-1}
            >
              Common questions
            </h2>
            <div className="pxp-faq">
              {faq.map(({ q, a }) => (
                <details key={q}>
                  <summary>{q}</summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
          </section>
        </div>

        {/* Same company footer as `/`, so Terms · Privacy · Refunds are one
            scroll away from the checkout CTAs rather than only behind the
            sign-in popover. */}
        <div className="pxp-footer">
          <LandingSiteFooterSlot
            onOpenLearn={openLibrary}
            onOpenPlans={enterPlans}
            onOpenAbout={enterAbout}
            onOpenCanvas={openInterviewCanvasTab}
            onNavigate={navigateToAppUrl}
            onOpenCourseMap={() => enterCourseMap()}
            {...(memoryLanguageEnabled ? { onOpenBigOCity: () => enterMemoryLanguage() } : {})}
            {...(roomsEnabled ? { onOpenMemoryRooms: enterMemoryRooms } : {})}
            {...(mobileEnabled ? { onOpenReviewDeck: enterMobile } : {})}
            {...(mindMapsEnabled ? { onOpenMindMaps: () => enterMindMaps() } : {})}
            {...(certsEnabled ? { onOpenCertifications: enterCertifications } : {})}
            {...(alphabetEnabled ? { onOpenMemoryAlphabet: enterMemoryAlphabet } : {})}
            {...(learnEnabled ? { onOpenProblems: enterProblems } : {})}
            {...(learnEnabled && patternVerseEnabled
              ? { onOpenPatternVerse: enterPatternVerse }
              : {})}
            {...(dojoEnabled ? { onOpenDojo: () => enterDojo() } : {})}
            {...(isExperimentsEnabled() ? { onOpenExperiment: enterExperiments } : {})}
            showLearn={learnEnabled}
            showPlans={plansEnabled}
            showInterview={interviewEnabled && interviewCanvasEnabled}
            showSectionJumps={false}
          />
        </div>
      </div>
    </div>
  );
}
