import { useMemo } from 'react';
import { CheckIcon } from 'lucide-react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { proCopy, proFacts, type ProFeature } from '@/lib/billing/proFeatures';

/** What a walled feature does, in place of the gate's decorative preview. */
export function ProFeatureGatePreview({ feature }: { feature: ProFeature }) {
  const plans = useOptionalEntitlements()?.fullCatalog?.plans;
  const facts = useMemo(() => proFacts(plans), [plans]);
  const Icon = feature.icon;
  return (
    <div className="space-y-4 text-start">
      <p className="flex items-start gap-2 text-sm font-medium text-ink">
        <Icon className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
        <span className="text-pretty">{proCopy(feature.pro, facts)}</span>
      </p>
      <ul className="space-y-3">
        {feature.details.map((detail) => (
          <li key={detail.title} className="flex gap-2 text-[0.8125rem] leading-relaxed">
            <CheckIcon className="mt-1 size-3.5 shrink-0 text-accent" aria-hidden />
            <span>
              <span className="block font-medium text-ink">{detail.title}</span>
              <span className="block text-pretty text-ink2">{detail.body}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
