import { Component, Suspense, lazy, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  Box,
  Compass,
  DoorOpen,
  Eye,
  Layers,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { BIGO_CITY_CAST_SUMMARY, type BigOCityGuideId } from '@/lib/memory/bigOCityCastSummary';
import { loadMemoryHubCityStage } from '@/lib/memory/memoryHubHosts';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { useSiteStats } from '@/shell/config/siteStats';
import {
  LandingFeedbackBadge,
  LandingLink,
  LandingSectionHeader,
  LandingSegmentedTabs,
} from '@/shell/landing/LandingPrimitives';
import { COMPLEXITY_STAIRS, GRAMMAR_SCENE_PLATES } from './memoryLanguageShowcaseData';
import type { LandingViewerState } from '@/shell/landing/useLandingViewerState';

const LazyCityWorldStage = lazy(() =>
  loadMemoryHubCityStage().then((mod) => ({ default: mod.CityWorldStage })),
);

class StageErrorBoundary extends Component<
  { readonly fallback: ReactNode; readonly children: ReactNode },
  { hasError: boolean }
> {
  override state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  override render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

const PLATE_TABS = GRAMMAR_SCENE_PLATES.map((p) => ({
  id: p.id,
  label: p.tabLabel,
}));

export function MemoryLanguageShowcase({ viewer }: { readonly viewer: LandingViewerState }) {
  const { districtCount } = useSiteStats();
  const [plateId, setPlateId] = useState(GRAMMAR_SCENE_PLATES[0]!.id);
  const [pickedChoice, setPickedChoice] = useState<string | null>(null);
  const [stairId, setStairId] = useState('ologn');
  const [castId, setCastId] = useState<BigOCityGuideId>(BIGO_CITY_CAST_SUMMARY[0]!.id);
  const [launch3D, setLaunch3D] = useState(false);

  const activePlate =
    GRAMMAR_SCENE_PLATES.find((p) => p.id === plateId) ?? GRAMMAR_SCENE_PLATES[0]!;
  const activeChoice = activePlate.recallChoices.find((c) => c.label === pickedChoice) ?? null;
  const activeStair = COMPLEXITY_STAIRS.find((s) => s.id === stairId) ?? COMPLEXITY_STAIRS[1]!;
  const activeCast =
    BIGO_CITY_CAST_SUMMARY.find((g) => g.id === castId) ?? BIGO_CITY_CAST_SUMMARY[0]!;

  const memoryHref = viewer.canOpenMemoryLanguage ? '/learn/memory' : '/learn/map/algorithms';
  const roomsHref = viewer.canOpenMemoryRooms ? '/learn/memory/rooms' : memoryHref;
  const worldsHref = viewer.canOpenMemoryLanguage ? '/learn/memory/worlds' : memoryHref;

  return (
    <section
      id="memory-language"
      className="lb-band lb-band--surface"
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
                <Compass className="size-3.5" aria-hidden="true" />
                <span>Explore BigO City</span>
              </LandingLink>
              <LandingLink href={roomsHref} className="lb-btn lb-btn--primary lb-btn--sm">
                <DoorOpen className="size-3.5" aria-hidden="true" />
                <span>Walk Memory House</span>
              </LandingLink>
            </div>
          }
        />

        {/* Act 1: Grammar v3.1 Scene Decoder & Picture Cipher */}
        <div className="lb-card lb-reveal-card overflow-hidden p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-muted pb-3.5">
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

          <div className="mt-4 grid gap-5 lg:grid-cols-[1.08fr_0.92fr] lg:items-start">
            {/* Tactile Diorama + Picture Cipher Overlay */}
            <div className="space-y-3">
              <div className="lb-diorama-plate">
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
                    <Sparkles className="size-3 text-accent" aria-hidden="true" />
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
                  <span className="font-mono text-[10px] font-semibold uppercase text-foreground-lighter">
                    1. Visual Paradox
                  </span>
                  <p className="mt-0.5 text-xs leading-relaxed text-foreground">
                    {activePlate.visualParadox}
                  </p>
                </li>
                <li className="rounded-lg border border-border-default bg-surface-75 p-2.5">
                  <span className="font-mono text-[10px] font-semibold uppercase text-foreground-lighter">
                    2. Constraint Question
                  </span>
                  <p className="mt-0.5 text-xs leading-relaxed text-foreground">
                    {activePlate.constraintQuestion}
                  </p>
                </li>
                <li className="rounded-lg border border-border-brand/50 bg-accent/8 p-2.5">
                  <span className="font-mono text-[10px] font-semibold uppercase text-accent">
                    3. Invariant Rule
                  </span>
                  <p className="mt-0.5 text-xs font-medium leading-relaxed text-foreground">
                    {activePlate.invariantRule}
                  </p>
                </li>
                <li className="rounded-lg border border-border-default bg-studio p-2.5">
                  <span className="font-mono text-[10px] font-semibold uppercase text-foreground-lighter">
                    4. Code Mapping
                  </span>
                  <code className="mt-0.5 block font-mono text-xs text-accent">
                    {activePlate.codeMapping}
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
        <div className="lb-card lb-reveal-card p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-muted pb-3.5">
            <div>
              <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                <TrendingUp className="size-3.5" aria-hidden="true" />
                <span>Act II · The Complexity Staircase</span>
              </p>
              <h3 className="text-base font-bold text-foreground sm:text-lg">
                Feel Big-O growth physically from O(1) portals to O(n!) fans
              </h3>
            </div>
            <LandingLink
              href={memoryHref}
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
            >
              <span>See all Memory Guides</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </LandingLink>
          </div>

          <div
            className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7"
            role="group"
            aria-label="Complexity tiers"
          >
            {COMPLEXITY_STAIRS.map((tier) => (
              <button
                key={tier.id}
                type="button"
                aria-pressed={tier.id === activeStair.id}
                onClick={() => setStairId(tier.id)}
                className="lb-stair-btn"
              >
                <span className="font-mono text-xs font-bold text-accent">{tier.notation}</span>
                <span className="text-[11px] font-semibold text-foreground">{tier.title}</span>
                <span className="font-mono text-[10px] text-foreground-lighter">
                  n=1k: {tier.opsAt1000}
                </span>
              </button>
            ))}
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
            <div className="lb-museum-mat">
              <div className="lb-diorama-plate">
                <div className="relative aspect-[16/10] bg-surface-100">
                  <img
                    src={activeStair.image}
                    alt={activeStair.imageAlt}
                    width={768}
                    height={480}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                  <span className="lb-diorama-badge absolute bottom-2 left-2 font-mono">
                    {activeStair.notation} · {activeStair.title}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-lg border border-border-default bg-surface-75 p-3">
                  <span className="font-mono text-[10px] uppercase text-foreground-lighter">
                    When n = 10
                  </span>
                  <p className="mt-0.5 font-mono text-sm font-bold text-foreground">
                    {activeStair.opsAt10}
                  </p>
                </div>
                <div className="rounded-lg border border-border-brand/50 bg-surface-75 p-3">
                  <span className="font-mono text-[10px] uppercase text-accent">
                    When n = 1,000
                  </span>
                  <p className="mt-0.5 font-mono text-sm font-bold text-foreground">
                    {activeStair.opsAt1000}
                  </p>
                </div>
              </div>

              <p className="lb-hand-note text-sm text-accent">“{activeStair.intuition}”</p>

              <div className="space-y-1.5">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-foreground-lighter">
                  Canonical Interview Patterns at {activeStair.notation}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {activeStair.examples.map((ex) => (
                    <span
                      key={ex}
                      className="rounded-md border border-border-default bg-surface-75 px-2.5 py-1 text-xs font-medium text-foreground"
                    >
                      {ex}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Act 3: BigO City Cast & Interactive 3D Memory World */}
        <div className="grid gap-4 lg:grid-cols-2">
          {/* BigO City Cast */}
          <div className="lb-card lb-reveal-card flex flex-col justify-between gap-4 p-4 sm:p-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
                  <Layers className="size-3.5" aria-hidden="true" />
                  <span>Act III · BigO City Cast</span>
                </span>
                {districtCount > 0 && (
                  <span className="font-mono text-xs text-foreground-lighter">
                    {countLabel(districtCount, 'district')}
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
                      <img
                        src={guide.portraitThumb}
                        alt=""
                        width={24}
                        height={24}
                        loading="lazy"
                        decoding="async"
                        className="size-5 rounded-full object-cover"
                      />
                      <span>{guide.name}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-start gap-3 rounded-lg border border-border-default bg-surface-75 p-3">
                <img
                  src={activeCast.portraitThumb}
                  alt={activeCast.name}
                  width={56}
                  height={56}
                  loading="lazy"
                  decoding="async"
                  className="size-14 shrink-0 rounded-lg border border-border-default bg-surface-100 object-cover"
                />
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
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-muted pt-3 text-xs">
              <LandingLink
                href={memoryHref}
                className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
              >
                <span>Open BigO City Field Guide</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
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
                  <Box className="size-3.5" aria-hidden="true" />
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
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-studio/55 p-4 text-center backdrop-blur-[2px]">
                      <p className="max-w-xs text-xs font-semibold text-foreground">
                        Walk 5 themed Memory Palaces &amp; 12 interactive 3D districts right in the
                        browser.
                      </p>
                      <button
                        type="button"
                        onClick={() => setLaunch3D(true)}
                        className="lb-btn lb-btn--primary lb-btn--sm"
                      >
                        <Eye className="size-3.5" aria-hidden="true" />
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
                <ArrowRight className="size-3.5" aria-hidden="true" />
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
