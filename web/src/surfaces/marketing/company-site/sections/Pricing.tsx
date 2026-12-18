import { ArrowRight, Sparkles } from 'lucide-react';
import { PricingGrid } from '@linearbits/shared/billing/PricingGrid';
import {
  LandingActivePlanPill,
  LandingLink,
  LandingSectionHeader,
} from '@/shell/landing/LandingPrimitives';
import type { LandingViewerState } from '@/shell/landing/useLandingViewerState';
import { useBillingCheckout } from '../hooks/useBillingCheckout';

export function Pricing({ viewer }: { readonly viewer: LandingViewerState }) {
  const { startPlanCheckout, startProCheckout, busy, error } = useBillingCheckout();

  if (viewer.loading) return null;

  if (viewer.isPaidOrStaff) {
    return <LandingActivePlanPill isStaff={viewer.isStaff} />;
  }

  if (!viewer.billingEnabled) return null;

  if (viewer.signedIn) {
    return (
      <section
        id="pricing"
        className="lb-band lb-band--tight"
        aria-labelledby="pricing-upgrade-title"
      >
        <div className="lb-landing__container">
          <div className="lb-card flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="max-w-xl">
              <p className="lb-eyebrow mb-1">
                <Sparkles className="size-3.5" aria-hidden="true" />
                <span>Upgrade to Pro</span>
              </p>
              <h2 id="pricing-upgrade-title" className="text-lg font-bold text-foreground">
                Sync across devices, run hosted code verification, and practice with AI Coach
              </h2>
              <p className="mt-1 text-sm text-foreground-light">
                Sync progress across devices, run hosted code verification, drill Senior/Staff
                production incidents, and earn verified track credentials.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void startProCheckout()}
                className="lb-btn lb-btn--primary"
              >
                {busy ? 'Opening checkout…' : 'Upgrade to Pro'}
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>
              <LandingLink href="/pricing" className="lb-btn lb-btn--ghost">
                Compare plans
              </LandingLink>
            </div>
            {error && (
              <p className="w-full text-xs text-warning-600" role="alert">
                {error}
              </p>
            )}
          </div>
        </div>
      </section>
    );
  }

  const fallbackGrid = (
    <div className="grid gap-4 md:grid-cols-2" data-testid="pricing-fallback">
      <div className="lb-card flex flex-col justify-between p-5">
        <div>
          <p className="font-mono text-xs font-semibold uppercase text-foreground-light">Free</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            Start immediately
          </p>
          <p className="mt-2 text-sm text-foreground-light">
            Every Easy problem opens without signing in, and a free account opens the entire problem
            library, reference solutions, Memory Rooms, animation replays, and Game Dojo
            sessions—saved locally in this browser.
          </p>
        </div>
        <LandingLink
          href="/learn/studio?item=two-sum-sorted"
          className="lb-btn lb-btn--ghost mt-5 w-full"
        >
          Start learning free
          <ArrowRight className="size-4" aria-hidden="true" />
        </LandingLink>
      </div>
      <div className="lb-card flex flex-col justify-between border-border-brand p-5">
        <div>
          <p className="font-mono text-xs font-semibold uppercase text-accent">Pro</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            Full SWE · Senior · Staff Studio
          </p>
          <p className="mt-2 text-sm text-foreground-light">
            Hosted multi-language execution and verified submissions, timed Tech Prep rubrics,
            cross-device sync, AI Coach, and verified credentials.
          </p>
        </div>
        <LandingLink href="/pricing" className="lb-btn lb-btn--primary mt-5 w-full">
          Compare Free and Pro
          <ArrowRight className="size-4" aria-hidden="true" />
        </LandingLink>
      </div>
    </div>
  );

  return (
    <section id="pricing" className="lb-band lb-band--surface" aria-labelledby="pricing-title">
      <div className="lb-landing__container space-y-5">
        <LandingSectionHeader
          titleId="pricing-title"
          eyebrow="Transparent access"
          title="Practice free. Go Pro for full interview loops."
          subtitle="Every course syllabus, Memory Room, and Easy problem opens without an account, and signing in free opens every Medium and Hard problem. Upgrade when you want cross-device sync, hosted execution, and AI Coach."
          action={
            <LandingLink
              href="/pricing"
              className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline"
            >
              Full plan comparison
              <ArrowRight className="size-4" aria-hidden="true" />
            </LandingLink>
          }
        />

        {viewer.billingEnabled && (
          <div className="lb-card p-5 sm:p-6">
            <PricingGrid
              className="lb-pricing-grid"
              highlightPlanId="pro"
              allowActionWhenDisabled
              onSelectPlan={(planId, interval, expectedPriceBook) =>
                void startPlanCheckout(planId, interval, expectedPriceBook)
              }
              fallback={fallbackGrid}
            />
            {busy && (
              <p className="mt-3 text-xs text-foreground-light" role="status">
                Opening Stripe checkout…
              </p>
            )}
            {error && (
              <p className="mt-3 text-xs text-warning-600" role="alert">
                {error}
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
