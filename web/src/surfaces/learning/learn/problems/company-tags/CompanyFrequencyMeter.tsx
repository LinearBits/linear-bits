import { Lock, TrendingUp } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { getProblemCompanyFrequency } from '@/content/companyFrequency';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { cn } from '@/lib/utils/cn';

type ProblemIdentity = Parameters<typeof getProblemCompanyFrequency>[0];

/**
 * Compact LeetCode-style interview frequency / company-breadth indicator.
 *
 * Open discovery policy:
 * - Guest & Free viewers see the basic company breadth bar (`N companies`) so
 *   high-yield problems are visibly discoverable.
 * - Pro viewers (`premium_content`) unlock exact frequency scores (0–100),
 *   recency indicators (`2024+` direct reports), and tier breakdowns.
 */
export function CompanyFrequencyMeter({
  problem,
  className,
}: {
  problem: ProblemIdentity;
  className?: string;
}) {
  const freq = getProblemCompanyFrequency(problem);
  const entitlements = useOptionalEntitlements();
  const canSeeAnalytics =
    typeof entitlements?.can === 'function' ? entitlements.can('premium_content') : false;

  if (freq.companyCount === 0) {
    return (
      <span
        className={cn('font-mono text-[11px] text-ink3/60', className)}
        aria-label="No company reports"
      >
        —
      </span>
    );
  }

  const barTone =
    freq.tier === 'high' ? 'bg-amber-500' : freq.tier === 'medium' ? 'bg-accent' : 'bg-ink3/50';

  const tooltipText = canSeeAnalytics
    ? `Frequency index ${freq.score}/100 · Asked at ${freq.companyCount}/${freq.maxCompanies} tracked companies${
        freq.latestReportedAt ? ` · Recent report (${freq.latestReportedAt})` : ''
      }`
    : `Reported at ${freq.companyCount} companies · Upgrade to Pro for exact frequency scores & recency analytics`;

  return (
    <Tooltip label={tooltipText} side="top" className="inline-flex shrink-0">
      <div
        className={cn('inline-flex items-center gap-1.5', className)}
        data-testid="company-frequency-meter"
      >
        <div className="h-1.5 w-12 overflow-hidden rounded-full bg-panel2" aria-hidden="true">
          <div
            className={cn('h-full rounded-full transition-all', barTone)}
            style={{
              width: `${canSeeAnalytics ? freq.score : Math.round((freq.companyCount / freq.maxCompanies) * 100)}%`,
            }}
          />
        </div>
        {canSeeAnalytics ? (
          <span className="inline-flex items-center gap-0.5 font-mono text-[10px] tabular-nums text-ink2">
            {freq.recency === 'recent' ? (
              <TrendingUp className="h-3 w-3 text-amber-500" aria-hidden="true" />
            ) : null}
            {freq.score}%
          </span>
        ) : (
          <span className="inline-flex items-center gap-0.5 font-mono text-[10px] tabular-nums text-ink3">
            {freq.companyCount}
            <Lock className="h-2.5 w-2.5 opacity-60" aria-hidden="true" />
          </span>
        )}
      </div>
    </Tooltip>
  );
}
