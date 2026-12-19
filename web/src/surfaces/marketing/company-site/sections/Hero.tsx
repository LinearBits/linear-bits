import { ArrowRight, BookOpen, Cpu, Terminal } from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import { useSiteStats } from '@/shell/config/siteStats';
import { HeroTriptychStage } from '../showcase/HeroTriptychStage';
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
      className="lb-band lb-band--hero lb-hero-cinema"
      aria-labelledby="platform-hero-title"
    >
      <div className="lb-hero-aura" aria-hidden="true" />
      <div className="lb-hero-grid-bg" aria-hidden="true" />
      <div className="lb-landing__container lb-hero-editorial relative z-[1]">
        <div className="lb-hero-intro">
          <div>
            <p className="lb-eyebrow lb-hero-stagger">
              <Terminal className="size-3.5 shrink-0" aria-hidden="true" />
              <span>
                Memory-First Interview Studio ·{' '}
                <span className="whitespace-nowrap">SWE to Staff</span>
              </span>
            </p>

            <h1
              id="platform-hero-title"
              className="lb-hero-title lb-hero-stagger lb-hero-stagger--d1"
            >
              Never forget an algorithm.{' '}
              <span className="lb-hero-accent-sheen whitespace-nowrap">Recall in seconds.</span>
            </h1>

            <p className="lb-hero-lede lb-hero-stagger lb-hero-stagger--d2">
              Turn invisible invariants into tactile Memory Rooms, watch live animations trace every
              pointer, and rebuild working code from memory across Python, Go, Java, and TypeScript.
            </p>
          </div>

          <div className="lb-hero-stagger lb-hero-stagger--d3 space-y-3">
            {/* Compact Studio Telemetry Strip */}
            <dl className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-y border-border-muted py-2.5 font-mono text-xs tabular-nums text-foreground-light">
              <div className="inline-flex items-center gap-1.5">
                <dt className="sr-only">Curriculum</dt>
                <dd>
                  <strong className="font-semibold text-foreground">7 Courses</strong> + Tech Prep
                </dd>
              </div>
              {problemCount > 0 && (
                <div className="inline-flex items-center gap-1.5">
                  <dt className="sr-only">Problems</dt>
                  <dd>
                    <strong className="font-semibold text-foreground">
                      {countLabel(animatedProblems, 'problem')}
                    </strong>
                  </dd>
                </div>
              )}
              {districtCount > 0 && (
                <div className="inline-flex items-center gap-1.5">
                  <dt className="sr-only">Memory world</dt>
                  <dd>
                    BigO City ·{' '}
                    <strong className="font-semibold text-foreground">
                      {countLabel(animatedDistricts, 'district')}
                    </strong>
                  </dd>
                </div>
              )}
              <div className="inline-flex items-center gap-1.5">
                <dt className="sr-only">Target levels</dt>
                <dd>Python · Go · Java · TS</dd>
              </div>
            </dl>

            <div className="lb-hero-actions mt-0">
              {viewer.loading ? (
                <span className="lb-header__skeleton h-10 w-40" aria-hidden="true" />
              ) : (
                <>
                  <LandingLink href={learnPrimaryHref} className="lb-btn lb-btn--primary">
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
                        Try a free room →
                      </LandingLink>
                    </>
                  )}
                </>
              )}
            </div>

            {!viewer.loading && !viewer.signedIn && (
              <p className="lb-hero-fine">
                Free Memory Rooms, live animations, and code practice right in this browser.
              </p>
            )}
          </div>
        </div>

        <div className="lb-hero-stagger--stage">
          <HeroTriptychStage viewer={viewer} />
        </div>
      </div>
    </section>
  );
}
