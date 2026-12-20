import { Briefcase, Cloud, Gauge, Layers, Play, Sparkles } from 'lucide-react';
import { track, type AnalyticsFeature } from '@/lib/analytics/track';
import { cn } from '@/lib/utils/cn';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';

type TeaseTile = {
  id: string;
  /** Allowlisted analytics key; AI Coach has none, so its lock view carries no feature. */
  feature?: AnalyticsFeature;
  label: string;
  caption: string;
  icon: typeof Cloud;
};

/**
 * Only what Pro actually adds. Regular Memory Rooms, Python solutions, the
 * Free Practice Plan, and Junior company playbooks stay free.
 */
const TEASE_TILES: TeaseTile[] = [
  {
    id: 'personalization',
    feature: 'personalization',
    label: 'Account sync',
    caption: 'Progress & notes on every device',
    icon: Cloud,
  },
  {
    id: 'code_execution',
    feature: 'code_execution',
    label: 'Hosted runs',
    caption: 'Run, verify & debug',
    icon: Play,
  },
  { id: 'ai_coach', label: 'AI Coach', caption: 'Hints & solution review', icon: Sparkles },
  {
    id: 'post_solve',
    label: 'Go further',
    caption: 'Twists & Performance Lab',
    icon: Gauge,
  },
  {
    id: 'company_loops',
    feature: 'company_loops',
    label: 'Mid/Senior Loops',
    caption: 'Company rubrics & timed drills',
    icon: Briefcase,
  },
  {
    id: 'depth_rooms',
    feature: 'depth_rooms',
    label: 'Depth Rooms',
    caption: 'Code overlays & causal probes',
    icon: Layers,
  },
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
      {TEASE_TILES.map((tile) => {
        const Icon = tile.icon;
        return (
          <button
            key={tile.id}
            type="button"
            onClick={() => {
              track('lock_view', {
                reason: 'plan',
                ...(tile.feature ? { feature: tile.feature } : {}),
              });
              upgrade?.open({
                source: `tease-${tile.id}`,
                planId: 'pro',
                featureLabel: tile.label,
              });
            }}
            className="flex flex-col items-start rounded-lg border border-edge bg-panel/80 px-2.5 py-2 text-left transition hover:border-accent/60 hover:bg-panel"
          >
            <span className="inline-flex items-center gap-1 text-[length:var(--fs-2xs)] font-semibold text-ink">
              <Icon className="h-3 w-3 shrink-0 text-accent" aria-hidden />
              {tile.label}
            </span>
            <span className="mt-0.5 text-xs leading-tight text-ink3">{tile.caption}</span>
          </button>
        );
      })}
    </div>
  );
}
