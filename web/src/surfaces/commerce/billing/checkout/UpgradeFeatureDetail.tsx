import { useMemo } from 'react';
import { CheckIcon } from 'lucide-react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useAppLink } from '@/hooks/useAppLink';
import {
  proCopy,
  proFacts,
  proFeaturePath,
  type ProFeature,
  type ProFeatureId,
} from '@/lib/billing/proFeatures';

/** The feature that opened the upgrade dialog, before the general benefits. */
export function UpgradeFeatureDetail({
  feature,
  onFollow,
}: {
  feature: ProFeature<ProFeatureId>;
  /** Closes the dialog on the way to the feature's page; null when that page opened it. */
  onFollow: (() => void) | null;
}) {
  const link = useAppLink();
  const plans = useOptionalEntitlements()?.fullCatalog?.plans;
  const facts = useMemo(() => proFacts(plans), [plans]);
  const Icon = feature.icon;
  return (
    <div
      data-testid="upgrade-feature-detail"
      className="mt-4 rounded-md border border-border-default bg-surface-75 p-3"
    >
      <p className="flex items-center gap-2 text-[0.8125rem] font-medium text-ink">
        <Icon className="size-4 shrink-0 text-accent" aria-hidden />
        {feature.title}
      </p>
      <p className="mt-1 text-pretty text-xs leading-relaxed text-ink2">
        {proCopy(feature.pro, facts)}
      </p>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink2">
        {feature.details.map(({ title }) => (
          <li key={title} className="flex items-center gap-1.5">
            <CheckIcon className="size-3 shrink-0 text-accent" aria-hidden />
            {title}
          </li>
        ))}
      </ul>
      {onFollow ? (
        <a
          {...link(proFeaturePath(feature.id), onFollow)}
          className="mt-2 inline-flex items-center rounded-sm text-xs font-medium text-accent-text underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent pointer-coarse:min-h-11"
        >
          See how it works
        </a>
      ) : null}
    </div>
  );
}
