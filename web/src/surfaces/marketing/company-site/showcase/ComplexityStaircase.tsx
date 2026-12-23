import { useState } from 'react';
import { ArrowRightIcon, TrendingUpIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { LandingLink } from '@/shell/landing/LandingPrimitives';
import { COMPLEXITY_STAIRS } from './memoryLanguageShowcaseData';
import { useSpotlightGlow } from './useStudioMotion';

const COMPLEXITY_HEIGHT_PCT: Readonly<Record<string, number>> = {
  o1: 14,
  ologn: 26,
  on: 42,
  onlogn: 56,
  on2: 72,
  o2n: 88,
  onfact: 100,
};

export function ComplexityStaircase({ memoryHref }: { readonly memoryHref: string }) {
  const [stairId, setStairId] = useState('ologn');
  const spot = useSpotlightGlow();
  const activeStair = COMPLEXITY_STAIRS.find((s) => s.id === stairId) ?? COMPLEXITY_STAIRS[1]!;

  return (
    <div
      className="lb-card lb-spotlight-card p-4 sm:p-6"
      onPointerMove={spot.onPointerMove}
      onPointerLeave={spot.onPointerLeave}
    >
      <span ref={spot.glowRef} className="lb-spotlight-glow" aria-hidden="true" />
      <div className="relative z-[1] flex flex-wrap items-center justify-between gap-3 border-b border-border-muted pb-3.5">
        <div>
          <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
            <TrendingUpIcon className="size-3.5" aria-hidden="true" />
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
          <ArrowRightIcon className="size-3.5" aria-hidden="true" />
        </LandingLink>
      </div>

      <div
        className="relative z-[1] mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7"
        role="group"
        aria-label="Complexity tiers"
      >
        {COMPLEXITY_STAIRS.map((tier) => (
          <button
            tabIndex={0}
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

      <div
        key={activeStair.id}
        className="lb-panel-fade relative z-[1] mt-4 grid gap-4 lg:grid-cols-[0.95fr_1.05fr] lg:items-center"
      >
        <div className="lb-stair-mat">
          <div className="lb-stair-mat__frame">
            <div className="relative aspect-[16/10]">
              <img
                src={activeStair.image}
                alt={activeStair.imageAlt}
                width={768}
                height={480}
                loading="lazy"
                decoding="async"
                className="lb-stair-mat__img h-full w-full object-cover"
              />
              <span className="lb-diorama-badge absolute bottom-2 left-2 font-mono">
                {activeStair.notation} · {activeStair.title}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          {/* Log-Scale Growth Comparison Strip */}
          <div
            className="lb-complexity-bars"
            role="group"
            aria-label="Relative growth scale across Big-O tiers"
          >
            {COMPLEXITY_STAIRS.map((tier) => {
              const selected = tier.id === activeStair.id;
              const pct = COMPLEXITY_HEIGHT_PCT[tier.id] ?? 30;
              return (
                <button
                  tabIndex={0}
                  key={`bar-${tier.id}`}
                  type="button"
                  aria-label={`Highlight ${tier.notation}`}
                  aria-pressed={selected}
                  onClick={() => setStairId(tier.id)}
                  className={cn('lb-complexity-bar-btn', selected && 'is-active')}
                >
                  <span
                    className="lb-complexity-bar"
                    style={{ height: `${Math.round(pct * 0.78)}%`, opacity: selected ? 1 : 0.65 }}
                  />
                  <span className="lb-complexity-bar-label">{tier.notation}</span>
                </button>
              );
            })}
          </div>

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
              <span className="font-mono text-[10px] uppercase text-accent">When n = 1,000</span>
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
  );
}
