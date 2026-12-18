import { ArrowRight, BriefcaseBusiness, CheckCircle2, Layers } from 'lucide-react';
import { LandingLink, LandingSectionHeader } from '@/shell/landing/LandingPrimitives';
import { useRevealOnScroll, useSpotlightGlow } from './useStudioMotion';

const JOB_STAGES = ['Scout', 'Applied', 'Interview', 'Offer'] as const;

const ERP_MODULES = [
  { label: 'POS', pulseClass: 'is-b1' },
  { label: 'Inventory', pulseClass: 'is-b2' },
  { label: 'Sales', pulseClass: 'is-b3' },
  { label: 'Purchasing', pulseClass: 'is-b4' },
  { label: 'Finance', pulseClass: 'is-b5' },
  { label: 'HR', pulseClass: 'is-b6' },
] as const;

function JobsSpotlightCard() {
  const spot = useSpotlightGlow();

  return (
    <article
      className="lb-suite-card lb-suite-card--sky lb-spotlight-card"
      onPointerMove={spot.onPointerMove}
      onPointerLeave={spot.onPointerLeave}
    >
      <span
        ref={spot.glowRef}
        className="lb-spotlight-glow lb-spotlight-glow--sky"
        aria-hidden="true"
      />
      <div className="relative z-[1] flex h-full flex-col justify-between gap-5">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--tint-sky)]">
              <span className="lb-tint-icon--sky grid size-7 place-items-center rounded-md border">
                <BriefcaseBusiness className="size-3.5" aria-hidden="true" />
              </span>
              Linear Jobs
            </span>
            <span className="lb-tint-pill lb-tint-pill--sky text-xs font-medium">
              Career cockpit
            </span>
          </div>

          <h3 className="text-xl font-bold tracking-tight text-balance text-foreground">
            Move from open role to signed offer cleanly
          </h3>
          <p className="text-sm leading-relaxed text-foreground-light text-pretty">
            Scout target engineering roles, tailor résumés to each JD, track every interview round,
            and jump straight back into Learn practice before you dial in.
          </p>

          {/* Animated pipeline vignette */}
          <div className="lb-mini-stage" aria-hidden="true">
            <div className="lb-jobs-pipeline">
              {JOB_STAGES.map((stage, idx) => (
                <div key={stage} className="lb-jobs-col">
                  <span className="lb-jobs-col__label">{stage}</span>
                  <div className={cnStageSlot(idx)}>
                    <span className="lb-jobs-card-line w-4/5" />
                    <span className="lb-jobs-card-line w-1/2 opacity-65" />
                  </div>
                </div>
              ))}
              <span className="lb-jobs-runner" />
            </div>
            <div className="mt-2.5 flex items-center justify-between text-xs text-foreground-light">
              <span className="inline-flex items-center gap-1.5 font-mono text-[var(--tint-sky)]">
                <CheckCircle2 className="size-3.5" />
                Résumé match synced
              </span>
              <span className="font-mono text-foreground-lighter">2,300+ company radars</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-border-muted pt-3.5">
          <span className="text-xs text-foreground-lighter">
            Scout · Résumés · Pipeline · AI Apply
          </span>
          <LandingLink
            href="/jobs/overview"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--tint-sky)] hover:underline"
          >
            <span>Explore Linear Jobs</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </LandingLink>
        </div>
      </div>
    </article>
  );
}

function cnStageSlot(idx: number): string {
  return idx === 2 ? 'lb-jobs-card is-highlighted' : 'lb-jobs-card';
}

function ErpSpotlightCard() {
  const spot = useSpotlightGlow();

  return (
    <article
      className="lb-suite-card lb-suite-card--amber lb-spotlight-card"
      onPointerMove={spot.onPointerMove}
      onPointerLeave={spot.onPointerLeave}
    >
      <span
        ref={spot.glowRef}
        className="lb-spotlight-glow lb-spotlight-glow--amber"
        aria-hidden="true"
      />
      <div className="relative z-[1] flex h-full flex-col justify-between gap-5">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--tint-amber)]">
              <span className="lb-tint-icon--amber grid size-7 place-items-center rounded-md border">
                <Layers className="size-3.5" aria-hidden="true" />
              </span>
              Linear ERP
            </span>
            <span className="lb-tint-pill lb-tint-pill--amber text-xs font-medium">
              Open operations core
            </span>
          </div>

          <h3 className="text-xl font-bold tracking-tight text-balance text-foreground">
            Run checkout, stock, ledger, and payroll together
          </h3>
          <p className="text-sm leading-relaxed text-foreground-light text-pretty">
            Offline-ready POS, multi-warehouse inventory, B2B sales orders, supplier purchasing,
            double-entry finance, and HR engineered to deploy together or module by module.
          </p>

          {/* Animated modular operations pulse */}
          <div className="lb-mini-stage" aria-hidden="true">
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
              {ERP_MODULES.map((mod) => (
                <div key={mod.label} className="lb-erp-tile">
                  <span className={`lb-erp-bar ${mod.pulseClass}`} />
                  <span className="truncate text-xs font-medium text-foreground">{mod.label}</span>
                </div>
              ))}
            </div>
            <div className="mt-2.5 flex items-center justify-between text-xs text-foreground-light">
              <span className="inline-flex items-center gap-1.5 font-mono text-[var(--tint-amber)]">
                <span className="lb-pulse-dot inline-block size-2 rounded-full bg-[var(--tint-amber)]" />
                Ledger &amp; stock reconciled
              </span>
              <span className="font-mono text-foreground-lighter">6 core suites</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-border-muted pt-3.5">
          <span className="text-xs text-foreground-lighter">POS · Inventory · Finance · HR</span>
          <LandingLink
            href="/erp/site"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--tint-amber)] hover:underline"
          >
            <span>Explore Linear ERP</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </LandingLink>
        </div>
      </div>
    </article>
  );
}

export function SuiteShowcase() {
  const { ref, revealed } = useRevealOnScroll<HTMLElement>(0.08);

  return (
    <section
      ref={ref}
      id="suite"
      data-revealed={revealed ? 'true' : 'false'}
      className="lb-band lb-band--surface lb-reveal-block"
      aria-labelledby="suite-showcase-title"
    >
      <div className="lb-landing__container space-y-6">
        <LandingSectionHeader
          titleId="suite-showcase-title"
          eyebrow="Also by LinearBits"
          title="Two more workspaces built on the same craft"
          subtitle="Beyond interview mastery, explore our career cockpit for job hunters and our modular operations suite for real businesses."
        />

        <div className="grid gap-4 lg:grid-cols-2">
          <JobsSpotlightCard />
          <ErpSpotlightCard />
        </div>
      </div>
    </section>
  );
}
