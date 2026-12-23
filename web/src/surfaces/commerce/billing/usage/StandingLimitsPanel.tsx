import { LayersIcon, UsersIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { countLabel, plural } from '@/lib/utils/plural';
import { useAllAllowances } from './useAllAllowances';

const LIMIT_ICON = {
  interview_boards: LayersIcon,
  board_guests: UsersIcon,
} as const;

/**
 * Displays standing non-decaying plan capacities (`interview_boards`,
 * `board_guests`) returned by the billing usage engine.
 */
export function StandingLimitsPanel({ className }: { className?: string }) {
  const { isPro, standingLimits } = useAllAllowances();

  if (standingLimits.length === 0) return null;

  return (
    <section
      data-testid="standing-limits-panel"
      aria-label="Standing plan capacities"
      className={cn(
        'min-w-0 rounded-lg border border-border-default bg-surface-100 p-4 [overflow-wrap:anywhere]',
        className,
      )}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-[length:var(--fs-sm)] font-semibold text-ink">Live board capacity</h3>
          <p className="text-[length:var(--fs-xs)] text-ink3">
            How many boards you can keep open and how many guests each one holds.
          </p>
        </div>
      </div>

      <div className="grid gap-2.5 grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))]">
        {standingLimits.map((row) => {
          const Icon = LIMIT_ICON[row.key];
          return (
            <div
              key={row.key}
              className="min-w-0 rounded-md border border-border-muted bg-surface-75 p-3"
            >
              <div className="flex items-center gap-1.5 text-[length:var(--fs-xs)] font-medium text-ink">
                <Icon className="h-3.5 w-3.5 text-ink3" aria-hidden />
                <span>{row.label}</span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-baseline gap-1.5">
                <span className="font-mono tabular-nums text-[length:var(--fs-md)] font-semibold text-ink">
                  {row.unlimited ? 'Unlimited' : row.currentLimit}
                </span>
                {!row.unlimited ? (
                  <span className="text-[length:var(--fs-2xs)] text-ink3">
                    {plural(row.currentLimit, row.unit)}
                  </span>
                ) : null}
              </div>
              {!isPro && row.proLimit !== null && row.proLimit !== row.currentLimit ? (
                <p className="mt-1 text-xs text-ink3">
                  Pro includes{' '}
                  {row.proLimit < 0
                    ? `unlimited ${plural(2, row.unit)}`
                    : countLabel(row.proLimit, row.unit)}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
