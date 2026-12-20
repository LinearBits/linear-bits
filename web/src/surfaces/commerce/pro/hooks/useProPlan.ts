import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useEntitlements } from '@/hooks/useEntitlements';
import type { ProFeature } from '@/lib/billing/proFeatures';
import { freePlanIncludes, planDisplayName } from '@/platform/api/billingApi';
import { useAuthOptional } from '@/platform/session/authContext';
import { useStaffAccess } from '@/store/billing/staffAccess';
import {
  PERSONALIZATION,
  usePremiumFeature,
} from '@/surfaces/learning/learn/premium/premiumFeatures';

export type ProViewer = 'checking' | 'guest' | 'free' | 'member' | 'staff' | 'unconfirmed';

export interface ProPlan {
  readonly viewer: ProViewer;
  /** Display name of the plan the Pro pages sell. */
  readonly planName: string;
  /** True when an operator has moved the feature into the Free plan. */
  readonly freeHas: (feature: ProFeature) => boolean;
}

export function useProPlan(): ProPlan {
  const auth = useAuthOptional();
  const staff = useStaffAccess();
  const shared = useOptionalEntitlements();
  const { effectivePlanId, catalog } = useEntitlements();
  const { allowed, resolved } = usePremiumFeature(PERSONALIZATION);
  const signedIn = Boolean(auth?.profile && !auth.isAnonymous);

  const viewer = (): ProViewer => {
    if (staff) return 'staff';
    if (!resolved) return 'checking';
    if (!signedIn) return 'guest';
    if (effectivePlanId !== 'free' || allowed) return 'member';
    return shared?.meError || shared?.meHidden ? 'unconfirmed' : 'free';
  };
  return {
    viewer: viewer(),
    planName: planDisplayName('pro', catalog),
    freeHas: ({ entitlement }) =>
      entitlement.kind === 'flag' && freePlanIncludes(entitlement.key, catalog),
  };
}
