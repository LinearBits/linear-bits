import { useEffect, useState } from 'react';
import { BadgeCheck, Calculator, Eye, ShieldCheck, Sparkles } from 'lucide-react';
import { getBillingValueSummary, type BillingValueSummary } from '@/platform/api/billingValueApi';
import { accountStandingKey } from '@/platform/session/accountStanding';
import { useAuthOptional } from '@/platform/session/authContext';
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
  const auth = useAuthOptional();
  const accountKey = signedIn
    ? `${auth?.profile?.id ?? auth?.userId ?? 'signed-in'}:${auth?.identityEpoch ?? 0}:${accountStandingKey(auth?.profile ?? null)}`
    : '';
  const [summaryState, setSummaryState] = useState<{
    key: string;
    data: BillingValueSummary;
  } | null>(null);
  const [portfolioPreviewOpen, setPortfolioPreviewOpen] = useState(false);

  useEffect(() => {
    setPortfolioPreviewOpen(false);
    if (!accountKey) return;
    let alive = true;
    void getBillingValueSummary()
      .then((res) => {
        if (alive && res.ok && res.data) {
          setSummaryState({ key: accountKey, data: res.data });
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [accountKey]);

  const summary = summaryState?.key === accountKey ? summaryState.data : null;
  if (!signedIn || !summary) return null;

  const { metrics, pricing, highlights } = summary;
  const hasSavings = pricing.annualSavingsCents > 0 && pricing.annualCents > 0;
  const hasUsage =
    metrics.solvedProblems > 0 ||
    metrics.trackedApplications > 0 ||
    metrics.dueReviews > 0 ||
    metrics.resumesCount > 0 ||
    metrics.bestStreakDays > 0;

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
          <Sparkles className="size-3.5 text-accent" aria-hidden />
          Your LinearBits workspace value
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {hasSavings ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-good/15 px-2 py-0.5 text-[length:var(--fs-tight,11px)] font-semibold text-good">
              <Calculator className="size-3" aria-hidden />
              Annual saves {pricing.savingsPct}% (breaks even month {pricing.breakEvenMonths})
            </span>
          ) : null}
          {!compact ? (
            <button
              type="button"
              data-testid="verified-portfolio-preview-toggle"
              aria-expanded={portfolioPreviewOpen}
              onClick={() => setPortfolioPreviewOpen((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-md border border-border-control bg-control px-2 py-0.5 text-[length:var(--fs-tight,11px)] font-medium text-foreground-light hover:border-border-control-hover hover:text-ink"
            >
              <Eye className="size-3 text-accent" aria-hidden />
              {portfolioPreviewOpen ? 'Hide portfolio badge' : 'Preview Verified Portfolio Badge'}
            </button>
          ) : null}
        </div>
      </div>

      {hasUsage ? (
        <dl className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2">
          <div className="min-w-0 rounded-md border border-border-muted bg-surface-75 p-2.5">
            <dt className="text-[length:var(--fs-tight,11px)] text-foreground-lighter">
              Problems solved
            </dt>
            <dd className="font-semibold tabular-nums text-ink">{metrics.solvedProblems}</dd>
          </div>
          <div className="min-w-0 rounded-md border border-border-muted bg-surface-75 p-2.5">
            <dt className="text-[length:var(--fs-tight,11px)] text-foreground-lighter">
              Applications tracked
            </dt>
            <dd className="font-semibold tabular-nums text-ink">{metrics.trackedApplications}</dd>
          </div>
          <div className="min-w-0 rounded-md border border-border-muted bg-surface-75 p-2.5">
            <dt className="text-[length:var(--fs-tight,11px)] text-foreground-lighter">
              Due FSRS cards
            </dt>
            <dd className="font-semibold tabular-nums text-ink">{metrics.dueReviews}</dd>
          </div>
          <div className="min-w-0 rounded-md border border-border-muted bg-surface-75 p-2.5">
            <dt className="text-[length:var(--fs-tight,11px)] text-foreground-lighter">
              Best streak
            </dt>
            <dd className="font-semibold tabular-nums text-ink">{metrics.bestStreakDays}d</dd>
          </div>
          {!compact ? (
            <div className="min-w-0 rounded-md border border-border-muted bg-surface-75 p-2.5">
              <dt className="text-[length:var(--fs-tight,11px)] text-foreground-lighter">
                30d active days
              </dt>
              <dd className="font-semibold tabular-nums text-ink">{metrics.activeDays30}</dd>
            </div>
          ) : null}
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
              <BadgeCheck className="size-4 text-accent" aria-hidden />
              Verified LinearBits Practice &amp; Credentials Badge (Shared Résumé Preview)
            </span>
            <span className="inline-flex items-center gap-1 rounded bg-accent/15 px-2 py-0.5 font-mono text-2xs text-accent">
              <ShieldCheck className="size-3" aria-hidden />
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
