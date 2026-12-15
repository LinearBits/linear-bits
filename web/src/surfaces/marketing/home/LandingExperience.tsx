import { lazy, Suspense, useEffect, useMemo, useRef, type RefObject } from 'react';
import { ArrowRight } from 'lucide-react';
import type { FaqEntry } from '@/lib/seo';
import { FREE_ROOM_HREF } from '@/surfaces/account/onboarding/freeRoom';
import {
  pricingCompareHref,
  requestPricingCompare,
} from '@/surfaces/commerce/billing/pages/pricingCompareIntent';
import { CtaLink } from './landingLinks';
import { PRIMARY_CTA } from '@/lib/chrome/landingCta';
import type { HeroVariant, StartPlacement } from './heroCopy';
import { PRICING_SECTION_ID } from './pricingAnchor';
import { HOME_HREFS, JOURNEY, visibleByFlag, type HomeFlags } from './homeContent';
import { HomeHero } from './HomeHero';
import { JourneyMap } from './JourneyMap';
import { MemoryReel } from './MemoryReel';
import { FeatureAtlas } from './FeatureAtlas';
import { CityBand } from './CityBand';
import { CareerCompanionBand } from './CareerCompanionBand';
import { HandArrow } from './HandArrow';

const LandingPricing = lazy(() =>
  import('./LandingPricing').then((module) => ({ default: module.LandingPricing })),
);

function LandingPricingFallback() {
  // Carries the anchor id so a "#pricing" link lands here before the cards arrive.
  return (
    <section id={PRICING_SECTION_ID} className="lp-band lp-pricing" aria-labelledby="pricing-title">
      <div className="lp-wrap lp-sechead lp-pricing__head">
        <p className="lp-kick">Simple pricing</p>
        <h2 id="pricing-title">Learn for free. Save with Pro.</h2>
      </div>
    </section>
  );
}

function FaqSection({ faq }: { faq: readonly FaqEntry[] }) {
  return (
    <section className="lp-band lp-faq" id="faq" aria-labelledby="landing-faq-title">
      <div className="lp-wrap lp-faq__grid">
        <header className="lp-sechead">
          <p className="lp-kick">Before you start</p>
          <h2 id="landing-faq-title">Questions, answered</h2>
        </header>
        {/* Rendered from the same array the FAQPage JSON-LD is built from —
            markup for questions that are not on the page is a policy breach. */}
        <div className="lp-faq__list">
          {faq.map(({ question, answer }, index) => (
            <details key={question} className="lp-faq__item" open={index === 0}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function FinalSection({
  learnEnabled,
  jobsEnabled,
  onStart,
  onBrowse,
}: {
  learnEnabled: boolean;
  jobsEnabled: boolean;
  onStart: () => void;
  onBrowse: () => void;
}) {
  return (
    <section className="lp-final" aria-labelledby="lp-final-title">
      <img
        className="lp-final__scene"
        src="/assets/landing/two-sum-cabinet-1200.webp"
        alt=""
        width={1200}
        height={670}
        loading="lazy"
        decoding="async"
      />
      <div className="lp-wrap lp-final__inner">
        <span className="lp-note lp-note--final" aria-hidden>
          it starts with one problem
          <HandArrow variant="down-right" />
        </span>
        <h2 id="lp-final-title">
          {learnEnabled
            ? 'Walk into every interview with the room already built.'
            : 'Explore the career suite with LinearBits.'}
        </h2>
        <p>
          {learnEnabled
            ? 'Picture the pattern in a memory room, watch the state move, and rebuild the solution from recall — start with Two Sum for free.'
            : 'Search software engineering roles, tailor résumés, and track applications in one focused workspace.'}
        </p>
        <div className="lp-final__row">
          {learnEnabled ? (
            <>
              <CtaLink
                href={FREE_ROOM_HREF}
                className="lp-btn lp-btn--cta lp-btn--lg"
                ariaLabel={PRIMARY_CTA}
                onClick={onStart}
              >
                {PRIMARY_CTA} <ArrowRight className="h-4 w-4" aria-hidden />
              </CtaLink>
              <CtaLink
                href={HOME_HREFS.library}
                className="lp-btn lp-btn--glass lp-btn--lg"
                ariaLabel="Browse the library"
                onClick={onBrowse}
              >
                Browse the library
              </CtaLink>
            </>
          ) : null}
          {jobsEnabled && (
            <CtaLink
              href={HOME_HREFS.jobs}
              className={
                learnEnabled ? 'lp-textlink lp-final__career' : 'lp-btn lp-btn--cta lp-btn--lg'
              }
              ariaLabel="Explore Career & Jobs suite"
            >
              Explore Jobs suite
            </CtaLink>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * Marks each band `data-offscreen` while it is out of view, so home.css can hold
 * its endless loops there. Late bands (pricing, after its lazy chunk) are picked
 * up as they mount; one never observed simply keeps animating.
 */
function useOffscreenBands(root: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const node = root.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          entry.target.toggleAttribute('data-offscreen', !entry.isIntersecting);
        }
      },
      // The landing scrolls inside `.lp-scroll`; as the root, its margin lets a
      // band start a little before it scrolls in.
      { root: node.closest('.lp-scroll'), rootMargin: '200px 0px' },
    );
    const observeBands = () => {
      for (const band of Array.from(node.children)) observer.observe(band);
    };
    observeBands();
    const mounts =
      typeof MutationObserver === 'undefined' ? null : new MutationObserver(observeBands);
    mounts?.observe(node, { childList: true });
    return () => {
      mounts?.disconnect();
      observer.disconnect();
    };
  }, [root]);
}

export interface LandingExperienceProps {
  /** BigO City guides (one per district). */
  districtCount: number;
  /** Feature flags; a station or tile whose flag is off is not rendered. */
  flags: HomeFlags;
  /** `billing` flag — renders the pricing band. */
  billingEnabled: boolean;
  /** Hero copy arm from the `landing-hero-copy` experiment; the first arm is the default. */
  heroVariant?: HeroVariant;
  /** Signed-in learner's last problem; replaces "Browse problems" in the hero. */
  continueItem: { id: string; title: string } | null;
  onContinue: () => void;
  /** Every "Try free room" CTA: Two Sum with the welcome dock. */
  onStartFreeRoom: (placement: StartPlacement) => void;
  onBrowse: () => void;
  onEnterCity: () => void;
  /** Optional career & jobs suite opener when Jobs is enabled. */
  onEnterJobs?: () => void;
  /** Pricing band: profile (manage plan) and the full comparison page. */
  onProfile: () => void;
  onPricing: () => void;
  /** Site FAQ, already free-tier-swapped by the page (it is also the JSON-LD source). */
  faq: readonly FaqEntry[];
}

export function LandingExperience({
  districtCount,
  flags,
  billingEnabled,
  heroVariant = 'problem-first',
  continueItem,
  onContinue,
  onStartFreeRoom,
  onBrowse,
  onEnterCity,
  onEnterJobs,
  onProfile,
  onPricing,
  faq,
}: LandingExperienceProps) {
  // Stable while the flags are: JourneyMap re-measures the whole page whenever
  // this array changes identity.
  const stations = useMemo(() => visibleByFlag(JOURNEY, flags), [flags]);
  const rootRef = useRef<HTMLDivElement>(null);
  useOffscreenBands(rootRef);
  const comparePlans = () => {
    requestPricingCompare();
    onPricing();
  };
  return (
    <div className="lp" ref={rootRef}>
      <HomeHero
        variant={heroVariant}
        tools={{
          plans: flags.plans,
          games: flags.dojo,
          interviews: flags.interviews,
          jobs: flags.jobs,
        }}
        learnEnabled={flags.learn}
        cityEnabled={flags.memoryLanguage && flags.learn}
        continueItem={continueItem}
        onStartFreeRoom={() => onStartFreeRoom('hero')}
        onContinue={onContinue}
        onBrowse={onBrowse}
        onExploreCity={onEnterCity}
      />
      <MemoryReel roomsEnabled={flags.rooms} />
      {flags.memoryLanguage && flags.learn ? (
        <CityBand districtCount={districtCount} onEnterCity={onEnterCity} />
      ) : null}
      {stations.length > 0 ? (
        <JourneyMap
          stations={stations}
          learnEnabled={flags.learn}
          onStart={() => onStartFreeRoom('demo')}
        />
      ) : null}
      <FeatureAtlas flags={flags} />
      {flags.jobs ? <CareerCompanionBand {...(onEnterJobs ? { onEnterJobs } : {})} /> : null}
      {billingEnabled ? (
        <Suspense fallback={<LandingPricingFallback />}>
          <LandingPricing
            onStartFree={() => onStartFreeRoom('pricing')}
            learnEnabled={flags.learn}
            onManagePlan={onProfile}
            onComparePlans={comparePlans}
            compareHref={pricingCompareHref(HOME_HREFS.pricing)}
          />
        </Suspense>
      ) : null}
      <FaqSection faq={faq} />
      <FinalSection
        learnEnabled={flags.learn}
        jobsEnabled={flags.jobs}
        onStart={() => onStartFreeRoom('final')}
        onBrowse={onBrowse}
      />
    </div>
  );
}
