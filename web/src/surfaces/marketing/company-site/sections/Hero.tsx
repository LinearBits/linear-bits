import { ArrowRight, BookOpen, Cpu, Sparkles } from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import { useSiteStats } from '@/shell/config/siteStats';
import { HeroLiveCode } from '../showcase/HeroLiveCode';
import { HeroTriptychStage } from '../showcase/HeroTriptychStage';
import { PatternMarquee } from '../showcase/PatternMarquee';
import { useAnimatedCount } from '../showcase/useStudioMotion';
import { LandingLink } from '@/shell/landing/LandingPrimitives';
import type { LandingViewerState } from '@/shell/landing/useLandingViewerState';

export function Hero({ viewer }: { readonly viewer: LandingViewerState }) {
  const { problemCount, districtCount } = useSiteStats();
  const animatedProblems = useAnimatedCount(problemCount);
  const animatedDistricts = useAnimatedCount(districtCount);

  const learnPrimaryHref = viewer.continueItem
    ? `/learn/studio?item=${encodeURIComponent(viewer.continueItem.id)}`
    : viewer.signedIn
      ? '/learn'
      : '/learn/studio?item=two-sum-sorted';

  const learnPrimaryLabel = viewer.continueItem
    ? `Continue ${viewer.continueItem.title}`
    : viewer.signedIn
      ? 'Open My Learning'
      : 'Start learning free';

  return (
    <section
      id="top"
      className="lb-band lb-band--hero lb-hero-cinema lbx-hero"
      aria-labelledby="platform-hero-title"
    >
      <div className="lbx-aurora" aria-hidden="true">
        <span className="lbx-aurora__blob lbx-aurora__blob--a" />
        <span className="lbx-aurora__blob lbx-aurora__blob--b" />
        <span className="lbx-aurora__blob lbx-aurora__blob--c" />
        <span className="lbx-aurora__blob lbx-aurora__blob--d" />
      </div>
      <div className="lb-hero-grid-bg" aria-hidden="true" />

      <div className="lb-landing__container relative z-[1]">
        <div className="lbx-hero-split">
          <div className="lbx-hero-copy">
            <p className="lbx-pill lb-hero-stagger">
              <span className="lbx-pill__dot" aria-hidden="true" />
              <span>
                Memory-First Interview Studio ·{' '}
                <span className="whitespace-nowrap">SWE to Staff</span>
              </span>
            </p>

            <h1
              id="platform-hero-title"
              className="lbx-hero-title lb-hero-stagger lb-hero-stagger--d1"
            >
              <span className="lbx-hero-title__line">Never forget an algorithm.</span>{' '}
              <span className="lbx-hero-title__line lbx-gradient-text">Recall in seconds.</span>
            </h1>

            <p className="lbx-hero-lede lb-hero-stagger lb-hero-stagger--d2">
              Turn invisible invariants into tactile Memory Rooms, watch live animations trace every
              pointer, and rebuild working code from memory across Python, Go, Java, and TypeScript.
            </p>

            <div className="lb-hero-actions lb-hero-stagger lb-hero-stagger--d3">
              {viewer.loading ? (
                <span className="lb-header__skeleton h-11 w-44" aria-hidden="true" />
              ) : (
                <>
                  <LandingLink
                    href={learnPrimaryHref}
                    className="lb-btn lb-btn--primary lbx-btn-glow"
                  >
                    <span>{learnPrimaryLabel}</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </LandingLink>

                  {viewer.signedIn ? (
                    <>
                      <LandingLink href="/learn/map" className="lb-btn lb-btn--ghost">
                        <BookOpen className="size-4" aria-hidden="true" />
                        <span>All Courses</span>
                      </LandingLink>
                      {viewer.canOpenTech && (
                        <LandingLink href="/learn/tech" className="lb-btn lb-btn--ghost">
                          <Cpu className="size-4" aria-hidden="true" />
                          <span>Tech Prep</span>
                        </LandingLink>
                      )}
                    </>
                  ) : (
                    <>
                      <LandingLink href="/#curriculum" className="lb-btn lb-btn--ghost">
                        Explore curriculum
                      </LandingLink>
                      <LandingLink href="/start#room" className="lb-btn lb-btn--subtle">
                        <Sparkles className="size-4" aria-hidden="true" />
                        <span>Try a free room</span>
                      </LandingLink>
                    </>
                  )}
                </>
              )}
            </div>

            <dl className="lbx-stats lb-hero-stagger lb-hero-stagger--d3">
              <div className="lbx-stat lbx-stat--emerald">
                <dt>Curriculum</dt>
                <dd>
                  <strong>7 courses</strong> + Tech Prep
                </dd>
              </div>
              {problemCount > 0 && (
                <div className="lbx-stat lbx-stat--sky">
                  <dt>Problems</dt>
                  <dd>
                    <strong>{countLabel(animatedProblems, 'problem')}</strong>
                  </dd>
                </div>
              )}
              {districtCount > 0 && (
                <div className="lbx-stat lbx-stat--violet">
                  <dt>BigO City</dt>
                  <dd>
                    <strong>{countLabel(animatedDistricts, 'district')}</strong>
                  </dd>
                </div>
              )}
              <div className="lbx-stat lbx-stat--amber">
                <dt>Languages</dt>
                <dd>
                  <strong>4</strong> languages
                </dd>
              </div>
            </dl>

            {!viewer.loading && !viewer.signedIn && (
              <p className="lb-hero-fine lb-hero-stagger lb-hero-stagger--d3">
                Free Memory Rooms, live animations, and code practice right in this browser.
              </p>
            )}
          </div>

          <div className="lbx-hero-console lb-hero-stagger--stage">
            <HeroLiveCode />
          </div>
        </div>
      </div>

      <PatternMarquee />

      <div className="lb-landing__container relative z-[1]">
        <div className="lbx-stage-frame">
          <span className="lbx-stage-frame__beam" aria-hidden="true" />
          <div className="lbx-stage-frame__inner">
            <HeroTriptychStage viewer={viewer} />
          </div>
        </div>
      </div>
    </section>
  );
}
