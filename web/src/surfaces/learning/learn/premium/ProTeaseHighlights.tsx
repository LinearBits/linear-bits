import { track, type AnalyticsFeature } from '@/lib/analytics/track';
import { proFeature, type ProFeatureId } from '@/lib/billing/proFeatures';
import { cn } from '@/lib/utils/cn';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';

type TeaseTile = {
  id: ProFeatureId;
  /** Plan key the upgrade prompt reports and looks its details up by. */
  key: string;
  /** Allowlisted analytics key; tiles without one send a lock view with no feature. */
  analytics?: AnalyticsFeature;
};

/**
 * Only what Pro actually adds. Regular Memory Rooms, Python solutions, the
 * Free Practice Plan, and Junior company playbooks stay free.
 */
const TEASE_TILES: readonly TeaseTile[] = [
  { id: 'account-sync', key: 'personalization', analytics: 'personalization' },
  { id: 'hosted-runs', key: 'code_execution', analytics: 'code_execution' },
  { id: 'ai-coach', key: 'ai_coach' },
  { id: 'go-further', key: 'post_solve_tools' },
  { id: 'company-loops', key: 'company_loops', analytics: 'company_loops' },
  { id: 'depth-rooms', key: 'depth_rooms', analytics: 'depth_rooms' },
];

/**
 * Pro tease pills for locked study surfaces: lets Free visitors see what Pro
 * adds before committing to checkout.
 */
export function ProTeaseHighlights({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const upgrade = useOptionalPremiumUpgrade();

  return (
    <div
      data-testid="pro-tease-highlights"
      className={cn(
        'grid w-full gap-1.5',
        compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3',
        className,
      )}
    >
      {TEASE_TILES.map(({ id, key, analytics }) => {
        const { icon: Icon, title, tagline } = proFeature(id);
        return (
          <button
            tabIndex={0}
            key={id}
            type="button"
            onClick={() => {
              track('lock_view', {
                reason: 'plan',
                ...(analytics ? { feature: analytics } : {}),
              });
              upgrade?.open({ source: `tease-${key}`, planId: 'pro', featureLabel: title });
            }}
            className="flex flex-col items-start rounded-md border border-border-default bg-surface-100 px-3 py-2 text-left transition-colors hover:border-border-control-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent motion-reduce:transition-none"
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
              <Icon className="size-3.5 shrink-0 text-accent" aria-hidden />
              {title}
            </span>
            <span className="mt-0.5 text-pretty text-xs leading-snug text-ink3">{tagline}</span>
          </button>
        );
      })}
    </div>
  );
}
