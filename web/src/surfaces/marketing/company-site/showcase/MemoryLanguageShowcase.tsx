import { Suspense, lazy, useState, type ReactNode } from 'react';
import { ErrorBoundary } from '@linearbits/design/ui/ErrorBoundary';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import {
  ArrowRightIcon,
  BoxIcon,
  CompassIcon,
  DoorOpenIcon,
  EyeIcon,
  LayersIcon,
  SparklesIcon,
} from 'lucide-react';
import { BIGO_CITY_CAST_SUMMARY, type BigOCityGuideId } from '@/lib/memory/bigOCityCastSummary';
import { loadMemoryHubCityStage } from '@/lib/memory/memoryHubHosts';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { useSiteStats } from '@/shell/config/siteStats';
import { HighlightedCodeLine } from '@/shell/landing/LandingCode';
import {
  LandingFeedbackBadge,
  LandingLink,
  LandingSectionHeader,
  LandingSegmentedTabs,
} from '@/shell/landing/LandingPrimitives';
import { GRAMMAR_SCENE_PLATES } from './memoryLanguageShowcaseData';
import { ComplexityStaircase } from './ComplexityStaircase';
import { useRevealOnScroll, useSpotlightGlow, useTiltPlate } from './useStudioMotion';
import type { LandingViewerState } from '@/shell/landing/useLandingViewerState';

const LazyCityWorldStage = lazy(() =>
  loadMemoryHubCityStage().then((mod) => ({ default: mod.CityWorldStage })),
);

function StageErrorBoundary({
  fallback,
  children,
}: {
  readonly fallback: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <ErrorBoundary
      onError={(error, info) =>
        reportCrash(error, {
          where: 'memory-language-showcase',
          extra: { componentStack: info.componentStack?.split('\n').slice(0, 8).join('\n') ?? '' },
        })
      }
      fallback={fallback}
    >
      {children}
    </ErrorBoundary>
  );
}

const PLATE_TABS = GRAMMAR_SCENE_PLATES.map((p) => ({
  id: p.id,
  label: p.tabLabel,
}));

export function MemoryLanguageShowcase({ viewer }: { readonly viewer: LandingViewerState }) {
  const { castGuideCount, city3dDistrictCount } = useSiteStats();
  const [plateId, setPlateId] = useState(GRAMMAR_SCENE_PLATES[0]!.id);
  const [pickedChoice, setPickedChoice] = useState<string | null>(null);
  const [castId, setCastId] = useState<BigOCityGuideId>(BIGO_CITY_CAST_SUMMARY[0]!.id);
  const [launch3D, setLaunch3D] = useState(false);
  const sectionReveal = useRevealOnScroll<HTMLElement>(0.05);
  const act1Spot = useSpotlightGlow();
  const plateTilt = useTiltPlate<HTMLDivElement>(2.8);

  const activePlate =
    GRAMMAR_SCENE_PLATES.find((p) => p.id === plateId) ?? GRAMMAR_SCENE_PLATES[0]!;
  const activeChoice = activePlate.recallChoices.find((c) => c.label === pickedChoice) ?? null;
  const activeCast =
    BIGO_CITY_CAST_SUMMARY.find((g) => g.id === castId) ?? BIGO_CITY_CAST_SUMMARY[0]!;

  const memoryHref = viewer.canOpenMemoryLanguage ? '/learn/memory' : '/learn/map/algorithms';
  const roomsHref = viewer.canOpenMemoryRooms ? '/learn/memory/rooms' : memoryHref;
  const worldsHref = viewer.canOpenMemoryLanguage ? '/learn/memory/worlds' : memoryHref;

  return (
    <section
      ref={sectionReveal.ref}
      id="memory-language"
      data-revealed={sectionReveal.revealed ? 'true' : 'false'}
      className="lb-band lb-band--surface lb-reveal-block"
      aria-labelledby="memory-language-title"
    >
      <div className="lb-landing__container space-y-10">
        <LandingSectionHeader
          titleId="memory-language-title"
          eyebrow="The Memory Language"
          title="Read the scene. Name the invariant. Recover the code."
          subtitle="Instead of memorizing fragile lines, every algorithm becomes a 1:12 miniature room, a picture cipher symbol, and a BigO City guide whose constraint tells you the exact line to write."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <LandingLink href={memoryHref} className="lb-btn lb-btn--ghost lb-btn--sm">
                <CompassIcon className="size-3.5" aria-hidden="true" />
                <span>Explore BigO City</span>
              </LandingLink>
              <LandingLink href={roomsHref} className="lb-btn lb-btn--primary lb-btn--sm">
                <DoorOpenIcon className="size-3.5" aria-hidden="true" />
                <span>Walk Memory House</span>
              </LandingLink>
            </div>
          }
        />

        {/* Act 1: Grammar v3.1 Scene Decoder & Picture Cipher */}
        <div
          className="lb-card lb-spotlight-card overflow-hidden p-4 sm:p-6"
          onPointerMove={act1Spot.onPointerMove}
          onPointerLeave={act1Spot.onPointerLeave}
        >
          <span ref={act1Spot.glowRef} className="lb-spotlight-glow" aria-hidden="true" />
          <div className="relative z-[1] flex flex-wrap items-center justify-between gap-3 border-b border-border-muted pb-3.5">
            <div className="space-y-0.5">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                Act I · Grammar v3.1 Causal Inference &amp; Cipher
              </p>
              <h3 className="text-base font-bold text-foreground sm:text-lg">
                Decode a Memory Room from visual clue to code invariant
              </h3>
            </div>
            <LandingSegmentedTabs
              ariaLabel="Memory Room scene plates"
              items={PLATE_TABS}
              value={plateId}
              onChange={(next) => {
                setPlateId(next);
                setPickedChoice(null);
              }}
              className="max-w-full overflow-x-auto"
            />
          </div>

          <div
            key={activePlate.id}
            className="lb-panel-fade relative z-[1] mt-4 grid gap-5 lg:grid-cols-[1.08fr_0.92fr] lg:items-start"
          >
            {/* Tactile Diorama + Picture Cipher Overlay */}
            <div className="space-y-3">
              <div
                ref={plateTilt.ref}
                onPointerMove={plateTilt.onPointerMove}
                onPointerLeave={plateTilt.onPointerLeave}
                className="lb-diorama-plate lb-tilt-plate"
              >
                <div className="relative aspect-[16/10] overflow-hidden bg-surface-200">
                  <img
                    src={activePlate.sceneImage}
                    alt={activePlate.sceneAlt}
                    width={960}
                    height={600}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                  <span className="lb-diorama-badge absolute top-2.5 left-2.5">
                    <SparklesIcon className="size-3 text-accent" aria-hidden="true" />
                    <span>{activePlate.title}</span>
                  </span>
                </div>
                <div className="lb-diorama-plate__caption flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <img
                      src={activePlate.cipherImage}
                      alt={activePlate.cipherName}
                      width={44}
                      height={44}
                      loading="lazy"
                      decoding="async"
                      className="size-10 rounded-md border border-border-default bg-surface-100 object-cover"
                    />
                    <div>
                      <p className="font-mono text-[10px] font-semibold uppercase text-foreground-lighter">
                        Cipher Sign · {activePlate.cipherName}
                      </p>
                      <p className="lb-hand-note text-xs text-accent">“{activePlate.handCue}”</p>
                    </div>
                  </div>
                  <span className="font-mono text-[10px] text-foreground-lighter">
                    {activePlate.wing}
                  </span>
                </div>
              </div>
            </div>

            {/* 4-Step Causal Inference Chain + Interactive Recall Check */}
            <div className="space-y-3">
              <ol className="grid gap-2">
                <li className="rounded-lg border border-border-default bg-surface-75 p-2.5">
                  <span className="lb-tint-pill lb-tint-pill--coral font-mono text-[10px] font-semibold uppercase">
                    1. Visual Paradox
                  </span>
                  <p className="mt-1.5 text-xs leading-relaxed text-foreground text-pretty">
                    {activePlate.visualParadox}
                  </p>
                </li>
                <li className="rounded-lg border border-border-default bg-surface-75 p-2.5">
                  <span className="lb-tint-pill lb-tint-pill--sky font-mono text-[10px] font-semibold uppercase">
                    2. Constraint Question
                  </span>
                  <p className="mt-1.5 text-xs leading-relaxed text-foreground text-pretty">
                    {activePlate.constraintQuestion}
                  </p>
                </li>
                <li className="rounded-lg border border-[var(--tint-emerald-line)] bg-[var(--tint-emerald-bg)] p-2.5">
                  <span className="font-mono text-[10px] font-semibold uppercase text-[var(--tint-emerald)]">
                    3. Invariant Rule
                  </span>
                  <p className="mt-1 text-xs font-medium leading-relaxed text-foreground text-pretty">
                    {activePlate.invariantRule}
                  </p>
                </li>
                <li className="rounded-lg border border-border-default bg-[var(--code-bg)] p-2.5">
                  <span className="lb-tint-pill lb-tint-pill--violet font-mono text-[10px] font-semibold uppercase">
                    4. Code Mapping
                  </span>
                  <code className="mt-1.5 block overflow-x-auto whitespace-pre font-mono text-xs">
                    <HighlightedCodeLine code={activePlate.codeMapping} lang="python" />
                  </code>
                </li>
              </ol>

              {/* Mini Decode Check */}
              <div className="rounded-lg border border-border-default bg-surface-75 p-3 space-y-2">
                <p className="text-xs font-semibold text-foreground">{activePlate.recallPrompt}</p>
                <div className="grid gap-1.5">
                  {activePlate.recallChoices.map((choice) => {
                    const selected = pickedChoice === choice.label;
                    return (
                      <button
                        tabIndex={0}
                        key={choice.label}
                        type="button"
                        onClick={() => setPickedChoice(choice.label)}
                        className={cn(
                          'rounded-md border px-2.5 py-2 text-start text-xs transition-colors cursor-pointer',
                          selected
                            ? choice.correct
                              ? 'border-border-brand bg-accent/14 font-semibold text-foreground'
                              : 'border-border-warning bg-warning-500/12 text-foreground'
                            : 'border-border-default bg-surface-100 text-foreground-light hover:text-foreground',
                        )}
                      >
                        {choice.label}
                      </button>
                    );
                  })}
                </div>
                {activeChoice && (
                  <LandingFeedbackBadge tone={activeChoice.correct ? 'success' : 'warn'}>
                    {activeChoice.explanation}
                  </LandingFeedbackBadge>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Act 2: Interactive Professor Quest Complexity Staircase (O(1) -> O(n!)) */}
        <ComplexityStaircase memoryHref={memoryHref} />

        {/* Act 3: BigO City Cast & Interactive 3D Memory World */}
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          {/* BigO City Cast */}
          <div className="lb-card lb-reveal-card flex flex-col justify-between gap-4 p-4 sm:p-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                  <LayersIcon className="size-3.5" aria-hidden="true" />
                  <span>Act III · BigO City Cast</span>
                </span>
                {castGuideCount > 0 && (
                  <span className="font-mono text-xs text-foreground-lighter">
                    {countLabel(castGuideCount, 'guide')}
                  </span>
                )}
              </div>
              <h3 className="text-base font-bold text-foreground sm:text-lg">
                Meet the guides who anchor every data structure
              </h3>

              <div
                className="flex flex-wrap gap-1.5"
                role="group"
                aria-label="BigO City character guides"
              >
                {BIGO_CITY_CAST_SUMMARY.map((guide) => {
                  const selected = guide.id === activeCast.id;
                  return (
                    <button
                      tabIndex={0}
                      key={guide.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setCastId(guide.id)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border py-0.5 ps-0.5 pe-2.5 text-xs transition-colors cursor-pointer',
                        selected
                          ? 'border-border-brand bg-accent/15 font-semibold text-foreground'
                          : 'border-border-default bg-surface-75 text-foreground-light hover:text-foreground',
                      )}
                    >
                      <span className="size-5 shrink-0 overflow-hidden rounded-full bg-surface-100">
                        <img
                          src={guide.portraitThumb}
                          alt=""
                          width={24}
                          height={24}
                          loading="lazy"
                          decoding="async"
                          className={cn(
                            'size-full object-cover object-top',
                            guide.id === 'buffer' && 'scale-[1.42] origin-[50%_18%]',
                          )}
                        />
                      </span>
                      <span>{guide.name}</span>
                    </button>
                  );
                })}
              </div>

              <div
                key={activeCast.id}
                className="lb-panel-fade flex items-start gap-3 rounded-lg border border-border-default bg-surface-75 p-3"
              >
                <div className="size-14 shrink-0 overflow-hidden rounded-lg border border-border-default bg-surface-100">
                  <img
                    src={activeCast.portraitThumb}
                    alt={activeCast.name}
                    width={56}
                    height={56}
                    loading="lazy"
                    decoding="async"
                    className={cn(
                      'size-full object-cover object-top',
                      activeCast.id === 'buffer' && 'scale-[1.42] origin-[50%_18%]',
                    )}
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-sm font-bold text-foreground">{activeCast.name}</strong>
                    <span className="rounded border border-border-brand/45 bg-surface-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-accent">
                      {activeCast.room.pattern} · {activeCast.district}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-foreground-light">
                    {activeCast.description}
                  </p>
                  <p className="text-[11px] font-medium text-foreground">
                    {activeCast.room.description}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg border border-border-default bg-surface-75 p-2.5">
                  <p className="font-mono text-[10px] uppercase tracking-wide text-foreground-lighter">
                    Home room
                  </p>
                  <p className="mt-0.5 font-semibold text-foreground">{activeCast.room.title}</p>
                </div>
                <div className="rounded-lg border border-border-default bg-surface-75 p-2.5">
                  <p className="font-mono text-[10px] uppercase tracking-wide text-foreground-lighter">
                    Role in city
                  </p>
                  <p className="mt-0.5 font-semibold text-foreground">{activeCast.title}</p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-muted pt-3 text-xs">
              <LandingLink
                href={memoryHref}
                className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
              >
                <span>Open BigO City Field Guide</span>
                <ArrowRightIcon className="size-3.5" aria-hidden="true" />
              </LandingLink>
              <LandingLink
                href="/learn/memory/alphabet"
                className="font-medium text-foreground-light hover:text-foreground"
              >
                Memory Alphabet →
              </LandingLink>
            </div>
          </div>

          {/* Interactive 3D Memory World Preview */}
          <div className="lb-card lb-reveal-card flex flex-col justify-between gap-4 p-4 sm:p-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                  <BoxIcon className="size-3.5" aria-hidden="true" />
                  <span>Interactive 3D Memory Palace</span>
                </span>
                <span className="font-mono text-xs text-foreground-lighter">
                  Orbit &amp; Inspect
                </span>
              </div>
              <h3 className="text-base font-bold text-foreground sm:text-lg">
                Step inside a real 3D BigO City room
              </h3>

              {!launch3D ? (
                <div className="lb-diorama-plate">
                  <div className="relative aspect-[16/10] bg-surface-200">
                    <img
                      src="/assets/landing/two-sum-sorted-room-800.webp"
                      alt="Cutaway 3D Two Pointers Memory Room inside BigO City"
                      width={800}
                      height={450}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 flex flex-col items-start justify-end gap-2 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-4 pt-12 pb-4">
                      <p className="max-w-xs text-xs font-medium text-white drop-shadow-xs">
                        Walk 5 themed Memory Palaces &amp;{' '}
                        {city3dDistrictCount > 0
                          ? countLabel(city3dDistrictCount, 'interactive 3D district')
                          : 'interactive 3D districts'}{' '}
                        right in the browser.
                      </p>
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => setLaunch3D(true)}
                        className="lb-btn lb-btn--primary lb-btn--sm"
                      >
                        <EyeIcon className="size-3.5" aria-hidden="true" />
                        <span>Launch Interactive 3D Room</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="lb-3d-stage-host">
                  <StageErrorBoundary
                    fallback={
                      <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center text-xs text-foreground-light">
                        <p>3D preview runs inside the full Worlds Studio.</p>
                        <LandingLink
                          href={worldsHref}
                          className="lb-btn lb-btn--primary lb-btn--sm"
                        >
                          Open Rooms Studio
                        </LandingLink>
                      </div>
                    }
                  >
                    <Suspense
                      fallback={
                        <div className="flex h-full items-center justify-center text-xs text-foreground-light">
                          Loading 3D Memory Palace…
                        </div>
                      }
                    >
                      <LazyCityWorldStage showStageHeader />
                    </Suspense>
                  </StageErrorBoundary>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-muted pt-3 text-xs">
              <LandingLink
                href={worldsHref}
                className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
              >
                <span>Open Full 3D Rooms Studio</span>
                <ArrowRightIcon className="size-3.5" aria-hidden="true" />
              </LandingLink>
              <LandingLink
                href={roomsHref}
                className="font-medium text-foreground-light hover:text-foreground"
              >
                Scene Book →
              </LandingLink>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
