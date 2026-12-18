import {
  ArrowRight,
  BookOpenText,
  FlaskConical,
  Gamepad2,
  Medal,
  Smartphone,
  Users,
} from 'lucide-react';
import { LandingLink, LandingSectionHeader } from '@/shell/landing/LandingPrimitives';
import type { LandingViewerState } from '@/shell/landing/useLandingViewerState';

export function PlatformFeatureBento({ viewer }: { readonly viewer: LandingViewerState }) {
  return (
    <section id="studio-features" className="lb-band" aria-labelledby="studio-bento-title">
      <div className="lb-landing__container space-y-6">
        <LandingSectionHeader
          titleId="studio-bento-title"
          eyebrow="Complete Learning Ecosystem"
          title="Every tool you need from first intuition to final offer"
          subtitle="Explore interactive algorithm sandboxes, full-stack architecture briefings, arcade Recall Dojos, live mock interviews, verified track awards, and mobile review decks."
        />

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {/* 1. Interactive Labs & Type-Along Panels */}
          <article className="lb-bento-card lb-reveal-card flex flex-col justify-between p-4 sm:p-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase text-accent">
                  <FlaskConical className="size-3.5" aria-hidden="true" />
                  <span>Labs &amp; Experiments</span>
                </span>
                <span className="font-mono text-[10px] text-foreground-lighter">Sandboxes</span>
              </div>
              <h3 className="text-base font-bold text-foreground">
                Probe DP states, tokenizers &amp; topological waves hands-on
              </h3>
              <div className="lb-museum-mat">
                <div className="overflow-hidden rounded-md aspect-[16/9]">
                  <img
                    src="/assets/typealong/array-waterworks-panels.webp"
                    alt="Illustrated algorithm story panels from LinearBits interactive labs"
                    width={640}
                    height={360}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
              <p className="text-xs leading-relaxed text-foreground-light">
                Test boundary conditions in DP Mind Maps, BPE Tokenizers, Array Invariants, and
                Topological Sort visualizers.
              </p>
            </div>
            <LandingLink
              href={viewer.canOpenExperiments ? '/experiments' : '/learn/memory/recall'}
              className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
            >
              <span>{viewer.canOpenExperiments ? 'Open Experiments Lab' : 'Open Mind Maps'}</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </LandingLink>
          </article>

          {/* 2. Full-Stack Tech Prep & Incident Triage */}
          <article className="lb-bento-card lb-reveal-card flex flex-col justify-between p-4 sm:p-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase text-accent">
                  <BookOpenText className="size-3.5" aria-hidden="true" />
                  <span>Full-Stack Tech Prep</span>
                </span>
                <span className="font-mono text-[10px] text-foreground-lighter">800+ Cards</span>
              </div>
              <h3 className="text-base font-bold text-foreground">
                30s TL;DR answers, SQL guides &amp; incident triage drills
              </h3>
              <div className="lb-museum-mat">
                <div className="overflow-hidden rounded-md aspect-[16/9]">
                  <img
                    src="/assets/memory-language/guide/sql-window-rank-v1.webp"
                    alt="SQL window rank visual guide plate for Senior and Staff interviews"
                    width={640}
                    height={360}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
              <p className="text-xs leading-relaxed text-foreground-light">
                Compare backend, database, cloud, and distributed trade-offs under timed Senior
                &amp; Staff interview rubrics.
              </p>
            </div>
            <LandingLink
              href={viewer.canOpenTech ? '/learn/tech' : '/learn/map/design'}
              className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
            >
              <span>{viewer.canOpenTech ? 'Open Tech Prep Hub' : 'Open System Design'}</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </LandingLink>
          </article>

          {/* 3. Recall Game Dojos */}
          <article className="lb-bento-card lb-reveal-card flex flex-col justify-between p-4 sm:p-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase text-accent">
                  <Gamepad2 className="size-3.5" aria-hidden="true" />
                  <span>Game Dojos &amp; Type-Along</span>
                </span>
                <span className="font-mono text-[10px] text-foreground-lighter">Arcade</span>
              </div>
              <h3 className="text-base font-bold text-foreground">
                Train instant pattern reflex under timed arcade pressure
              </h3>
              <div className="lb-museum-mat">
                <div className="overflow-hidden rounded-md aspect-[16/9]">
                  <img
                    src="/assets/typealong/array-windows-train-panels.webp"
                    alt="Type-along and Recall Dojo panel sequence for sliding window moves"
                    width={640}
                    height={360}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
              <p className="text-xs leading-relaxed text-foreground-light">
                Reassemble scrambled code blocks, predict outputs before running, and win rapid-fire
                pattern rounds.
              </p>
            </div>
            <LandingLink
              href={viewer.canOpenDojo ? '/learn/dojo' : '/learn/studio'}
              className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
            >
              <span>{viewer.canOpenDojo ? 'Enter Game Dojos' : 'Open Code Studio'}</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </LandingLink>
          </article>

          {/* 4. Collaborative Mock Interviews */}
          <article className="lb-bento-card lb-reveal-card flex flex-col justify-between p-4 sm:p-5">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase text-accent">
                <Users className="size-3.5" aria-hidden="true" />
                <span>Mock Interviews &amp; Canvas</span>
              </span>
              <h3 className="text-base font-bold text-foreground">
                Real-time collaborative boards with a live partner
              </h3>
              <p className="text-xs leading-relaxed text-foreground-light">
                Pair up on shared system-design diagrams, code pads, and problem rooms synced
                instantaneously across browsers.
              </p>
            </div>
            <LandingLink
              href={viewer.canOpenInterviews ? '/interviews' : '/learn/map/design'}
              className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
            >
              <span>
                {viewer.canOpenInterviews ? 'Open Interview Rooms' : 'Explore System Design'}
              </span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </LandingLink>
          </article>

          {/* 5. Verified Track Credentials & Analytics */}
          <article className="lb-bento-card lb-reveal-card flex flex-col justify-between p-4 sm:p-5">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase text-accent">
                <Medal className="size-3.5" aria-hidden="true" />
                <span>Analytics &amp; Credentials</span>
              </span>
              <h3 className="text-base font-bold text-foreground">
                Pinpoint blind spots and earn verified DSA certificates
              </h3>
              <p className="text-xs leading-relaxed text-foreground-light">
                Track mastery heatmaps across every pattern, complete timed checkpoints, and publish
                verifiable course credentials.
              </p>
            </div>
            <LandingLink
              href={
                viewer.canOpenCerts
                  ? '/learn/certifications'
                  : viewer.canOpenAnalytics
                    ? '/learn/analytics'
                    : '/learn/map'
              }
              className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
            >
              <span>View Credentials &amp; Mastery</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </LandingLink>
          </article>

          {/* 6. Mobile Review Deck */}
          <article className="lb-bento-card lb-reveal-card flex flex-col justify-between p-4 sm:p-5">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase text-accent">
                  <Smartphone className="size-3.5" aria-hidden="true" />
                  <span>Mobile Review Deck</span>
                </span>
                <span className="font-mono text-[10px] text-foreground-lighter">On the go</span>
              </div>
              <div className="flex items-center gap-3">
                <img
                  src="/assets/mobile-swipe-deck.svg"
                  alt="Mobile swipe review deck preview"
                  width={56}
                  height={56}
                  loading="lazy"
                  decoding="async"
                  className="size-12 shrink-0 rounded-lg border border-border-default bg-surface-75 p-1"
                />
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    3-minute spaced recall sessions anywhere
                  </h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-foreground-light">
                    Swipe through Memory Room cues and invariant checks before a morning stand-up or
                    interview loop.
                  </p>
                </div>
              </div>
            </div>
            <LandingLink
              href={viewer.canOpenMobile ? '/mobile' : '/learn/plans'}
              className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
            >
              <span>{viewer.canOpenMobile ? 'Open Mobile Deck' : 'Browse Practice Plans'}</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </LandingLink>
          </article>
        </div>
      </div>
    </section>
  );
}
