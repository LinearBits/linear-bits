import { lazy, Suspense } from 'react';
import {
  ArrowRightIcon,
  ChevronDownIcon,
  CpuIcon,
  PlayIcon,
  SparklesIcon,
  VideoIcon,
} from 'lucide-react';
import type { FaqEntry } from '@/lib/seo/structuredData';
import { PRIMARY_CTA } from '@/lib/chrome/landingCta';
import { FREE_ROOM_TOUR_HREF, recallTourHref } from '@/surfaces/account/onboarding/freeRoom';
import { LandingLink } from '@/shell/landing/LandingPrimitives';
import type { LandingViewerState } from '@/shell/landing/useLandingViewerState';
import type { StartPlacement } from './heroCopy';
import { HOME_HREFS } from './homeContent';
import { MOCK_DURATION_MINUTES, MOCK_PROBLEM_COUNT } from '@/store/interview/mockAssessment';
import { Hero } from '../company-site/sections/Hero';
import '../company-site/showcase/landing-art.css';
import '../company-site/showcase/studio-cinema.css';
import '../company-site/showcase/landing-world.css';

const LazyLandingShowcaseSections = lazy(() =>
  import('./LandingShowcaseSections').then((m) => ({ default: m.LandingShowcaseSections })),
);

function ShowcaseFallback() {
  return (
    <div aria-hidden="true">
      <div id="recall-engine" />
      <div id="memory-language" />
      <div id="interview-prep" />
      <div id="animations" />
      <div id="craft-reel" />
      <div id="curriculum" />
      <div id="studio-features" />
    </div>
  );
}

function FaqSection({ faq }: { readonly faq: readonly FaqEntry[] }) {
  return (
    <section className="lb-band lb-band--surface" id="faq" aria-labelledby="landing-faq-title">
      <div className="lb-landing__container grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <p className="lb-eyebrow">Interview &amp; Recall FAQ</p>
          <h2 id="landing-faq-title" className="lb-sechead__title">
            How the <span className="whitespace-nowrap">Memory-First</span> Studio works
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-foreground-light text-pretty">
            Everything you need to know about Memory Rooms, spaced active recall, and rehearsing
            your next technical interview loop.
          </p>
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
}: {
  readonly viewer: LandingViewerState;
  readonly onStart: () => void;
  readonly onContinue: () => void;
}) {
  if (viewer.loading) return null;

  if (viewer.signedIn) {
    return (
      <section className="lb-band lb-band--tight" aria-labelledby="lp-final-title">
        <div className="lb-landing__container">
          <div className="lb-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
            <div>
              <h2 id="lp-final-title" className="text-base font-bold text-foreground">
                Ready for your next recall session?
              </h2>
              <p className="mt-1 text-xs text-foreground-light">
                Pick up right where you left off in Learn, Animation Hub, Tech Prep, or live mock
                interviews.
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
                <PlayIcon className="size-3.5" aria-hidden="true" />
                Animation Hub
              </LandingLink>
              {viewer.canOpenTech && (
                <LandingLink href={HOME_HREFS.tech} className="lb-btn lb-btn--ghost lb-btn--sm">
                  <CpuIcon className="size-3.5" aria-hidden="true" />
                  Tech Prep
                </LandingLink>
              )}
              {(viewer.canOpenInterviews || viewer.canOpenPlans) && (
                <LandingLink
                  href={viewer.canOpenInterviews ? HOME_HREFS.interviews : HOME_HREFS.plans}
                  className="lb-btn lb-btn--ghost lb-btn--sm"
                >
                  <VideoIcon className="size-3.5" aria-hidden="true" />
                  Interview prep
                </LandingLink>
              )}
              {viewer.canOpenExperiments && (
                <LandingLink
                  href={HOME_HREFS.experiments}
                  className="lb-btn lb-btn--ghost lb-btn--sm"
                >
                  <SparklesIcon className="size-3.5" aria-hidden="true" />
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
        <div className="lb-card lb-cta-band lb-cta-cinema lbx-cta flex flex-wrap items-center justify-between gap-6 p-7 sm:p-12">
          <div className="lbx-aurora lbx-aurora--cta" aria-hidden="true">
            <span className="lbx-aurora__blob lbx-aurora__blob--a" />
            <span className="lbx-aurora__blob lbx-aurora__blob--b" />
            <span className="lbx-aurora__blob lbx-aurora__blob--c" />
          </div>
          <div className="max-w-2xl">
            <h2 id="lp-final-title" className="lbx-cta__title">
              Lock in your <span className="lbx-gradient-text">first invariant</span> right now
            </h2>
            <p className="mt-3 text-base leading-relaxed text-foreground-light">
              Open the Two Sum Memory Room, trace the hash map frame by frame, and write the
              solution from a blank editor in seconds.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <LandingLink
              href={FREE_ROOM_TOUR_HREF}
              onClick={onStart}
              className="lb-btn lb-btn--primary lbx-btn-glow"
            >
              <span>{PRIMARY_CTA}</span>
              <ArrowRightIcon className="size-4" aria-hidden="true" />
            </LandingLink>
            <LandingLink href={HOME_HREFS.freeRoom} className="lb-btn lb-btn--ghost">
              Start learning free
            </LandingLink>
            <LandingLink href="#interview-prep" className="lb-btn lb-btn--subtle">
              <VideoIcon className="size-4" aria-hidden="true" />
              <span>Plan your interview loop</span>
            </LandingLink>
          </div>
        </div>
      </div>
    </section>
  );
}

export interface LandingExperienceProps {
  readonly viewer: LandingViewerState;
  readonly billingEnabled?: boolean;
  readonly onContinue: () => void;
  readonly onStartFreeRoom: (placement: StartPlacement) => void;
  readonly faq: readonly FaqEntry[];
}

export function LandingExperience({
  viewer,
  billingEnabled,
  onContinue,
  onStartFreeRoom,
  faq,
}: LandingExperienceProps) {
  return (
    <div className="lp" data-testid="learn-landing-experience">
      <Hero
        viewer={viewer}
        onStartFreeRoom={(placement) => onStartFreeRoom(placement)}
        onContinue={onContinue}
        twoSumRecallHref={recallTourHref}
      />
      <Suspense fallback={<ShowcaseFallback />}>
        <LazyLandingShowcaseSections viewer={viewer} />
      </Suspense>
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
                <LandingLink href={HOME_HREFS.pricing} className="lb-btn lb-btn--ghost">
                  Compare Free and Pro
                </LandingLink>
              </div>
            </div>
          </div>
        </section>
      )}
      {!viewer.signedIn && <FaqSection faq={faq} />}
      <FinalSection
        viewer={viewer}
        onStart={() => onStartFreeRoom('final')}
        onContinue={onContinue}
      />
    </div>
  );
}
