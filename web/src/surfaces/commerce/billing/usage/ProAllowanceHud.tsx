import { AlertTriangle, CheckCircle2, Clock, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { useAllAllowances } from './useAllAllowances';

function formatResetDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const diffMs = d.getTime() - Date.now();
  if (diffMs > 0 && diffMs < 24 * 60 * 60 * 1000) {
    const hrs = Math.max(1, Math.ceil(diffMs / (60 * 60 * 1000)));
    return `Resets in ~${hrs}h`;
  }
  return `Resets ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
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
  const { loading, isPro, meters } = useAllAllowances();
  const upgrade = useOptionalPremiumUpgrade();

  if (!loading && meters.length === 0) return null;

  const elevated = meters.some((m) => m.nearCap || m.exhausted);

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
            {isPro ? 'Pro allowance status' : 'Your free allowances'}
          </h3>
          <p className="text-[length:var(--fs-xs)] text-ink3">
            {isPro && !elevated
              ? 'All Pro meters are comfortably within limits.'
              : isPro
                ? 'One or more meters are above 80% for this cycle.'
                : 'Hosted runs, study packs, and timed assessments left this period.'}
          </p>
        </div>
        {!isPro && (upgrade || onNavigatePricing) ? (
          <button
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
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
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
          {meters.map((meter) => {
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
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-bad" aria-hidden />
                  ) : highlightWarn ? (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warn" aria-hidden />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-good" aria-hidden />
                  )}
                </div>

                <div className="mt-1.5 flex flex-wrap items-baseline gap-1.5 tabular-nums">
                  <span className="font-mono text-[length:var(--fs-md)] font-semibold text-ink">
                    {meter.unlimited ? 'Unlimited' : meter.remaining}
                  </span>
                  {!meter.unlimited ? (
                    <span className="text-[length:var(--fs-2xs)] text-foreground-lighter">
                      / {meter.limit} {meter.unit} left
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
                    aria-valuetext={`${meter.percentUsed}% used, ${meter.remaining} ${meter.unit} left`}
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
                  <span>per {meter.period.replace('_', ' ')}</span>
                  {reset ? (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" aria-hidden />
                      {reset}
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
