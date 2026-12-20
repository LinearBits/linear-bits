import { useMemo } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useEntitlements } from '@/hooks/useEntitlements';
import {
  exceedsAllowance,
  proFacts,
  type ProFacts,
  type ProFeature,
} from '@/lib/billing/proFeatures';
import { planFeatureList, type BillingPlan, type PlanId } from '@/platform/api/billingApi';

export interface ProCatalog {
  readonly facts: ProFacts;
  readonly freeHas: (feature: ProFeature) => boolean;
  readonly proHas: (feature: ProFeature) => boolean;
  /** Pro has the feature and Free does not, or Free has less of it. */
  readonly proAdds: (feature: ProFeature) => boolean;
}

/** Which plan holds each Pro feature, from the live catalog. */
export function useProCatalog(): ProCatalog {
  const { catalog } = useEntitlements();
  const plans = (useOptionalEntitlements()?.fullCatalog?.plans ?? catalog) as BillingPlan[];

  return useMemo(() => {
    const facts = proFacts(plans);
    const has = (plan: PlanId, { entitlement }: ProFeature) =>
      entitlement.kind === 'flag'
        ? planFeatureList(plan, plans).includes(entitlement.key)
        : (facts[plan === 'pro' ? 'pro' : 'free'](entitlement.meter)?.limit ?? 0) !== 0;
    const freeHas = (feature: ProFeature) => has('free', feature);
    const proHas = (feature: ProFeature) => has('pro', feature);
    return {
      facts,
      freeHas,
      proHas,
      proAdds: (feature) =>
        feature.entitlement.kind === 'flag'
          ? proHas(feature) && !freeHas(feature)
          : exceedsAllowance(
              facts.pro(feature.entitlement.meter),
              facts.free(feature.entitlement.meter)?.limit ?? 0,
            ),
    };
  }, [plans]);
}
