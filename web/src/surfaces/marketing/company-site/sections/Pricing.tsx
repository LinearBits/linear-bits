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
          <p className="mt-1 text-2xl font-extrabold text-ink">$0</p>
          <p className="mt-2 text-sm text-ink2">
            All Easy coding problems, core lessons, interactive Memory Rooms, and starter Job
            Search &amp; résumé tools.
          </p>
        </div>
        <a
          href={learnHref}
          {...newTabProps(learnHref)}
          className="btn btn-ghost mt-5 justify-center"
        >
          Start preparing free
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </a>
      </div>
      <div className="flex flex-col justify-between rounded-card border border-accent/50 bg-bg/50 p-5 shadow-co-glow">
        <div>
          <p className="text-base font-bold text-ink">Pro</p>
          <p className="mt-1 text-2xl font-extrabold text-ink">
            Unified Tech Prep Pro
          </p>
          <p className="mt-2 text-sm text-ink2">
            Full coding problem library, Full-Stack practice sets, cloud progress sync,
            collaboration boards, and AI career tools across Learn and Jobs.
          </p>
        </div>
        <a
          href={learnHref}
          {...newTabProps(learnHref)}
          className="btn btn-primary mt-5 justify-center"
        >
          {signedIn ? 'Open Tech Prep billing' : 'Sign in to upgrade'}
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
          title="Simple pricing for Tech Prep"
          subtitle="Start free on Easy problems, lessons, and Memory Rooms. One Pro plan covers interview prep across Learn and Career tools (Resumes, AI Apply, and Pipeline)."
        />

        <div className="mt-10 rounded-panel border border-edge bg-surface p-6 shadow-glass sm:p-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-ink">
                LinearBits Tech Prep — Free &amp; Pro
              </h3>
              <span className="font-brand text-xs text-ink2">
                Weekly, monthly, or annual billing · cancel anytime
              </span>
            </div>
            <a
              href={learnHref}
              {...newTabProps(learnHref)}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline"
            >
              {signedIn ? 'Open workspace' : 'Start preparing free'}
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
                Looking for Linear ERP business pricing?
              </p>
              <p className="text-xs text-ink2">
                Starter starts at $5/mo for a single company, with Growth and Enterprise plans
                tailored to teams and POS locations.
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
