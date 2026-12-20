import { useCallback, useEffect } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useEntitlements } from '@/hooks/useEntitlements';
import { useProRelease } from '@/hooks/useProRelease';
import { resolvePlanAllowance } from '@/lib/billing/planAllowances';
import type { ProFeature } from '@/lib/billing/proFeatures';
import { useProCatalog } from '@/surfaces/commerce/billing/usage/useProCatalog';
import { usePremiumFeatureReader } from '@/surfaces/learning/learn/premium/premiumFeatures';
import { resolveProAccess, type ProAccess } from './proAccess';
import { useProViewer } from './useProViewer';

/** Answers, for any Pro feature, what this viewer can do with it right now. */
export function useProFeatureAccess(): (feature: ProFeature) => ProAccess {
  const viewer = useProViewer();
  const readPlan = usePremiumFeatureReader();
  const { effectivePlanId } = useEntitlements();
  const billing = useOptionalEntitlements();
  const { facts, proHas } = useProCatalog();
  const { settled, featureOpen } = useProRelease();

  // A signed-in account loads the catalog with its plan; asking again would read both twice.
  const ensureCatalog = billing?.ensureCatalog;
  const needsCatalog = viewer !== 'checking' && !billing?.fullCatalog;
  useEffect(() => {
    if (needsCatalog) ensureCatalog?.();
  }, [ensureCatalog, needsCatalog]);

  const plans = billing?.fullCatalog?.plans;
  const limits = billing?.me?.limits;

  return useCallback(
    (feature) => {
      const { entitlement, freeMeter } = feature;
      const meter = entitlement.kind === 'allowance' ? entitlement.meter : freeMeter;
      return resolveProAccess(entitlement, {
        configSettled: settled,
        released: featureOpen(feature),
        viewer,
        flagAllowed: entitlement.kind === 'flag' && readPlan(entitlement.key).allowed,
        currentLimit: meter
          ? (limits?.[meter] ?? resolvePlanAllowance(plans, effectivePlanId, meter)?.limit ?? null)
          : null,
        proIncludes: proHas(feature),
        proAllowance: meter ? facts.pro(meter) : null,
      });
    },
    [effectivePlanId, facts, featureOpen, limits, plans, proHas, readPlan, settled, viewer],
  );
}
