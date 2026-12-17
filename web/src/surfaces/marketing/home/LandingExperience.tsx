import { lazy, Suspense } from 'react';
import { ArrowRight, Clapperboard, FlaskConical } from 'lucide-react';
import type { FaqEntry } from '@/lib/seo/structuredData';
import { PRIMARY_CTA } from '@/lib/chrome/landingCta';
import { FREE_ROOM_HREF } from '@/surfaces/account/onboarding/freeRoom';
import {
  pricingCompareHref,
  requestPricingCompare,
} from '@/surfaces/commerce/billing/pages/pricingCompareIntent';
import {
  LandingActivePlanPill,
  LandingLink,
  LandingSectionHeader,
} from '@/shell/landing/LandingPrimitives';
import { CurriculumCommandTable } from '@/shell/landing/CurriculumCommandTable';
import { TechniqueTargetDeck } from '@/shell/landing/TechniqueTargetDeck';
import type { LandingViewerState } from '@/shell/landing/useLandingViewerState';
import type { HeroVariant, StartPlacement } from './heroCopy';
import { PRICING_SECTION_ID } from './pricingAnchor';
import { HOME_HREFS, type HomeFlags } from './homeContent';
import { HomeHero } from './HomeHero';
import { LearnPillarsShowcase } from './LearnPillarsShowcase';
import { FeatureAtlas } from './FeatureAtlas';

const LandingPricing = lazy(() =>
  import('./LandingPricing').then((module) => ({ default: module.LandingPricing })),
);

function LandingPricingFallback() {
  return (
    <section id={PRICING_SECTION_ID} className="lb-band" aria-labelledby="pricing-title">
      <div className="lb-landing__container">
        <LandingSectionHeader
          titleId="pricing-title"
          eyebrow="Simple pricing"
          title="Start free. Go Pro when you need more."
        />
      </div>
    </section>
  );
}

function FaqSection({ faq }: { readonly faq: readonly FaqEntry[] }) {
  return (
    <section className="lb-band lb-band--surface" id="faq" aria-labelledby="landing-faq-title">
      <div className="lb-landing__container grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <p className="lb-eyebrow">Before you start</p>
          <h2 id="landing-faq-title" className="lb-sechead__title">
            Frequently asked questions
          </h2>
        </div>
        <div className="space-y-2.5">
          {faq.map(({ question, answer }, index) => (
            <details key={question} className="lb-card p-4 text-sm" open={index === 0}>
              <summary className="cursor-pointer font-semibold text-foreground">{question}</summary>
              <p className="mt-2 leading-relaxed text-foreground-light">{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function FinalSection({
  viewer,
  onStart,
  onContinue,
  onBrowse,
}: {
  readonly viewer: LandingViewerState;
  readonly onStart: () => void;
  readonly onContinue: () => void;
  readonly onBrowse: () => void;
}) {
  if (viewer.loading) return null;

  if (viewer.signedIn) {
    return (
      <section className="lb-band lb-band--tight" aria-labelledby="lp-final-title">
        <div className="lb-landing__container">
          <div className="lb-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
            <div>
              <h2 id="lp-final-title" className="text-base font-bold text-foreground">
                Ready for your next session?
              </h2>
              <p className="mt-1 text-xs text-foreground-light">
                Pick up right where you left off in Learn, Animation Hub, or interactive labs.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onContinue}
                className="lb-btn lb-btn--primary lb-btn--sm"
              >
                <span>
                  {viewer.continueItem
                    ? `Continue ${viewer.continueItem.title}`
                    : 'Open My Learning'}
                </span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </button>
              <LandingLink href={HOME_HREFS.animations} className="lb-btn lb-btn--ghost lb-btn--sm">
                <Clapperboard className="size-3.5" aria-hidden="true" />
                Animation Hub
              </LandingLink>
              {viewer.canOpenExperiments && (
                <LandingLink
                  href={HOME_HREFS.experiments}
                  className="lb-btn lb-btn--ghost lb-btn--sm"
                >
                  <FlaskConical className="size-3.5" aria-hidden="true" />
                  Experiments
                </LandingLink>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="lb-band" aria-labelledby="lp-final-title">
      <div className="lb-landing__container">
        <div className="lb-card flex flex-wrap items-center justify-between gap-5 p-6 sm:p-8">
          <div className="max-w-xl">
            <h2 id="lp-final-title" className="text-2xl font-bold tracking-tight text-foreground">
              Start with the Two Sum Memory Room
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-foreground-light">
              Picture how the hash map works, watch the animation step through, then write the
              solution from memory.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <LandingLink href={FREE_ROOM_HREF} onClick={onStart} className="lb-btn lb-btn--primary">
              <span>{PRIMARY_CTA}</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </LandingLink>
            <button type="button" onClick={onBrowse} className="lb-btn lb-btn--ghost">
              Browse problems
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export interface LandingExperienceProps {
  readonly viewer: LandingViewerState;
  readonly flags: HomeFlags;
  readonly billingEnabled: boolean;
  readonly heroVariant?: HeroVariant;
  readonly onContinue: () => void;
  readonly onStartFreeRoom: (placement: StartPlacement) => void;
  readonly onBrowse: () => void;
  readonly onEnterCity: () => void;
  readonly onProfile: () => void;
  readonly onPricing: () => void;
  readonly faq: readonly FaqEntry[];
}

export function LandingExperience({
  viewer,
  flags,
  billingEnabled,
  heroVariant = 'problem-first',
  onContinue,
  onStartFreeRoom,
  onBrowse,
  onEnterCity,
  onProfile,
  onPricing,
  faq,
}: LandingExperienceProps) {
  const comparePlans = () => {
    requestPricingCompare();
    onPricing();
  };

  return (
    <div className="lp" data-testid="learn-landing-experience">
      <HomeHero
        variant={heroVariant}
        viewer={viewer}
        onStartFreeRoom={() => onStartFreeRoom('hero')}
        onContinue={onContinue}
        onBrowse={onBrowse}
        onExploreCity={onEnterCity}
      />
      <CurriculumCommandTable canOpenTech={viewer.canOpenTech} />
      <TechniqueTargetDeck viewer={viewer} />
      <LearnPillarsShowcase viewer={viewer} />
      <FeatureAtlas flags={flags} />
      {billingEnabled && !viewer.loading ? (
        viewer.isPaidOrStaff ? (
          <LandingActivePlanPill isStaff={viewer.isStaff} />
        ) : (
          <Suspense fallback={<LandingPricingFallback />}>
            <LandingPricing
              onStartFree={() => onStartFreeRoom('pricing')}
              learnEnabled={flags.learn}
              onManagePlan={onProfile}
              onComparePlans={comparePlans}
              compareHref={pricingCompareHref(HOME_HREFS.pricing)}
            />
          </Suspense>
        )
      ) : null}
      {!viewer.signedIn && <FaqSection faq={faq} />}
      <FinalSection
        viewer={viewer}
        onStart={() => onStartFreeRoom('final')}
        onContinue={onContinue}
        onBrowse={onBrowse}
      />
    </div>
  );
}
