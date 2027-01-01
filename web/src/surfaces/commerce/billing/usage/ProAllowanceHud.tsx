import { AlertTriangleIcon, CheckCircle2Icon, ClockIcon, SparklesIcon } from 'lucide-react';
import { focusRing } from '@linearbits/design/ui/typography';
import { useProFeatureLink } from '@/hooks/useProFeatureLink';
import { describeAllowance } from '@/lib/billing/planAllowances';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { formatResetDate } from './resetLabel';
import { useAllAllowances, type AllowanceRow } from './useAllAllowances';

function ProOnlyAllowance({ meter }: { meter: AllowanceRow }) {
  const link = useProFeatureLink(meter.key);
  return (
    <li className="flex items-baseline gap-1.5 text-xs text-ink3">
      {link ? (
        <a
          {...link}
          className={cn(
            focusRing,
            'inline-flex items-center rounded-sm font-medium text-ink no-underline hover:underline pointer-coarse:min-h-11',
          )}
        >
          {meter.label}
        </a>
      ) : (
        <span className="font-medium text-ink">{meter.label}</span>
      )}
      {meter.proAllowance ? <span>{describeAllowance(meter.proAllowance)}</span> : null}
    </li>
  );
}

/**
 * Live quota HUD for Learn meters (`sandbox_runs`, `debug_traces`, `ai_requests`,
 * `printable_pack_exports`, `timed_assessment_starts`, `certificate_claims`).
 * Follows Monetization Playbook subtlety rules:
 * Pro meters stay quiet unless >=80% consumed; Free meters show live progress
 * bars and reset countdowns.
 */
export function ProAllowanceHud({
  compact = false,
  className,
  onNavigatePricing,
}: {
  compact?: boolean;
  className?: string;
  onNavigatePricing?: () => void;
}) {
  const { loading, isPro, isStaff, meters } = useAllAllowances();
  const upgrade = useOptionalPremiumUpgrade();

  const held = meters.filter((m) => m.limit !== 0);
  const proOnly = isPro
    ? []
    : meters.filter((m) => m.limit === 0 && m.proAllowance && m.proAllowance.limit !== 0);
  if (!loading && held.length === 0 && proOnly.length === 0) return null;

  const elevated = held.some((m) => m.nearCap || m.exhausted);

  return (
    <section
      data-testid="pro-allowance-hud"
      aria-label="Learn quotas and allowances"
      className={cn(
        'min-w-0 rounded-lg border border-border-default bg-surface-100 p-4 [overflow-wrap:anywhere]',
        compact && 'p-3',
        className,
      )}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[length:var(--fs-sm)] font-semibold text-ink">
            {isStaff
              ? 'Staff access status'
              : isPro
                ? 'Pro allowance status'
                : 'Your free allowances'}
          </h3>
          <p className="text-[length:var(--fs-xs)] text-ink3">
            {isStaff
              ? 'All platform staff meters are unlimited on this account.'
              : isPro && !elevated
                ? 'All Pro meters are comfortably within limits.'
                : isPro
                  ? 'One or more meters are above 80% for this cycle.'
                  : 'What you have left, and what Pro adds.'}
          </p>
        </div>
        {!isPro && (upgrade || onNavigatePricing) ? (
          <button
            tabIndex={0}
            type="button"
            onClick={() => {
              if (upgrade) {
                upgrade.open({ source: 'allowance-hud', planId: 'pro' });
              } else {
                onNavigatePricing?.();
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-border-brand bg-primary-solid px-3 py-1.5 text-[length:var(--fs-xs)] font-semibold text-primary-solid-foreground transition hover:bg-primary-solid-hover"
          >
            <SparklesIcon className="h-3.5 w-3.5" aria-hidden />
            Upgrade for more
          </button>
        ) : null}
      </div>

      {loading && meters.length === 0 ? (
        <p role="status" className="text-[length:var(--fs-xs)] text-ink3">
          Checking allowances…
        </p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-2.5">
          {held.map((meter) => {
            const reset = formatResetDate(meter.resetsAt);
            const highlightWarn = meter.nearCap || meter.exhausted;
            const toneClass = meter.exhausted
              ? 'border-border-destructive bg-badbg'
              : highlightWarn
                ? 'border-border-warning bg-warnbg'
                : 'border-border-muted bg-surface-75';
            return (
              <div key={meter.key} className={cn('min-w-0 rounded-md border p-3', toneClass)}>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[length:var(--fs-xs)] font-medium text-ink">
                    {meter.label}
                  </span>
                  {meter.exhausted ? (
                    <AlertTriangleIcon className="h-3.5 w-3.5 shrink-0 text-bad" aria-hidden />
                  ) : highlightWarn ? (
                    <AlertTriangleIcon className="h-3.5 w-3.5 shrink-0 text-warn" aria-hidden />
                  ) : (
                    <CheckCircle2Icon className="h-3.5 w-3.5 shrink-0 text-good" aria-hidden />
                  )}
                </div>

                <div className="mt-1.5 flex flex-wrap items-baseline gap-1.5 tabular-nums">
                  <span className="font-mono text-[length:var(--fs-md)] font-semibold text-ink">
                    {meter.unlimited ? 'Unlimited' : meter.remaining}
                  </span>
                  {!meter.unlimited ? (
                    <span className="text-[length:var(--fs-2xs)] text-foreground-lighter">
                      of {countLabel(meter.limit, meter.unit)} left
                    </span>
                  ) : null}
                </div>

                {!meter.unlimited && (!isPro || highlightWarn) ? (
                  <div
                    role="meter"
                    aria-label={`${meter.label} used`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={meter.percentUsed}
                    aria-valuetext={`${meter.percentUsed}% used, ${countLabel(meter.remaining, meter.unit)} left`}
                    className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-200"
                  >
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-300',
                        meter.exhausted ? 'bg-bad' : meter.nearCap ? 'bg-warn' : 'bg-brand',
                      )}
                      style={{ width: `${meter.percentUsed}%` }}
                    />
                  </div>
                ) : null}

                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 text-[length:var(--fs-2xs)] text-ink3">
                  {meter.period === 'never' ? null : (
                    <span>per {meter.period.replace('_', ' ')}</span>
                  )}
                  {reset ? (
                    <span className="inline-flex items-center gap-1">
                      <ClockIcon className="h-3 w-3" aria-hidden />
                      {reset}
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {proOnly.length > 0 ? (
        <div className={cn(held.length > 0 && 'mt-3 border-t border-border-muted pt-3')}>
          <h4 className="text-xs font-medium text-ink2">Added by Pro</h4>
          <ul className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1">
            {proOnly.map((meter) => (
              <ProOnlyAllowance key={meter.key} meter={meter} />
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
