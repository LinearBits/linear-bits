import { focusRing } from '@linearbits/design/ui/typography';
import { useAppLink } from '@/hooks/useAppLink';
import { proFeaturePath, type ProFeature, type ProFeatureId } from '@/lib/billing/proFeatures';
import { cn } from '@/lib/utils/cn';
import { canOpenProFeature, type ProAccess } from '../hooks/proAccess';
import type { ProFeatureAction } from '../hooks/useProFeatureAction';
import type { ProUsageRow } from '../hooks/useProFeatureUsage';
import { ProAccessBadge } from './ProAccessBadge';
import { ProFeatureActionButton } from './ProFeatureActionButton';
import { usageText } from './usageText';

export function ProFeatureRow({
  feature,
  access,
  action,
  usage,
  planName,
}: {
  feature: ProFeature<ProFeatureId>;
  access: ProAccess;
  action: ProFeatureAction | null;
  usage: readonly ProUsageRow[];
  planName: string;
}) {
  const link = useAppLink();
  const Icon = feature.icon;
  const open = canOpenProFeature(access);
  const balance = open ? usage[0] : undefined;

  return (
    <li
      data-access={access}
      className="group relative grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] transition-colors hover:bg-surface-200/50 motion-reduce:transition-none"
    >
      <span
        aria-hidden
        className={cn(
          'grid size-9 shrink-0 place-items-center self-start rounded-md border border-border-muted bg-surface-75',
          open ? 'text-accent' : 'text-ink3',
        )}
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <h3 className="text-sm font-medium text-ink">
          <a
            {...link(proFeaturePath(feature.id))}
            className={cn(
              focusRing,
              'rounded-sm no-underline after:absolute after:inset-0 group-hover:underline',
            )}
          >
            {feature.title}
          </a>
        </h3>
        <p className="mt-0.5 text-pretty text-[0.8125rem] leading-snug text-ink3">
          {feature.tagline}
        </p>
      </div>
      <div className="col-start-2 flex flex-wrap items-center gap-3 sm:col-start-3">
        {balance ? (
          <span
            className={cn('text-xs tabular-nums', balance.low ? 'text-warn' : 'text-ink3')}
            data-testid={`pro-usage-${feature.id}`}
          >
            {usageText(balance)}
          </span>
        ) : null}
        <ProAccessBadge access={access} planName={planName} />
        {open && action ? (
          <ProFeatureActionButton
            action={action}
            variant="default"
            describes={feature.title}
            className="relative z-[1]"
          />
        ) : null}
      </div>
    </li>
  );
}
