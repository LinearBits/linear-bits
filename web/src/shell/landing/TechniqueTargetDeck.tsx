import {
  ArrowRight,
  Brain,
  Clapperboard,
  Code2,
  Gamepad2,
  ShieldAlert,
  Target,
} from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import { useSiteStats } from '@/shell/config/siteStats';
import { LandingLink, LandingSectionHeader } from './LandingPrimitives';
import type { LandingViewerState } from './useLandingViewerState';

interface TargetTierSpec {
  readonly tier: string;
  readonly tintClass: string;
  readonly bar: string;
  readonly focus: string;
  readonly eliminates: string;
  readonly primaryHref: string;
  readonly primaryLabel: string;
}

const TARGET_SPECS: readonly TargetTierSpec[] = [
  {
    tier: 'SWE I / II',
    tintClass: 'lb-tint-pill--emerald',
    bar: 'Coding & Language Speed',
    focus:
      'Recognize core array, tree, graph, and DP invariants in the first two minutes and translate cleanly into Python, Go, or Java.',
    eliminates: 'Blanking on the opening constraint or burning 20 minutes on off-by-one bugs.',
    primaryHref: '/learn/map/algorithms',
    primaryLabel: 'Start Coding Loop',
  },
  {
    tier: 'Senior SWE',
    tintClass: 'lb-tint-pill--sky',
    bar: 'Invariants, Architecture & Fluency',
    focus:
      'Defend time/space trade-offs, design distributed storage and rate limiters, and pass language-specific concurrency and SQL probes.',
    eliminates: 'Memorized surface templates that collapse under interviewer follow-up mutations.',
    primaryHref: '/learn/map/design',
    primaryLabel: 'Open System Design',
  },
  {
    tier: 'Staff / Principal',
    tintClass: 'lb-tint-pill--violet',
    bar: 'Failure Modes & Incident Triage',
    focus:
      'Diagnose cascading production incidents, capacity bottlenecks, lock contention, and cross-service consistency under timed rubrics.',
    eliminates: 'Generic textbook diagrams disconnected from real operational failure modes.',
    primaryHref: '/learn/tech',
    primaryLabel: 'Run Incident Triage',
  },
];

export function TechniqueTargetDeck({ viewer }: { readonly viewer: LandingViewerState }) {
  const { districtCount, mindMapCount } = useSiteStats();

  return (
    <section id="technique" className="lb-band" aria-labelledby="technique-deck-title">
      <div className="lb-landing__container space-y-6">
        <LandingSectionHeader
          titleId="technique-deck-title"
          eyebrow="The Memory-First Interview Technique"
          title="Stop grinding hundreds of solutions you forget by Monday"
          subtitle="Whiteboard interviews punish rote memorization as soon as the interviewer mutates a constraint. LinearBits trains the invariant directly—visually, kinesthetically, and from a blank editor."
        />

        {/* Compact 3-Column Studio Loop Breakdown */}
        <div className="grid gap-3.5 lg:grid-cols-3">
          <article className="lb-card flex flex-col justify-between gap-4 p-4 sm:p-5">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-accent whitespace-nowrap">
                  <Brain className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Visual Paradox &amp; Room</span>
                </span>
                {districtCount > 0 && (
                  <span className="font-mono text-xs text-foreground-lighter whitespace-nowrap">
                    {countLabel(districtCount, 'district')}
                  </span>
                )}
              </div>
              <h3 className="text-base font-bold text-foreground">
                Anchor the constraint as a physical scene
              </h3>
              <p className="text-xs leading-relaxed text-foreground-light">
                Your brain drops raw code lines within days, yet remembers spatial paradoxes for
                years. Every Memory Room and BigO City guide encodes the exact rule your loop must
                preserve.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 border-t border-border-muted pt-3 text-xs">
              {viewer.canOpenMemoryLanguage && (
                <LandingLink
                  href="/learn/memory"
                  className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
                >
                  <span>Explore BigO City</span>
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </LandingLink>
              )}
              {viewer.canOpenMemoryRooms && (
                <LandingLink
                  href="/learn/memory/rooms"
                  className="font-medium text-foreground-light hover:text-foreground"
                >
                  Memory House →
                </LandingLink>
              )}
              {viewer.canOpenMaps && mindMapCount > 0 && (
                <LandingLink
                  href="/learn/memory/recall"
                  className="font-medium text-foreground-light hover:text-foreground"
                >
                  Mind Maps →
                </LandingLink>
              )}
            </div>
          </article>

          <article className="lb-card flex flex-col justify-between gap-4 p-4 sm:p-5">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-accent">
                  <Clapperboard className="size-3.5" aria-hidden="true" />
                  <span>Animation &amp; Simulators</span>
                </span>
                <span className="font-mono text-xs text-foreground-lighter">
                  Frame-accurate state
                </span>
              </div>
              <h3 className="text-base font-bold text-foreground">
                Scrub every pointer, queue ring, and rate curve
              </h3>
              <p className="text-xs leading-relaxed text-foreground-light">
                Pause and step live algorithm animations, runtime growth calculators, and calculus
                simulators synchronized line-by-line with executable code—zero hand-waving.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 border-t border-border-muted pt-3 text-xs">
              <LandingLink
                href={viewer.animationHref}
                className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
              >
                <span>Open Animation Hub</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </LandingLink>
              {viewer.canOpenExperiments && (
                <LandingLink
                  href="/experiments"
                  className="font-medium text-foreground-light hover:text-foreground"
                >
                  Experiments Lab →
                </LandingLink>
              )}
            </div>
          </article>

          <article className="lb-card flex flex-col justify-between gap-4 p-4 sm:p-5">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-accent">
                  <Code2 className="size-3.5" aria-hidden="true" />
                  <span>Active Recall &amp; Dojos</span>
                </span>
                <span className="font-mono text-xs text-foreground-lighter">
                  Zero-notes execution
                </span>
              </div>
              <h3 className="text-base font-bold text-foreground">
                Reconstruct working code under interview pressure
              </h3>
              <p className="text-xs leading-relaxed text-foreground-light">
                Predict outputs before running, rebuild solutions from a blank editor in Code
                Studio, sharpen reflexes in Game Dojos, and lock retention on a spaced review
                schedule.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-border-muted pt-3 text-xs">
              <LandingLink
                href="/learn/studio"
                className="inline-flex items-center gap-1 font-semibold text-accent whitespace-nowrap hover:underline"
              >
                <span>Code Studio</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </LandingLink>
              {viewer.canOpenDojo && (
                <LandingLink
                  href="/learn/dojo"
                  className="inline-flex items-center gap-1 font-medium text-foreground-light whitespace-nowrap hover:text-foreground"
                >
                  <Gamepad2 className="size-3.5" aria-hidden="true" />
                  <span>Game Dojos →</span>
                </LandingLink>
              )}
              {viewer.canOpenPlans && (
                <LandingLink
                  href="/learn/plans"
                  className="font-medium text-foreground-light whitespace-nowrap hover:text-foreground"
                >
                  Company Loops →
                </LandingLink>
              )}
            </div>
          </article>
        </div>

        {/* Target Audience Engineering Bar Matrix */}
        <div className="lb-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-default bg-surface-75 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Target className="size-3.5 text-accent" aria-hidden="true" />
              <span className="text-xs font-semibold text-foreground">
                Target Candidate Calibration — Built for High-Bar Technical Loops
              </span>
            </div>
            <span className="font-mono text-xs text-foreground-lighter">
              Coding · Architecture · Production Incidents
            </span>
          </div>

          <div className="grid divide-y divide-border-muted md:grid-cols-3 md:divide-x md:divide-y-0">
            {TARGET_SPECS.map((spec) => (
              <div key={spec.tier} className="flex flex-col gap-3 p-4">
                <div className="flex flex-1 flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-foreground whitespace-nowrap">
                        {spec.tier}
                      </span>
                      <span className={`lb-tint-pill text-xs font-medium ${spec.tintClass}`}>
                        {spec.bar}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-foreground-light">{spec.focus}</p>
                  </div>
                  <p className="flex items-start gap-1.5 rounded-md border border-border-muted bg-surface-75 p-2.5 text-xs text-foreground-light">
                    <ShieldAlert
                      className="mt-0.5 size-3.5 shrink-0 text-[var(--tint-amber)]"
                      aria-hidden="true"
                    />
                    <span>
                      <strong className="font-semibold text-foreground">Eliminates:</strong>{' '}
                      {spec.eliminates}
                    </span>
                  </p>
                </div>
                <LandingLink
                  href={
                    spec.primaryHref === '/learn/tech' && !viewer.canOpenTech
                      ? '/learn/map/design'
                      : spec.primaryHref
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
                >
                  <span>{spec.primaryLabel}</span>
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </LandingLink>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
