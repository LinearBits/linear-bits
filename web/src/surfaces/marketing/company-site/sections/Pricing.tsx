import { ArrowRight } from 'lucide-react';
import { PricingGrid } from '@linearbits/shared/billing';
import { SectionHeading } from '@/surfaces/marketing/company-site/components/SectionHeading';
import { GlassCard } from '@/surfaces/marketing/company-site/components/GlassCard';
import { Reveal } from '@/surfaces/marketing/company-site/components/Reveal';
import { useBillingCheckout } from '@/surfaces/marketing/company-site/hooks/useBillingCheckout';
import { newTabProps } from '@/surfaces/marketing/company-site/lib/serviceHref';
import { useSession } from '@/surfaces/marketing/company-site/shell/SessionProvider';

/**
 * Unified Tech Prep pricing pulled straight from `/api/billing/catalog`,
 * with signed-out visitors routed cleanly to `/learn` and Linear ERP pricing
 * kept cleanly separate at `/erp/pricing`.
 */
export function Pricing() {
  const { signedIn, appUrl } = useSession();
  const { startPlanCheckout, busy, error } = useBillingCheckout();
  const learnHref = appUrl('/learn');
  const erpPricingHref = appUrl('/erp/pricing');

  const fallbackGrid = (
    <div className="grid gap-4 md:grid-cols-2" data-testid="pricing-fallback">
      <div className="flex flex-col justify-between rounded-card border border-edge bg-bg/50 p-5">
        <div>
          <p className="text-base font-bold text-ink">Free</p>
          <p className="mt-1 text-2xl font-extrabold text-ink">Start practicing</p>
          <p className="mt-2 text-sm text-ink2">
            Solve Easy problems, explore Memory Rooms, and track job applications. Learning
            progress stays in this browser.
          </p>
        </div>
        <a
          href={learnHref}
          {...newTabProps(learnHref)}
          className="btn btn-ghost mt-5 justify-center"
        >
          {signedIn ? 'Open My Learning' : 'Start practicing for free'}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </a>
      </div>
      <div className="flex flex-col justify-between rounded-card border border-accent/50 bg-bg/50 p-5 shadow-co-glow">
        <div>
          <p className="text-base font-bold text-ink">Pro</p>
          <p className="mt-1 text-2xl font-extrabold text-ink">Practice across devices</p>
          <p className="mt-2 text-sm text-ink2">
            Unlock Medium and Hard problems, sync progress across devices, and use AI coaching
            and managed AI Apply.
          </p>
        </div>
        <a
          href={appUrl('/pricing')}
          {...newTabProps(appUrl('/pricing'))}
          className="btn btn-primary mt-5 justify-center"
        >
          Compare Free and Pro
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </a>
      </div>
    </div>
  );

  return (
    <section id="pricing" className="relative py-20">
      <div className="shell">
        <SectionHeading
          eyebrow="Pricing"
          title="One Pro plan for Learn and Jobs"
          subtitle="Start for free. Upgrade for more coding problems, progress across devices, and managed AI Apply."
        />

        <div className="mt-10 rounded-panel border border-edge bg-surface p-6 shadow-glass sm:p-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-ink">
                Compare Free and Pro
              </h3>
              <span className="font-brand text-xs text-ink2">
                Cancel your Pro subscription at any time.
              </span>
            </div>
            <a
              href={learnHref}
              {...newTabProps(learnHref)}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline"
            >
              {signedIn ? 'Open My Learning' : 'Start practicing for free'}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
          <PricingGrid
            className="lb-pricing-grid"
            highlightPlanId="pro"
            allowActionWhenDisabled={!signedIn}
            onSelectPlan={(planId, interval, expectedPriceBook) =>
              void startPlanCheckout(planId, interval, expectedPriceBook)
            }
            fallback={fallbackGrid}
          />
          {busy && (
            <p className="mt-3 text-xs text-ink2" role="status">
              Opening Stripe checkout…
            </p>
          )}
          {error && (
            <p className="mt-3 text-xs text-gold" role="alert">
              {error}
            </p>
          )}
        </div>

        <Reveal className="mt-6">
          <GlassCard
            hover={false}
            className="flex flex-wrap items-center justify-between gap-4 rounded-panel px-6 py-4"
          >
            <div>
              <p className="text-sm font-semibold text-ink">
                Linear ERP plans
              </p>
              <p className="text-xs text-ink2">
                Linear ERP is billed separately. Compare plans for your team and store locations.
              </p>
            </div>
            <a
              href={erpPricingHref}
              {...newTabProps(erpPricingHref)}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline"
            >
              View Linear ERP pricing
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </GlassCard>
        </Reveal>
      </div>
    </section>
  );
}
