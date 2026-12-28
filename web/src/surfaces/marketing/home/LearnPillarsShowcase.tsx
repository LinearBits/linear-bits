import { useState } from 'react';
import {
  ArrowRightIcon,
  BookOpenIcon,
  BrainIcon,
  ClapperboardIcon,
  Code2Icon,
  FlaskConicalIcon,
  PlayIcon,
  RotateCcwIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { useSiteStats } from '@/shell/config/siteStats';
import {
  LandingFeedbackBadge,
  LandingLink,
  LandingSectionHeader,
} from '@/shell/landing/LandingPrimitives';
import type { LandingViewerState } from '@/shell/landing/useLandingViewerState';
import { BIGO_CITY_CAST_SUMMARY } from './city/bigOCityCastSummary';
import { HOME_HREFS } from './homeContent';

const SORT_STEPS = [
  { bars: [68, 32, 84, 46, 58], active: [0, 1] as const, note: 'Compare 68 and 32 → swap left.' },
  {
    bars: [32, 68, 84, 46, 58],
    active: [2, 3] as const,
    note: 'Compare 84 and 46 → bubble right.',
  },
  { bars: [32, 46, 58, 68, 84], active: [3, 4] as const, note: 'Partition sorted in order.' },
] as const;

const LAB_ITEMS = [
  { label: 'DP Mind Map', detail: 'State transitions' },
  { label: 'Memorize Array', detail: 'Invariant drills' },
  { label: 'Data Structure Memory', detail: 'Visual pointers' },
  { label: 'Tokenizers', detail: 'BPE step sandbox' },
  { label: 'Topological Sort', detail: 'Kahn queue lab' },
] as const;

export function LearnPillarsShowcase({ viewer }: { readonly viewer: LandingViewerState }) {
  const { castGuideCount, problemCount } = useSiteStats();
  const [sortStep, setSortStep] = useState(0);
  const cast = BIGO_CITY_CAST_SUMMARY.slice(0, 6);
  const currentSort = SORT_STEPS[sortStep] ?? SORT_STEPS[0];
  const labsHref = viewer.canOpenExperiments ? '/experiments' : '/learn/memory/recall';

  return (
    <section
      id="pillars"
      className="lb-band lb-band--surface"
      aria-labelledby="learn-pillars-title"
    >
      <div className="lb-landing__container space-y-6">
        <LandingSectionHeader
          titleId="learn-pillars-title"
          eyebrow="Inside LinearBits Learn"
          title="Four ways to lock concepts in for good"
          subtitle="Picture patterns with Memory Language, watch them run in Animation Hub, test edge cases in interactive labs, and write code from memory."
        />

        <div className="grid gap-4 lg:grid-cols-2">
          {/* 1. Memory Language, BigO City & 3D Memory Rooms */}
          <article className="lb-card flex flex-col justify-between gap-4 p-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="lb-tint-pill lb-tint-pill--violet text-[11px] font-semibold uppercase tracking-wide">
                  <BrainIcon className="size-3.5" aria-hidden="true" />
                  Memory Language &amp; BigO City
                </span>
                <span className="text-xs text-foreground-lighter">
                  {countLabel(castGuideCount, 'cast guide')}
                </span>
              </div>
              <h3 className="text-lg font-bold text-foreground">
                Turn every invariant into a physical Memory Room
              </h3>
              <p className="text-sm leading-relaxed text-foreground-light">
                Walk illustrated Memory Rooms and meet the BigO City cast—each character and room
                encodes the exact constraint your code must obey.
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="relative overflow-hidden rounded-lg border border-border-default bg-surface-75 aspect-[16/10]">
                  <img
                    src="/assets/landing/two-sum-cabinet-720.webp"
                    alt="The Shared Cabinet — Two Sum hash map memory room"
                    width={720}
                    height={450}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute bottom-1.5 left-1.5 rounded bg-neutral-950/80 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    Two Sum · Hash Map
                  </span>
                </div>
                <div className="relative overflow-hidden rounded-lg border border-border-default bg-surface-75 aspect-[16/10]">
                  <img
                    src="/assets/landing/hero-bfs-gigabyte.jpg"
                    alt="Gigabyte's Ripples — breadth-first search memory room"
                    width={640}
                    height={360}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full scale-[1.22] origin-[100%_55%] object-cover"
                  />
                  <span className="absolute bottom-1.5 left-1.5 rounded bg-neutral-950/80 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    BFS · Level Order
                  </span>
                </div>
              </div>

              <ul className="flex flex-wrap items-center gap-2 pt-1" aria-label="BigO City guides">
                {cast.map((guide) => (
                  <li
                    key={guide.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border-default bg-surface-75 py-0.5 pl-0.5 pr-2 text-xs text-foreground"
                  >
                    <img
                      src={guide.portraitThumb}
                      alt=""
                      width={24}
                      height={24}
                      loading="lazy"
                      decoding="async"
                      className="size-5 rounded-full object-cover"
                    />
                    <span className="font-medium">{guide.name}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-border-muted pt-3 text-xs">
              {viewer.canOpenMemoryLanguage && (
                <LandingLink
                  href="/learn/memory"
                  className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
                >
                  Open BigO City
                  <ArrowRightIcon className="size-3.5" aria-hidden="true" />
                </LandingLink>
              )}
              {viewer.canOpenMemoryRooms && (
                <LandingLink
                  href="/learn/memory/rooms"
                  className="font-medium text-foreground-light hover:text-foreground"
                >
                  Walk Memory House →
                </LandingLink>
              )}
              {viewer.canOpenMemoryLanguage && (
                <LandingLink
                  href="/learn/memory/worlds"
                  className="font-medium text-foreground-light hover:text-foreground"
                >
                  Rooms Studio →
                </LandingLink>
              )}
            </div>
          </article>

          {/* 2. Interactive Algorithm Animations (Animation Hub) */}
          <article className="lb-card flex flex-col justify-between gap-4 p-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="lb-tint-pill lb-tint-pill--sky text-[11px] font-semibold uppercase tracking-wide">
                  <ClapperboardIcon className="size-3.5" aria-hidden="true" />
                  Animation Hub
                </span>
                <span className="text-xs text-foreground-lighter">Step-by-step replays</span>
              </div>
              <h3 className="text-lg font-bold text-foreground">
                Watch algorithms move—frame by frame
              </h3>
              <p className="text-sm leading-relaxed text-foreground-light">
                Pause, scrub, and replay live algorithm animations synchronized directly with the
                code so pointer moves, heap swaps, and graph waves click immediately.
              </p>

              <div className="rounded-lg border border-border-default bg-surface-75 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground">
                    Mini replay · Step {sortStep + 1}/{SORT_STEPS.length}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => setSortStep((prev) => (prev + 1) % SORT_STEPS.length)}
                      className="lb-btn lb-btn--primary lb-btn--sm"
                    >
                      <PlayIcon className="size-3" aria-hidden="true" />
                      Step animation
                    </button>
                    <button
                      tabIndex={0}
                      type="button"
                      aria-label="Reset mini animation"
                      onClick={() => setSortStep(0)}
                      className="lb-btn lb-btn--ghost lb-btn--sm"
                    >
                      <RotateCcwIcon className="size-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div className="flex h-24 items-end gap-2 px-1" aria-hidden="true">
                  {currentSort.bars.map((height, idx) => {
                    const active = idx === currentSort.active[0] || idx === currentSort.active[1];
                    return (
                      <div key={idx} className="flex h-full flex-1 flex-col items-center gap-1">
                        <div className="flex w-full flex-1 items-end">
                          <div
                            className={cn(
                              'w-full rounded-t transition-all duration-200',
                              active ? 'bg-accent' : 'border border-border-default bg-surface-200',
                            )}
                            style={{ height: `${height}%` }}
                          />
                        </div>
                        <span className="font-mono text-[10px] text-foreground-lighter">
                          {height}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <LandingFeedbackBadge tone="info">{currentSort.note}</LandingFeedbackBadge>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-muted pt-3 text-xs">
              <LandingLink
                href={viewer.animationHref}
                className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
              >
                Open Animation Hub
                <ArrowRightIcon className="size-3.5" aria-hidden="true" />
              </LandingLink>
              <LandingLink
                href={HOME_HREFS.replay}
                className="font-medium text-foreground-light hover:text-foreground"
              >
                Watch Two Sum replay →
              </LandingLink>
            </div>
          </article>

          {/* 3. Labs & Interactive Experiments */}
          <article className="lb-card flex flex-col justify-between gap-4 p-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="lb-tint-pill lb-tint-pill--amber text-[11px] font-semibold uppercase tracking-wide">
                  <FlaskConicalIcon className="size-3.5" aria-hidden="true" />
                  Interactive Labs &amp; Experiments
                </span>
                <span className="text-xs text-foreground-lighter">Visual sandboxes</span>
              </div>
              <h3 className="text-lg font-bold text-foreground">
                Experiment with memory maps and live visualizers
              </h3>
              <p className="text-sm leading-relaxed text-foreground-light">
                Probe dynamic programming state transitions, array invariants, tokenizers, and graph
                ordering hands-on instead of reading passive walls of text.
              </p>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {LAB_ITEMS.map((item) => (
                  <div
                    key={item.label}
                    className="rounded-lg border border-border-default bg-surface-75 px-3 py-2"
                  >
                    <p className="text-xs font-semibold text-foreground">{item.label}</p>
                    <p className="text-[11px] text-foreground-lighter">{item.detail}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-border-muted pt-3 text-xs">
              <LandingLink
                href={labsHref}
                className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
              >
                {viewer.canOpenExperiments ? 'Open Experiments Lab' : 'Open Mind Maps'}
                <ArrowRightIcon className="size-3.5" aria-hidden="true" />
              </LandingLink>
              {viewer.canOpenDojo && (
                <LandingLink
                  href="/learn/dojo"
                  className="font-medium text-foreground-light hover:text-foreground"
                >
                  Try Recall Dojos →
                </LandingLink>
              )}
            </div>
          </article>

          {/* 4. Courses, Code Studio & AI Coach */}
          <article className="lb-card flex flex-col justify-between gap-4 p-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="lb-tint-pill lb-tint-pill--emerald text-[11px] font-semibold uppercase tracking-wide">
                  <BookOpenIcon className="size-3.5" aria-hidden="true" />
                  Courses &amp; Code Studio
                </span>
                {problemCount > 0 && (
                  <span className="text-xs text-foreground-lighter">
                    {countLabel(problemCount, 'problem')}
                  </span>
                )}
              </div>
              <h3 className="text-lg font-bold text-foreground">
                Follow structured courses and code from memory
              </h3>
              <p className="text-sm leading-relaxed text-foreground-light">
                Work through Algorithms, Data Structures, System Design, and Full-Stack tracks, then
                write and test solutions without notes in Code Studio with AI Coach hints.
              </p>

              <div className="grid gap-2 sm:grid-cols-2">
                <div className="flex items-start gap-2.5 rounded-lg border border-border-default bg-surface-75 p-3">
                  <span className="lb-tint-icon--sky grid size-7 shrink-0 place-items-center rounded-md border">
                    <BookOpenIcon className="size-3.5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-foreground">Courses &amp; Tracks</p>
                    <p className="text-[11px] text-foreground-light">
                      Lessons, graded checkpoints, and verified credentials.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 rounded-lg border border-border-default bg-surface-75 p-3">
                  <span className="lb-tint-icon--emerald grid size-7 shrink-0 place-items-center rounded-md border">
                    <Code2Icon className="size-3.5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-foreground">
                      Code Studio &amp; AI Coach
                    </p>
                    <p className="text-[11px] text-foreground-light">
                      Multi-language runner, recall mode, and targeted hints.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-border-muted pt-3 text-xs">
              <LandingLink
                href="/learn/map"
                className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
              >
                Browse Courses
                <ArrowRightIcon className="size-3.5" aria-hidden="true" />
              </LandingLink>
              <LandingLink
                href="/learn/studio"
                className="font-medium text-foreground-light hover:text-foreground"
              >
                Open Code Studio →
              </LandingLink>
              {viewer.canOpenTech && (
                <LandingLink
                  href="/learn/tech"
                  className="font-medium text-foreground-light hover:text-foreground"
                >
                  Full-Stack Hub →
                </LandingLink>
              )}
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
