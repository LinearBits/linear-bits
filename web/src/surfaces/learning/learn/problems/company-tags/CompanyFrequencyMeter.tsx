import { countLabel } from '@/lib/utils/plural';
import { LockIcon, TrendingUpIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { exactCompanyFrequency, getProblemCompanyBreadth } from '@/content/companyFrequency';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { cn } from '@/lib/utils/cn';
import { COMPANY_LOOPS, usePremiumFeature } from '../../premium/premiumFeatures';
import { useCompanyFrequency } from './useCompanyFrequency';

type ProblemIdentity = Parameters<typeof getProblemCompanyBreadth>[0];

/**
 * Compact interview frequency / company-breadth indicator.
 *
 * Open discovery policy:
 * - Guest & Free viewers see the basic company breadth bar (`N companies`) so
 *   high-yield problems are visibly discoverable.
 * - Pro viewers (`company_loops`) unlock exact frequency scores (0–100),
 *   recency indicators (`2024+` direct reports), and tier breakdowns. Those come
 *   from the Pro API, so until it answers they see the breadth bar too.
 */
export function CompanyFrequencyMeter({
  problem,
  className,
}: {
  problem: ProblemIdentity;
  className?: string;
}) {
  const breadth = getProblemCompanyBreadth(problem);
  const exact = exactCompanyFrequency(useCompanyFrequency(), problem);
  const freq = exact ?? breadth;
  const entitlements = useOptionalEntitlements();
  const gate = usePremiumFeature(COMPANY_LOOPS);
  // No lock or upsell until the plan is known; a failed billing read says nothing.
  const locked = gate.resolved && !gate.allowed && entitlements?.meError !== true;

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

  const tooltipText = exact
    ? `Frequency index ${exact.score}/100 · Asked at ${exact.companyCount}/${breadth.maxCompanies} tracked companies${
        exact.latestReportedAt ? ` · Recent report (${exact.latestReportedAt})` : ''
      }`
    : `Reported at ${countLabel(freq.companyCount, 'company', 'companies')}${
        locked ? ' · Upgrade to Pro for exact frequency scores & recency analytics' : ''
      }`;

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
              width: `${exact ? exact.score : Math.round((freq.companyCount / breadth.maxCompanies) * 100)}%`,
            }}
          />
        </div>
        {exact ? (
          <span className="inline-flex items-center gap-0.5 font-mono text-[10px] tabular-nums text-ink2">
            {exact.recency === 'recent' ? (
              <TrendingUpIcon className="h-3 w-3 text-amber-500" aria-hidden="true" />
            ) : null}
            {exact.score}%
          </span>
        ) : (
          <span className="inline-flex items-center gap-0.5 font-mono text-[10px] tabular-nums text-ink3">
            {freq.companyCount}
            {locked ? <LockIcon className="h-2.5 w-2.5 opacity-60" aria-hidden="true" /> : null}
          </span>
        )}
      </div>
    </Tooltip>
  );
}
