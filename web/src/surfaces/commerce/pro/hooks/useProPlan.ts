import { useEntitlements } from '@/hooks/useEntitlements';
import { planDisplayName } from '@/platform/api/billingApi';
import type { ProFeature } from '@/lib/billing/proFeatures';
import { useProCatalog, type ProCatalog } from '@/surfaces/commerce/billing/usage/useProCatalog';
import { useProViewer, type ProViewer } from './useProViewer';

export interface ProPlan extends Pick<ProCatalog, 'facts'> {
  readonly viewer: ProViewer;
  /** Display name of the plan the Pro pages sell. */
  readonly planName: string;
  /** Free holds all of it, so Pro adds nothing. */
  readonly freeCovers: (feature: ProFeature) => boolean;
}

export function useProPlan(): ProPlan {
  const viewer = useProViewer();
  const { catalog } = useEntitlements();
  const { facts, freeHas, proAdds } = useProCatalog();
  return {
    viewer,
    planName: planDisplayName('pro', catalog),
    facts,
    freeCovers: (feature) => freeHas(feature) && !proAdds(feature),
  };
}
