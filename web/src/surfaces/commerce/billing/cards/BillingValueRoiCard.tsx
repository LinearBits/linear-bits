import { useState } from 'react';
import {
  BadgeCheckIcon,
  CalculatorIcon,
  EyeIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from 'lucide-react';
import { useBillingValueSummary } from '@/platform/api/queries/billingValueQueries';
import { formatAmount } from '../catalog/pricingCatalog';
import { cn } from '@/lib/utils/cn';

/**
 * Displays a signed-in member's earned LinearBits value metrics alongside
 * monthly vs. annual Pro savings, break-even month calculation (#19), and
 * an interactive Verified Public Portfolio & Resume Badge preview (#15).
 */
export function BillingValueRoiCard({
  signedIn = true,
  compact = false,
  className,
}: {
  signedIn?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const summary = useBillingValueSummary(signedIn);
  const [portfolioPreviewOpen, setPortfolioPreviewOpen] = useState(false);
  if (!signedIn || !summary) return null;

  const { metrics, pricing, highlights } = summary;
  const hasSavings = pricing.annualSavingsCents > 0 && pricing.annualCents > 0;
  const stats = [
    { label: 'Problems solved', value: metrics.solvedProblems, always: true },
    { label: 'Reviews due', value: metrics.dueReviews, always: true },
    { label: 'Open mistakes', value: metrics.mistakeJournalCount },
    { label: 'Best streak', value: metrics.bestStreakDays, unit: 'd', always: true },
    { label: 'Active days in 30', value: metrics.activeDays30, always: !compact },
    { label: 'Applications tracked', value: metrics.trackedApplications },
    { label: 'At interview', value: metrics.interviewingCount },
    { label: 'Offers', value: metrics.offersCount },
  ].filter((stat) => stat.value > 0 || stat.always);
  const hasUsage = metrics.resumesCount > 0 || stats.some((stat) => stat.value > 0);

  if (!hasSavings && !hasUsage) return null;

  return (
    <section
      aria-label="Your Pro ROI & Value Summary"
      data-testid="billing-value-roi-card"
      className={cn(
        'w-full min-w-0 rounded-lg border border-border-default bg-surface-100 p-4 text-xs [overflow-wrap:anywhere]',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-semibold text-ink">
          <SparklesIcon className="size-3.5 text-accent" aria-hidden />
          Your LinearBits workspace value
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {hasSavings ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-good/15 px-2 py-0.5 text-[length:var(--fs-tight,11px)] font-semibold text-good">
              <CalculatorIcon className="size-3" aria-hidden />
              Annual saves {pricing.savingsPct}% (breaks even month {pricing.breakEvenMonths})
            </span>
          ) : null}
          {!compact ? (
            <button
              tabIndex={0}
              type="button"
              data-testid="verified-portfolio-preview-toggle"
              aria-expanded={portfolioPreviewOpen}
              onClick={() => setPortfolioPreviewOpen((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-md border border-border-control bg-control px-2 py-0.5 text-[length:var(--fs-tight,11px)] font-medium text-foreground-light hover:border-border-control-hover hover:text-ink"
            >
              <EyeIcon className="size-3 text-accent" aria-hidden />
              {portfolioPreviewOpen ? 'Hide portfolio badge' : 'Preview Verified Portfolio Badge'}
            </button>
          ) : null}
        </div>
      </div>

      {hasUsage ? (
        <dl className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-x-4 gap-y-3">
          {stats.map((stat) => (
            <div key={stat.label} className="min-w-0">
              <dt className="text-xs text-foreground-lighter">{stat.label}</dt>
              <dd className="text-base font-semibold tabular-nums text-ink">
                {stat.value}
                {stat.unit}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      {hasSavings ? (
        <p className="mt-2 text-[length:var(--fs-tight,11px)] text-ink2">
          Switching from {formatAmount(pricing.monthlyCents, pricing.currency)}/mo to annual saves{' '}
          <strong className="text-ink">
            {formatAmount(pricing.annualSavingsCents, pricing.currency)}/yr
          </strong>{' '}
          after month {pricing.breakEvenMonths}.
        </p>
      ) : null}

      {!compact && highlights.length > 0 ? (
        <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[length:var(--fs-tight,11px)] text-ink3">
          {highlights.slice(0, 3).map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : null}

      {!compact && portfolioPreviewOpen ? (
        <div
          data-testid="verified-portfolio-preview-card"
          className="mt-3 rounded-lg border border-border-brand bg-surface-75 p-3 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <BadgeCheckIcon className="size-4 text-accent" aria-hidden />
              Verified LinearBits Practice &amp; Credentials Badge (Shared Résumé Preview)
            </span>
            <span className="inline-flex items-center gap-1 rounded bg-accent/15 px-2 py-0.5 font-mono text-2xs text-accent">
              <ShieldCheckIcon className="size-3" aria-hidden />
              Cryptographically Signed
            </span>
          </div>
          <p className="text-[length:var(--fs-tight,11px)] text-ink3">
            Embeds your verified solve count ({metrics.solvedProblems} solved ·{' '}
            {metrics.masteredProblems} mastered), {metrics.bestStreakDays}d best streak, and issued
            track diplomas directly on your public résumé share link (<code>/jobs/r/:slug</code>).
          </p>
        </div>
      ) : null}
    </section>
  );
}
