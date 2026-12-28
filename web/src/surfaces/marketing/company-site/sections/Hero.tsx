import { useState } from 'react';
import { ArrowRightIcon, BookOpenIcon, CpuIcon, SparklesIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { useSiteStats } from '@/shell/config/siteStats';
import { HeroLiveCode } from '../showcase/HeroLiveCode';
import { HeroTriptychStage } from '../showcase/HeroTriptychStage';
import { PatternMarquee } from '../showcase/PatternMarquee';
import { useAnimatedCount } from '../showcase/useStudioMotion';
import { LandingLink } from '@/shell/landing/LandingPrimitives';
import type { LandingViewerState } from '@/shell/landing/useLandingViewerState';

export function Hero({ viewer }: { readonly viewer: LandingViewerState }) {
  const { problemCount, city3dDistrictCount } = useSiteStats();
  const animatedProblems = useAnimatedCount(problemCount);
  const animatedCity3dDistricts = useAnimatedCount(city3dDistrictCount);
  const [motionPaused, setMotionPaused] = useState(false);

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
      className={cn(
        'lb-band lb-band--hero lb-hero-cinema lbx-hero',
        motionPaused && 'is-motion-paused',
      )}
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
            <LandingLink href="/#interview-prep" className="lbx-pill lb-hero-stagger">
              <span className="lbx-pill__dot" aria-hidden="true" />
              <span>
                Memory-First Interview Studio ·{' '}
                <span className="whitespace-nowrap">SWE to Staff</span>
              </span>
              <span className="lbx-pill__divider" aria-hidden="true" />
              <span className="lbx-pill__cta">
                Mock interviews
                <ArrowRightIcon className="size-3.5" aria-hidden="true" />
              </span>
            </LandingLink>

            <h1
              id="platform-hero-title"
              className="lbx-hero-title lb-hero-stagger lb-hero-stagger--d1"
            >
              <span className="lbx-hero-title__line">Never forget an algorithm.</span>{' '}
              <span className="lbx-hero-title__line lbx-gradient-text">Recall in seconds.</span>
            </h1>

            <p className="lbx-hero-lede lb-hero-stagger lb-hero-stagger--d2">
              Turn invisible invariants into tactile Memory Rooms, watch live animations trace every
              pointer, rebuild working code from memory, then rehearse the whole on-site loop with
              live mock interviews.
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
                    <ArrowRightIcon className="size-4" aria-hidden="true" />
                  </LandingLink>

                  {viewer.signedIn ? (
                    <>
                      <LandingLink href="/learn/map" className="lb-btn lb-btn--ghost">
                        <BookOpenIcon className="size-4" aria-hidden="true" />
                        <span>All Courses</span>
                      </LandingLink>
                      {viewer.canOpenTech && (
                        <LandingLink href="/learn/tech" className="lb-btn lb-btn--ghost">
                          <CpuIcon className="size-4" aria-hidden="true" />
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
                        <SparklesIcon className="size-4" aria-hidden="true" />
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
              {city3dDistrictCount > 0 && (
                <div className="lbx-stat lbx-stat--violet">
                  <dt>BigO City</dt>
                  <dd>
                    <strong>{countLabel(animatedCity3dDistricts, '3D district')}</strong>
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
            <HeroLiveCode paused={motionPaused} onTogglePaused={() => setMotionPaused((p) => !p)} />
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
