import { ArrowRightIcon, ChevronDownIcon, ClapperboardIcon, FlaskConicalIcon } from 'lucide-react';
import type { FaqEntry } from '@/lib/seo/structuredData';
import { PRIMARY_CTA } from '@/lib/chrome/landingCta';
import { FREE_ROOM_HREF, type LandingRecall } from '@/surfaces/account/onboarding/freeRoom';
import { LandingLink } from '@/shell/landing/LandingPrimitives';
import { CurriculumCommandTable } from '@/shell/landing/CurriculumCommandTable';
import type { LandingViewerState } from '@/shell/landing/useLandingViewerState';
import type { HeroVariant, StartPlacement } from './heroCopy';
import { HOME_HREFS, type HomeFlags } from './homeContent';
import { HomeHero } from './HomeHero';
import { LearnPillarsShowcase } from './LearnPillarsShowcase';
import { MOCK_DURATION_MINUTES, MOCK_PROBLEM_COUNT } from '@/store/interview/mockAssessment';
import { FeatureAtlas } from './FeatureAtlas';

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
            <details key={question} className="lb-card lb-faq-item p-4 text-sm" open={index === 0}>
              <summary className="font-semibold text-foreground">
                <span>{question}</span>
                <ChevronDownIcon className="lb-faq-item__chevron size-4" aria-hidden="true" />
              </summary>
              <p className="mt-2 leading-relaxed text-foreground-light text-pretty">{answer}</p>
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
                tabIndex={0}
                type="button"
                onClick={onContinue}
                className="lb-btn lb-btn--primary lb-btn--sm"
              >
                <span>
                  {viewer.continueItem
                    ? `Continue ${viewer.continueItem.title}`
                    : 'Open My Learning'}
                </span>
                <ArrowRightIcon className="size-3.5" aria-hidden="true" />
              </button>
              <LandingLink href={viewer.animationHref} className="lb-btn lb-btn--ghost lb-btn--sm">
                <ClapperboardIcon className="size-3.5" aria-hidden="true" />
                Animation Hub
              </LandingLink>
              {viewer.canOpenExperiments && (
                <LandingLink
                  href={HOME_HREFS.experiments}
                  className="lb-btn lb-btn--ghost lb-btn--sm"
                >
                  <FlaskConicalIcon className="size-3.5" aria-hidden="true" />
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
        <div className="lb-card lb-cta-band flex flex-wrap items-center justify-between gap-5 p-6 sm:p-8">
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
              <ArrowRightIcon className="size-4" aria-hidden="true" />
            </LandingLink>
            <button tabIndex={0} type="button" onClick={onBrowse} className="lb-btn lb-btn--ghost">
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
  readonly billingEnabled?: boolean;
  readonly heroVariant?: HeroVariant;
  readonly onContinue: () => void;
  readonly onStartFreeRoom: (placement: StartPlacement, result?: LandingRecall) => void;
  readonly onBrowse: () => void;
  readonly onEnterCity: () => void;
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
  faq,
}: LandingExperienceProps) {
  return (
    <div className="lp" data-testid="learn-landing-experience">
      <HomeHero
        variant={heroVariant}
        viewer={viewer}
        onStartFreeRoom={(result) => onStartFreeRoom(result ? 'demo' : 'hero', result)}
        onContinue={onContinue}
        onBrowse={onBrowse}
        onExploreCity={onEnterCity}
      />
      {billingEnabled && !viewer.loading && !viewer.isPaidOrStaff && (
        <section id="pricing" className="lb-band lb-band--tight" aria-labelledby="mock-heading">
          <div className="lb-landing__container">
            <div className="lb-card flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-[1_1_22rem]">
                <h2
                  id="mock-heading"
                  className="flex items-center gap-2 text-base font-semibold text-foreground"
                >
                  <span className="lb-tint-pill lb-tint-pill--violet">Pro</span>
                  Try a timed mock interview
                </h2>
                <p className="mt-1 text-sm text-foreground-light">
                  Solve up to {MOCK_PROBLEM_COUNT} problems from your practice plan in{' '}
                  {MOCK_DURATION_MINUTES} minutes. Start the clock when you’re ready.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <LandingLink href={HOME_HREFS.plans} className="lb-btn lb-btn--primary lb-btn--sm">
                  Explore practice plans
                  <ArrowRightIcon className="size-4" aria-hidden="true" />
                </LandingLink>
                <LandingLink href="/pricing" className="lb-btn lb-btn--ghost lb-btn--sm">
                  Compare Free and Pro
                </LandingLink>
              </div>
            </div>
          </div>
        </section>
      )}
      <CurriculumCommandTable canOpenTech={viewer.canOpenTech} />
      <LearnPillarsShowcase viewer={viewer} />
      <FeatureAtlas flags={flags} />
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
