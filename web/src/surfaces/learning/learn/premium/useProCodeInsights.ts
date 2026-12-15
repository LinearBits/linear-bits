import { useCallback, useMemo } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planDisplayName } from '@/platform';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAuthOptional } from '@/platform/session/authContext';
import { scrollToBillingAnchor } from '@/lib/navigation/scrollToBillingAnchor';
import { useEntitlements } from '@/hooks/useEntitlements';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { useOptionalWorkspaceNavigation } from '@/store/workspace';
import { useFeaturePlanAccess } from './featurePlanAccess';
import { PREMIUM_CONTENT } from './premiumFeatures';

/**
 * The code insight tools (3D code shape, in-code notes, line explanations, the
 * type-along map, explain and concepts views, code echoes, the pattern library)
 * ride on `premium_content`, which every plan holds since migrations 270 and
 * 464 — they are free, not a Pro perk. The wall below stays only as the
 * fail-closed answer if an operator ever takes `premium_content` off Free, and
 * it names whichever plan then holds it rather than assuming Pro.
 */
export function useProCodeInsights() {
  const access = useFeaturePlanAccess(PREMIUM_CONTENT);
  const auth = useAuthOptional();
  const { catalog } = useEntitlements();
  const entitlements = useOptionalEntitlements();
  const upgrade = useOptionalPremiumUpgrade();
  const navigation = useOptionalWorkspaceNavigation();
  const planName = planDisplayName(access.minPlan, catalog);

  const requestAccess = useCallback(() => {
    if (access.open) return true;
    if (access.sessionExpired) {
      openAuthDialog({ tab: 'login', source: 'code-insights-session-expired' });
      return false;
    }
    if (entitlements?.meError) {
      void entitlements.refresh?.();
      return false;
    }
    if (!auth?.profile || auth.isAnonymous) {
      openAuthDialog({ tab: 'signup', source: 'code-insights' });
      return false;
    }
    if (upgrade) {
      upgrade.open({
        source: 'code-insights',
        planId: access.minPlan,
        title: `Code insights come with ${planName}`,
        lede: `The 3D code shape, in-code notes, and the code map, explanations, and concepts come with ${planName}.`,
      });
    } else if (navigation) {
      navigation.enterProfile();
      scrollToBillingAnchor();
    } else if (typeof window !== 'undefined') {
      window.location.assign('/profile#billing');
    }
    return false;
  }, [access, auth, entitlements, navigation, planName, upgrade]);

  return useMemo(
    () => ({ allowed: access.open, planName, requestAccess }),
    [access.open, planName, requestAccess],
  );
}
