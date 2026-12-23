import {
  ArrowRightIcon,
  BookOpenTextIcon,
  FlaskConicalIcon,
  Gamepad2Icon,
  MedalIcon,
  SmartphoneIcon,
  UsersIcon,
} from 'lucide-react';
import { LandingLink, LandingSectionHeader } from '@/shell/landing/LandingPrimitives';
import { useRevealOnScroll, useSpotlightGlow } from './useStudioMotion';
import type { LandingViewerState } from '@/shell/landing/useLandingViewerState';
import type { ReactNode } from 'react';

const HEATMAP_LEVELS = [
  'is-l1',
  '',
  'is-l2',
  'is-l3',
  'is-l2',
  'is-l1',
  'is-l3',
  'is-l3',
  'is-l2',
  '',
  'is-l1',
  'is-l3',
  'is-l2',
  'is-l3',
  'is-l1',
  'is-l2',
  '',
  'is-l3',
  'is-l2',
  'is-l1',
  'is-l3',
  'is-l2',
  'is-l3',
  'is-l2',
] as const;

function BentoSpotlightCard({ children }: { readonly children: ReactNode }) {
  const spot = useSpotlightGlow();
  return (
    <article
      className="lb-bento-card lb-spotlight-card flex flex-col justify-between p-4 sm:p-5"
      onPointerMove={spot.onPointerMove}
      onPointerLeave={spot.onPointerLeave}
    >
      <span ref={spot.glowRef} className="lb-spotlight-glow" aria-hidden="true" />
      <div className="relative z-[1] flex h-full flex-col justify-between">{children}</div>
    </article>
  );
}

export function PlatformFeatureBento({ viewer }: { readonly viewer: LandingViewerState }) {
  const sectionReveal = useRevealOnScroll<HTMLElement>(0.06);

  return (
    <section
      ref={sectionReveal.ref}
      id="studio-features"
      data-revealed={sectionReveal.revealed ? 'true' : 'false'}
      className="lb-band lb-reveal-block"
      aria-labelledby="studio-bento-title"
    >
      <div className="lb-landing__container space-y-6">
        <LandingSectionHeader
          titleId="studio-bento-title"
          eyebrow="Complete Learning Ecosystem"
          title="Every tool you need from first intuition to final offer"
          subtitle="Explore interactive algorithm sandboxes, full-stack architecture briefings, arcade Recall Dojos, live mock interviews, verified track awards, and mobile review decks."
        />

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {/* 1. Interactive Labs & Type-Along Panels */}
          <BentoSpotlightCard>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase text-[var(--tint-violet)]">
                  <FlaskConicalIcon className="size-3.5" aria-hidden="true" />
                  <span>Labs &amp; Experiments</span>
                </span>
                <span className="lb-tint-pill lb-tint-pill--violet font-mono text-[10px]">
                  Sandboxes
                </span>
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
              <ArrowRightIcon className="size-3.5" aria-hidden="true" />
            </LandingLink>
          </BentoSpotlightCard>

          {/* 2. Full-Stack Tech Prep & Incident Triage */}
          <BentoSpotlightCard>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase text-[var(--tint-sky)]">
                  <BookOpenTextIcon className="size-3.5" aria-hidden="true" />
                  <span>Full-Stack Tech Prep</span>
                </span>
                <span className="lb-tint-pill lb-tint-pill--sky font-mono text-[10px]">
                  800+ Cards
                </span>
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
              <ArrowRightIcon className="size-3.5" aria-hidden="true" />
            </LandingLink>
          </BentoSpotlightCard>

          {/* 3. Recall Game Dojos */}
          <BentoSpotlightCard>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase text-[var(--tint-amber)]">
                  <Gamepad2Icon className="size-3.5" aria-hidden="true" />
                  <span>Game Dojos &amp; Type-Along</span>
                </span>
                <span className="lb-tint-pill lb-tint-pill--amber font-mono text-[10px]">
                  Arcade
                </span>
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
              <ArrowRightIcon className="size-3.5" aria-hidden="true" />
            </LandingLink>
          </BentoSpotlightCard>

          {/* 4. Collaborative Mock Interviews */}
          <BentoSpotlightCard>
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase text-[var(--tint-emerald)]">
                  <span className="lb-tint-icon--emerald grid size-6 place-items-center rounded border">
                    <UsersIcon className="size-3.5" aria-hidden="true" />
                  </span>
                  <span>Mock Interviews &amp; Canvas</span>
                </span>
                <span className="lb-tint-pill lb-tint-pill--emerald font-mono text-[10px]">
                  Live sync
                </span>
              </div>
              <h3 className="text-base font-bold text-foreground">
                Real-time collaborative boards with a live partner
              </h3>
              <div className="lb-collab-stage" aria-hidden="true">
                <span className="lb-collab-wire" />
                <span className="lb-collab-node lb-collab-node--a">
                  <span className="lb-collab-node-bar w-full" />
                  <span className="lb-collab-node-bar w-2/3 opacity-60" />
                </span>
                <span className="lb-collab-node lb-collab-node--b">
                  <span className="lb-collab-node-bar w-full" />
                  <span className="lb-collab-node-bar w-1/2 opacity-60" />
                </span>
                <span className="lb-collab-cursor lb-collab-cursor--a">Maya</span>
                <span className="lb-collab-cursor lb-collab-cursor--b">Sam</span>
              </div>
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
              <ArrowRightIcon className="size-3.5" aria-hidden="true" />
            </LandingLink>
          </BentoSpotlightCard>

          {/* 5. Verified Track Credentials & Analytics */}
          <BentoSpotlightCard>
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase text-[var(--tint-coral)]">
                  <span className="lb-tint-icon--coral grid size-6 place-items-center rounded border">
                    <MedalIcon className="size-3.5" aria-hidden="true" />
                  </span>
                  <span>Analytics &amp; Credentials</span>
                </span>
                <span className="lb-tint-pill lb-tint-pill--coral font-mono text-[10px]">
                  Verified
                </span>
              </div>
              <h3 className="text-base font-bold text-foreground">
                Pinpoint blind spots and earn verified DSA certificates
              </h3>
              <div className="lb-heatmap-mini" aria-hidden="true">
                {HEATMAP_LEVELS.map((level, idx) => (
                  <span
                    key={idx}
                    className={`lb-heat-cell ${level} ${idx % 7 === 3 ? 'is-pulse' : idx % 9 === 5 ? 'is-pulse-d' : ''}`}
                  />
                ))}
              </div>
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
              <ArrowRightIcon className="size-3.5" aria-hidden="true" />
            </LandingLink>
          </BentoSpotlightCard>

          {/* 6. Mobile Review Deck */}
          <BentoSpotlightCard>
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase text-[var(--tint-sky)]">
                  <span className="lb-tint-icon--sky grid size-6 place-items-center rounded border">
                    <SmartphoneIcon className="size-3.5" aria-hidden="true" />
                  </span>
                  <span>Mobile Review Deck</span>
                </span>
                <span className="lb-tint-pill lb-tint-pill--sky font-mono text-[10px]">
                  On the go
                </span>
              </div>
              <div className="flex items-center gap-3.5">
                {/* Interactive fanning spaced-recall card stack */}
                <div aria-hidden="true" className="lb-deck-fan">
                  <div className="lb-deck-fan__card lb-deck-fan__card--back" />
                  <div className="lb-deck-fan__card lb-deck-fan__card--mid" />
                  <div className="lb-deck-fan__card lb-deck-fan__card--front">
                    <div className="h-1 w-6 rounded-full bg-[var(--tint-emerald)]" />
                    <div className="space-y-1">
                      <div className="h-1 w-full rounded-full bg-border-stronger" />
                      <div className="h-1 w-3/4 rounded-full bg-border-default" />
                    </div>
                    <div className="flex gap-1">
                      <span className="size-1.5 rounded-full bg-[var(--tint-emerald)]" />
                      <span className="size-1.5 rounded-full bg-border-stronger" />
                      <span className="size-1.5 rounded-full bg-border-default" />
                    </div>
                  </div>
                </div>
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
              <ArrowRightIcon className="size-3.5" aria-hidden="true" />
            </LandingLink>
          </BentoSpotlightCard>
        </div>
      </div>
    </section>
  );
}
