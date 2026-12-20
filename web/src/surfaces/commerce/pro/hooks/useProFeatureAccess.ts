import { useCallback, useEffect } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { isAdminTier } from '@linearbits/shared/permissions';
import { useEntitlements } from '@/hooks/useEntitlements';
import { resolvePlanAllowance } from '@/lib/billing/planAllowances';
import type { ProFeature } from '@/lib/billing/proFeatures';
import { ROUTE_FLAG_GATES, type AppPage, type RouteFlagGate } from '@/lib/navigation/routeDefs';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { useFeatureGate } from '@/platform/config/useSiteConfigFeatures';
import { useAuthOptional } from '@/platform/session/authContext';
import { useStaffAccess } from '@/store/billing/staffAccess';
import {
  PERSONALIZATION,
  usePremiumFeatureReader,
} from '@/surfaces/learning/learn/premium/premiumFeatures';
import { resolveProAccess, type ProAccess } from './proAccess';

const PAGE_GATES: Readonly<Partial<Record<AppPage, RouteFlagGate>>> = ROUTE_FLAG_GATES;

/** Answers, for any Pro feature, what this viewer can do with it right now. */
export function useProFeatureAccess(): (feature: ProFeature) => ProAccess {
  const readPlan = usePremiumFeatureReader();
  const { effectivePlanId } = useEntitlements();
  const shared = useOptionalEntitlements();
  const auth = useAuthOptional();
  const staff = useStaffAccess();
  const gate = useFeatureGate();
  const { settled } = useSiteConfig();

  const ensureCatalog = shared?.ensureCatalog;
  useEffect(() => ensureCatalog?.(), [ensureCatalog]);

  const signedIn = Boolean(auth?.profile && !auth.isAnonymous);
  const previewsRollouts = !auth?.impersonating && isAdminTier(auth?.profile);
  const plans = shared?.fullCatalog?.plans;
  const limits = shared?.me?.limits;
  const planConfirmed = !shared?.meError && !shared?.meHidden;

  return useCallback(
    ({ entitlement, freeMeter, open, release = [], rollout }) => {
      const plan = readPlan(entitlement.kind === 'flag' ? entitlement.key : PERSONALIZATION);
      const meter = entitlement.kind === 'allowance' ? entitlement.meter : freeMeter;
      return resolveProAccess(entitlement, {
        configSettled: settled,
        released:
          gate([...(PAGE_GATES[open.page]?.keys ?? []), ...release]) &&
          (!rollout || previewsRollouts || gate([rollout])),
        staff,
        signedIn,
        planResolved: plan.resolved,
        sessionExpired: plan.sessionExpired,
        planConfirmed,
        flagAllowed: plan.allowed,
        currentLimit: meter
          ? (limits?.[meter] ?? resolvePlanAllowance(plans, effectivePlanId, meter)?.limit ?? null)
          : null,
        proAllowance: meter ? resolvePlanAllowance(plans, 'pro', meter) : null,
      });
    },
    [
      effectivePlanId,
      gate,
      limits,
      planConfirmed,
      plans,
      previewsRollouts,
      readPlan,
      settled,
      signedIn,
      staff,
    ],
  );
}
